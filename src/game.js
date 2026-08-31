'use strict';
/* =============================================================
   GAME - player, entities, combat, HUD, main loop
   ============================================================= */

const EYE = 1.62, RADIUS = 0.30, STEP_UP = 0.52, HEADROOM = 1.72;

const Game = {
  lv: null, R: null, cam: null,
  keys: {}, locked: false, started: false, paused: true, over: false,
  t: 0, last: 0, fps: 0, fpsAcc: 0, fpsN: 0,
  msg: '', msgT: 0, zoneId: -1, zoneT: 0,
  showMap: true, bigMap: false, hurt: 0, flash: 0,
  fireT: 0, firing: false, bob: 0, kickT: 0,
  fx: [], hits: 0,
  p: null
};

function cellIdx(lv, x, y) {
  const cx = x | 0, cy = y | 0;
  if (cx < 0 || cy < 0 || cx >= lv.W || cy >= lv.H) return -1;
  return cy * lv.W + cx;
}
function floorAt(lv, x, y) {
  const i = cellIdx(lv, x, y);
  if (i < 0) return SOLID;
  return lv.fl[i];
}
function ceilAt(lv, x, y) {
  const i = cellIdx(lv, x, y);
  if (i < 0) return 0;
  return lv.ce[i];
}

/* can a body of the given radius stand at (x,y) coming from height z? */
function canStand(lv, x, y, z) {
  const r = RADIUS;
  let highest = -99;
  for (const [ox, oy] of [[0, 0], [r, r], [-r, r], [r, -r], [-r, -r]]) {
    const i = cellIdx(lv, x + ox, y + oy);
    if (i < 0) return false;
    const f = lv.fl[i], c = lv.ce[i];
    if (f >= c) return false;                 // solid
    if (f > z + STEP_UP) return false;         // too tall to climb
    if (c - Math.max(f, z) < HEADROOM) return false;
    if (f > highest) highest = f;
  }
  return true;
}

/* ------------------------------------------------------------------ */
function newPlayer(lv) {
  return {
    x: lv.spawn.x, y: lv.spawn.y, a: lv.spawn.a, pitch: 0,
    vx: 0, vy: 0, z: 0, zSmooth: 0,
    hp: 100, ammo: 80, score: 0, kills: 0, inv: 0
  };
}

function resetGame() {
  const lv = Game.lv = buildMall();
  Game.p = newPlayer(lv);
  Game.p.zSmooth = floorAt(lv, Game.p.x, Game.p.y);
  Game.enemies = lv.enemies.map(e => Object.assign({}, e, {
    z: 0, alive: true, cool: 0, wob: Math.random() * 6.3, hurt: 0
  }));
  Game.pickups = lv.pickups.map(p => Object.assign({}, p, { taken: false }));
  Game.npcs = lv.npcs.map(n => Object.assign({}, n));
  Game.fx = [];
  Game.over = false;
  Game.zoneId = -1;
  say('WELCOME TO NORTHGATE MALL');
}

function say(m) { Game.msg = m; Game.msgT = 3.2; }

/* ------------------------------------------------------------------ */
function updatePlayer(dt) {
  const p = Game.p, lv = Game.lv, K = Game.keys;
  const run = K['ShiftLeft'] || K['ShiftRight'];
  const acc = (run ? 46 : 26);
  let fx = 0, fy = 0;
  const fwd = (K['KeyW'] || K['ArrowUp'] ? 1 : 0) - (K['KeyS'] || K['ArrowDown'] ? 1 : 0);
  const str = (K['KeyD'] ? 1 : 0) - (K['KeyA'] ? 1 : 0);
  if (K['ArrowLeft']) p.a -= 2.4 * dt;
  if (K['ArrowRight']) p.a += 2.4 * dt;
  const ca = Math.cos(p.a), sa = Math.sin(p.a);
  fx += ca * fwd - sa * str;
  fy += sa * fwd + ca * str;
  const len = Math.hypot(fx, fy);
  if (len > 0.001) { fx /= len; fy /= len; }
  p.vx += fx * acc * dt; p.vy += fy * acc * dt;
  const fr = Math.exp(-11 * dt);
  p.vx *= fr; p.vy *= fr;
  const maxv = run ? 7.2 : 4.2;
  const sp = Math.hypot(p.vx, p.vy);
  if (sp > maxv) { p.vx *= maxv / sp; p.vy *= maxv / sp; }

  // escalator conveyor
  const ci = cellIdx(lv, p.x, p.y);
  let cvx = 0, cvy = 0;
  if (ci >= 0) { cvx = lv.ex[ci]; cvy = lv.ey[ci]; }

  const z = p.zSmooth;
  let nx = p.x + (p.vx + cvx) * dt, ny = p.y + (p.vy + cvy) * dt;
  if (canStand(lv, nx, p.y, z)) p.x = nx; else p.vx *= 0.2;
  if (canStand(lv, p.x, ny, z)) p.y = ny; else p.vy *= 0.2;

  const target = floorAt(lv, p.x, p.y);
  const climbing = target > p.zSmooth;
  p.zSmooth += (target - p.zSmooth) * Math.min(1, dt * (climbing ? 14 : 9));
  const moving = Math.hypot(p.vx, p.vy);
  Game.bob += moving * dt * 4.2;
  p.z = p.zSmooth + EYE + Math.sin(Game.bob) * 0.045 * Math.min(1, moving / 3);

  // zone banner
  if (ci >= 0) {
    const z2 = lv.zn[ci];
    if (z2 !== Game.zoneId) { Game.zoneId = z2; Game.zoneT = 2.6; }
  }

  // pickups
  for (const pk of Game.pickups) {
    if (pk.taken) continue;
    if (Math.abs(pk.x - p.x) < 0.7 && Math.abs(pk.y - p.y) < 0.7) {
      pk.taken = true; pk.respawn = 30;
      if (pk.kind === 'battery') { p.ammo += 25; say('+25 CELLS'); }
      else { p.hp = Math.min(100, p.hp + 25); say('+25 HEALTH  (SOFT PRETZEL)'); }
      Game.flash = 0.25;
    }
  }
  if (p.hp <= 0 && !Game.over) {
    Game.over = true;
    say('YOU WERE OUTLET-MALLED.  PRESS  [ENTER]  TO RETRY');
  }
}

/* ------------------------------------------------------------------ */
function fire() {
  const p = Game.p, lv = Game.lv, R = Game.R;
  if (Game.fireT > 0 || Game.over) return;
  if (p.ammo <= 0) { say('OUT OF CELLS - FIND A BATTERY'); Game.fireT = 0.4; return; }
  p.ammo--; Game.fireT = 0.15; Game.kickT = 0.11;
  const slope = (Game.cam.horizon - R.rows / 2) / (R.projY || 40);
  const dx = Math.cos(p.a), dy = Math.sin(p.a);
  let hitE = null, hitD = 0;
  for (let d = 0.4; d < 34; d += 0.13) {
    const x = p.x + dx * d, y = p.y + dy * d, z = p.z + slope * d;
    const i = cellIdx(lv, x, y);
    if (i < 0) break;
    if (z < lv.fl[i] || z > lv.ce[i]) { hitD = d; break; }
    for (const e of Game.enemies) {
      if (!e.alive) continue;
      // hit box tracks where the sprite is actually drawn
      const ez = e.z + (e.type === 'drone' ? 1.22 : 0.44);
      if (Math.abs(e.x - x) < 0.45 && Math.abs(e.y - y) < 0.45 && Math.abs(ez - z) < 0.8) {
        hitE = e; hitD = d; break;
      }
    }
    if (hitE) break;
    hitD = d;
  }
  const bx = p.x + dx * hitD, by = p.y + dy * hitD, bz = p.z + slope * hitD;
  if (hitE) {
    hitE.hp -= 13; hitE.hurt = 0.18; Game.hits++;
    Game.fx.push({ spr: 'boom', x: bx, y: by, z: bz, s: 0.16, life: 0.18, max: 0.18 });
    if (hitE.hp <= 0) {
      hitE.alive = false;
      Game.p.score += hitE.score; Game.p.kills++;
      Game.fx.push({ spr: 'boom', x: hitE.x, y: hitE.y, z: hitE.z + 0.6, s: 0.55, life: 0.45, max: 0.45 });
      say(hitE.type === 'drone' ? 'SECURITY DRONE DOWN  +' + hitE.score
                                : 'ROGUE CART SCRAPPED  +' + hitE.score);
    }
  } else {
    Game.fx.push({ spr: 'boom', x: bx, y: by, z: bz, s: 0.10, life: 0.10, max: 0.10 });
  }
  // scare the shoppers
  for (const n of Game.npcs) {
    if (Math.hypot(n.x - p.x, n.y - p.y) < 7) { n.flee = 2.4; n.dir = Math.atan2(n.y - p.y, n.x - p.x); }
  }
}

/* ------------------------------------------------------------------ */
function updateEntities(dt) {
  const p = Game.p, lv = Game.lv;
  if (p.inv > 0) p.inv -= dt;
  for (const e of Game.enemies) {
    if (!e.alive || Game.peaceful) continue;
    e.wob += dt * 3.1;
    if (e.hurt > 0) e.hurt -= dt;
    const gf = floorAt(lv, e.x, e.y);
    const base = gf === SOLID ? 0 : gf;
    e.z += (base - e.z) * Math.min(1, dt * 8);
    const dx = p.x - e.x, dy = p.y - e.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 15 && Math.abs(p.zSmooth - base) < 2.2 && Game.t > 2.5) {
      const ux = dx / dist, uy = dy / dist;
      const sp = e.spd * (e.type === 'cart' ? 1 + 0.25 * Math.sin(e.wob * 2) : 1);
      let nx = e.x + ux * sp * dt, ny = e.y + uy * sp * dt;
      if (canStand(lv, nx, e.y, e.z)) e.x = nx;
      else { if (canStand(lv, e.x, e.y + uy * sp * dt * 1.4, e.z)) e.y += uy * sp * dt * 1.4; }
      if (canStand(lv, e.x, ny, e.z)) e.y = ny;
      else { if (canStand(lv, e.x + ux * sp * dt * 1.4, e.y, e.z)) e.x += ux * sp * dt * 1.4; }
      if (dist < 1.15) {
        e.cool -= dt;
        if (e.cool <= 0 && p.inv <= 0) {
          e.cool = 1.05; p.inv = 0.5; p.hp -= e.dmg; Game.hurt = 0.45;
          say(e.type === 'drone' ? 'ZAPPED BY SECURITY!' : 'RUN OVER BY A CART!');
        }
      }
    }
  }
  for (const n of Game.npcs) {
    n.t -= dt;
    if (n.flee > 0) n.flee -= dt;
    if (n.t <= 0) { n.t = 1.5 + Math.random() * 3; n.dir += (Math.random() - 0.5) * 2.6; }
    const pd = Math.hypot(n.x - p.x, n.y - p.y);
    if (pd < 1.6) { n.dir = Math.atan2(n.y - p.y, n.x - p.x); n.t = Math.max(n.t, 0.6); }
    const sp = n.flee > 0 ? 3.0 : 0.85;
    const nx = n.x + Math.cos(n.dir) * sp * dt, ny = n.y + Math.sin(n.dir) * sp * dt;
    const f = floorAt(lv, n.x, n.y);
    if (canStand(lv, nx, n.y, f)) n.x = nx; else n.dir += 1.9;
    if (canStand(lv, n.x, ny, f)) n.y = ny; else n.dir += 1.9;
    n.z = floorAt(lv, n.x, n.y);
    if (n.z === SOLID) n.z = 0;
  }
  // stock keeps getting restocked - the mall never really closes
  for (const pk of Game.pickups) {
    if (!pk.taken) continue;
    pk.respawn -= dt;
    if (pk.respawn <= 0) pk.taken = false;
  }
  for (let i = Game.fx.length - 1; i >= 0; i--) {
    Game.fx[i].life -= dt;
    if (Game.fx[i].life <= 0) Game.fx.splice(i, 1);
  }
}

/* ------------------------------------------------------------------ */
function drawEntities() {
  const R = Game.R, cam = Game.cam, lv = Game.lv;
  const list = [];
  for (const s of lv.signs) list.push({ k: 'sign', o: s, d: (s.x - cam.x) ** 2 + (s.y - cam.y) ** 2 });
  for (const pr of lv.props) list.push({ k: 'prop', o: pr, d: (pr.x - cam.x) ** 2 + (pr.y - cam.y) ** 2 });
  for (const n of Game.npcs) list.push({ k: 'npc', o: n, d: (n.x - cam.x) ** 2 + (n.y - cam.y) ** 2 });
  for (const e of Game.enemies) if (e.alive) list.push({ k: 'enemy', o: e, d: (e.x - cam.x) ** 2 + (e.y - cam.y) ** 2 });
  for (const pk of Game.pickups) if (!pk.taken) list.push({ k: 'pick', o: pk, d: (pk.x - cam.x) ** 2 + (pk.y - cam.y) ** 2 });
  for (const f of Game.fx) list.push({ k: 'fx', o: f, d: (f.x - cam.x) ** 2 + (f.y - cam.y) ** 2 });
  list.sort((a, b) => b.d - a.d);
  const t = Game.t;
  for (const it of list) {
    const o = it.o;
    switch (it.k) {
      case 'sign': drawSign(R, cam, o); break;
      case 'prop': drawSprite(R, cam, SPR[o.spr], o.x, o.y, o.z, o.s); break;
      case 'npc': drawSprite(R, cam, SPR.shopper, o.x, o.y, o.z, 0.235, o.tint); break;
      case 'pick': {
        const bobz = 0.35 + Math.sin(t * 2.6 + o.x) * 0.09;
        const zz = (floorAt(Game.lv, o.x, o.y) || 0) + bobz;
        drawSprite(R, cam, SPR[o.kind], o.x, o.y, zz, 0.14);
        break;
      }
      case 'enemy': {
        if (o.type === 'drone')
          drawSprite(R, cam, SPR.drone, o.x, o.y, o.z + 0.75 + Math.sin(o.wob) * 0.12, 0.135);
        else
          drawSprite(R, cam, SPR.cart, o.x, o.y, o.z + 0.05, 0.13);
        break;
      }
      case 'fx': {
        const k = o.life / o.max;
        drawSprite(R, cam, SPR.boom, o.x, o.y, o.z, o.s * (1.4 - k * 0.5));
        break;
      }
    }
  }
}

/* ------------------------------------------------------------------ */
function blitSprite(R, spr, x0, y0, w, h, tintKeep) {
  for (let j = 0; j < h; j++) {
    const v = (j / h * spr.h) | 0;
    for (let i = 0; i < w; i++) {
      const u = (i / w * spr.w) | 0;
      const c = spr.art[v][u];
      if (c === ' ') continue;
      const col = spr.pal[spr.col[v][u]] || 0xcccccc;
      R.put(x0 + i, y0 + j, c.charCodeAt(0), shade(col, 1), shade(col, 0.22));
    }
  }
}

function bar(R, x, y, w, v, max, col, label) {
  const n = Math.max(0, Math.min(w, Math.round(w * v / max)));
  for (let i = 0; i < w; i++) {
    const on = i < n;
    R.put(x + i, y, on ? 35 : 46, on ? shade(col, 1) : 0x40404a, on ? shade(col, 0.3) : 0x101014);
  }
  if (label) R.text(x - label.length - 1, y, label, 0xd8d8e4, 0x101014);
}

function drawHUD() {
  const R = Game.R, p = Game.p, lv = Game.lv;
  const cols = R.cols, rows = R.rows;

  /* weapon */
  const gw = Math.max(13, Math.round(cols * 0.24));
  const gh = Math.max(6, Math.round(gw * (SPR.gun.h / SPR.gun.w) * (R.cw / R.chh) * 2));
  const kick = Game.kickT > 0 ? 1 : 0;
  const sway = Math.round(Math.sin(Game.bob * 0.5) * 1.4);
  blitSprite(R, kick ? SPR.gunFire : SPR.gun,
    ((cols - gw) >> 1) + sway, rows - gh - 2 + kick, gw, gh);

  /* crosshair */
  const cx = cols >> 1, cy = rows >> 1;
  const chCol = 0x9dffbf;
  R.put(cx, cy, 43, chCol);
  R.put(cx - 2, cy, 45, chCol); R.put(cx + 2, cy, 45, chCol);
  R.put(cx, cy - 1, 124, chCol); R.put(cx, cy + 1, 124, chCol);

  /* top-left: zone banner */
  const zone = lv.zones[Game.zoneId] || lv.zones[0];
  const pulse = Game.zoneT > 0 ? 1.25 : 1;
  const zt = ' ' + zone.name + ' ';
  R.text(1, 1, zt, shade(zone.col, pulse), 0x14141c);
  if (zone.sub) R.text(1, 2, ' ' + zone.sub + ' ', 0x9aa4b8, 0x14141c);

  /* top-right: mini-map */
  if (Game.showMap && !Game.bigMap) drawMiniMap(R, 21, 11, cols - 23, 1);
  if (Game.bigMap) drawBigMap(R);

  /* bottom status bar */
  const by = rows - 1;
  for (let i = 0; i < cols; i++) R.put(i, by, 32, 0, 0x14141c);
  bar(R, 8, by, 18, p.hp, 100, p.hp > 35 ? 0x40e070 : 0xff4040, 'HEALTH');
  bar(R, 34, by, 14, p.ammo, 100, 0x50b8ff, 'CELLS');
  if (cols > 78) R.text(51, by, 'SCORE ' + String(p.score).padStart(5, '0'), 0xffd76a, 0x14141c);
  if (cols > 92) R.text(65, by, 'KILLS ' + String(p.kills).padStart(2, '0'), 0xff9a6a, 0x14141c);
  const info = RES_MODES[R.mode].name + ' ' + R.cols + 'x' + R.rows + '  ' + Game.fps + ' FPS';
  R.text(cols - info.length - 1, by, info, 0x7f8aa0, 0x14141c);

  /* message line */
  if (Game.msgT > 0 && Game.msg) {
    const m = ' ' + Game.msg + ' ';
    R.text(Math.max(0, (cols - m.length) >> 1), rows - 3, m, 0xfff0b0, 0x1c1c26);
  }
  if (Game.over) {
    const m = '  G A M E   O V E R  ';
    R.text(Math.max(0, (cols - m.length) >> 1), (rows >> 1) - 2, m, 0xff5555, 0x300000);
  }
  if (Game.paused && !Game.over) {
    const m = '  PAUSED - CLICK TO RESUME  ';
    R.text(Math.max(0, (cols - m.length) >> 1), (rows >> 1) - 2, m, 0xffffff, 0x202030);
  }

  /* damage / pickup vignette - strongest at the screen edge, never a full wash */
  if (Game.hurt > 0.01 || Game.flash > 0.01) {
    const k = Math.min(1, Math.max(Game.hurt, Game.flash) * 1.6);
    const col = Game.hurt > Game.flash ? 0xd82a2a : 0x2ad87a;
    const cxm = (cols - 1) / 2, cym = (rows - 1) / 2;
    for (let y = 0; y < rows; y++) {
      const dy = (y - cym) / cym;
      for (let x = 0; x < cols; x++) {
        const dx = (x - cxm) / cxm;
        const r = dx * dx + dy * dy;
        if (r < 0.45) continue;
        const a = Math.min(0.8, (r - 0.45) * 0.9) * k;
        const o = y * cols + x;
        R.bg[o] = mixCol(R.bg[o], col, a);
        R.fg[o] = mixCol(R.fg[o], col, a * 0.6);
      }
    }
  }
}

const MMCOL = {};
function miniCell(lv, i) {
  const f = lv.fl[i], c = lv.ce[i];
  if (f >= c) return [35, 0x555a66];              // wall
  const m = MAT[lv.mt[i]];
  let code = 46;
  if (lv.ey[i] !== 0) code = 61;                  // escalator
  else if (lv.mt[i] === M_STAIR) code = 34;       // stairs
  else if (f > 1.2) code = 111;                   // obstacle
  else if (f > 3.0) code = 58;
  return [code, m.f];
}
function drawMiniMap(R, w, h, ox, oy) {
  const lv = Game.lv, p = Game.p;
  R.box(ox - 1, oy - 1, w + 2, h + 2, 0x2a2a36, 0x0c0c12, 32);
  const cx = Math.round(p.x) - (w >> 1), cy = Math.round(p.y) - (h >> 1);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const mx = cx + i, my = cy + j;
      if (mx < 0 || my < 0 || mx >= lv.W || my >= lv.H) { R.put(ox + i, oy + j, 32, 0, 0x08080c); continue; }
      const [code, col] = miniCell(lv, my * lv.W + mx);
      R.put(ox + i, oy + j, code, shade(col, 0.75), shade(col, 0.14));
    }
  for (const e of Game.enemies) {
    if (!e.alive) continue;
    const i = Math.round(e.x) - cx, j = Math.round(e.y) - cy;
    if (i >= 0 && j >= 0 && i < w && j < h) R.put(ox + i, oy + j, 33, 0xff4444, 0x300808);
  }
  for (const k of Game.pickups) {
    if (k.taken) continue;
    const i = Math.round(k.x) - cx, j = Math.round(k.y) - cy;
    if (i >= 0 && j >= 0 && i < w && j < h) R.put(ox + i, oy + j, 43, 0x66ffcc, 0x083028);
  }
  const pi = Math.round(p.x) - cx, pj = Math.round(p.y) - cy;
  R.put(ox + pi, oy + pj, 64, 0xffffff, 0x3a3a5a);
  R.text(ox, oy - 1, ' LEVEL ' + (p.zSmooth > 2 ? '2 ' : '1 '), 0xffe08a, 0x2a2a36);
}
function drawBigMap(R) {
  const lv = Game.lv, p = Game.p;
  const cols = R.cols, rows = R.rows;
  const dirW = cols > 84 ? 34 : 0;                       // room for the directory?
  const w = Math.min(cols - 4 - dirW, lv.W), h = Math.min(rows - 5, lv.H);
  const ox = 2, oy = 3;
  R.box(ox - 1, oy - 1, w + 2, h + 2, 0x2a2a36, 0x0a0a10, 32);
  R.text(ox, oy - 1, ' NORTHGATE MALL - FLOORPLAN ', 0xffe08a, 0x2a2a36);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const mx = Math.floor(i * lv.W / w), my = Math.floor(j * lv.H / h);
      const [code, col] = miniCell(lv, my * lv.W + mx);
      R.put(ox + i, oy + j, code, shade(col, 0.85), shade(col, 0.18));
    }
  // directory markers at each zone centroid
  const key = i => String.fromCharCode(i < 10 ? 48 + i : 55 + i);
  lv.zones.forEach((z, i) => {
    if (i === 0 || z.cells < 8) return;
    const i2 = ox + Math.floor(z.cx * w / lv.W), j2 = oy + Math.floor(z.cy * h / lv.H);
    R.put(i2, j2, key(i).charCodeAt(0), 0x101018, shade(z.col, 1));
  });
  for (const e of Game.enemies) if (e.alive)
    R.put(ox + Math.floor(e.x * w / lv.W), oy + Math.floor(e.y * h / lv.H), 33, 0xff4444, 0x300808);
  for (const k of Game.pickups) if (!k.taken)
    R.put(ox + Math.floor(k.x * w / lv.W), oy + Math.floor(k.y * h / lv.H), 43, 0x66ffcc, 0x083028);
  R.put(ox + Math.floor(p.x * w / lv.W), oy + Math.floor(p.y * h / lv.H), 64, 0xffffff, 0x3a3a5a);

  if (dirW) {
    const dx = ox + w + 2;
    R.box(dx - 1, oy - 1, dirW, h + 2, 0x2a2a36, 0x0a0a10, 32);
    R.text(dx, oy - 1, ' STORE DIRECTORY ', 0xffe08a, 0x2a2a36);
    let row = 0;
    lv.zones.forEach((z, i) => {
      if (i === 0 || z.cells < 8 || row >= h - 1) return;
      R.put(dx, oy + row, key(i).charCodeAt(0), 0x101018, shade(z.col, 1));
      const nm = z.name.slice(0, dirW - 4);
      R.text(dx + 2, oy + row, nm, shade(z.col, 1), 0x0a0a10);
      const room = dirW - 4 - nm.length - 1;
      if (z.sub && room > 3) R.text(dx + 3 + nm.length, oy + row, z.sub.slice(0, room), 0x6f7890, 0x0a0a10);
      row++;
    });
    const foot = 'LEVEL ' + (p.zSmooth > 2 ? '2' : '1') + '   [TAB] CLOSE';
    R.text(dx, oy + h, foot, 0x8f98ac, 0x0a0a10);
  } else {
    R.text(ox, oy + h, ' [TAB] CLOSE ', 0x8f98ac, 0x2a2a36);
  }
}

/* ------------------------------------------------------------------ */
function frame(now) {
  requestAnimationFrame(frame);
  const R = Game.R;
  let dt = (now - Game.last) / 1000;
  Game.last = now;
  if (!isFinite(dt) || dt <= 0) dt = 0.016;
  if (dt > 0.1) dt = 0.1;
  Game.fpsAcc += dt; Game.fpsN++;
  if (Game.fpsAcc > 0.35) { Game.fps = Math.round(Game.fpsN / Game.fpsAcc); Game.fpsAcc = 0; Game.fpsN = 0; }

  if (!Game.paused && !Game.over) {
    Game.t += dt;
    updatePlayer(dt);
    updateEntities(dt);
    if (Game.firing) fire();
  }
  Game.fireT -= dt; Game.kickT -= dt;
  Game.msgT -= dt; Game.zoneT -= dt;
  Game.hurt = Math.max(0, Game.hurt - dt * 1.6);
  Game.flash = Math.max(0, Game.flash - dt * 1.6);

  const p = Game.p;
  const cam = Game.cam = {
    x: p.x, y: p.y, z: p.z,
    dx: Math.cos(p.a), dy: Math.sin(p.a),
    plane: 0.84,
    plx: -Math.sin(p.a) * 0.84, ply: Math.cos(p.a) * 0.84,
    horizon: R.rows / 2 + p.pitch * R.rows
  };
  R.clear(0);
  renderWorld(R, Game.lv, cam, Game.t);
  drawEntities();
  drawHUD();
  R.present();
}

/* ------------------------------------------------------------------ */
function initInput() {
  const cv = Game.R.cv;
  addEventListener('keydown', e => {
    Game.keys[e.code] = true;
    if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.code === 'Space') { Game.firing = true; if (Game.started && !Game.paused) fire(); }
    if (e.code === 'Tab') Game.bigMap = !Game.bigMap;
    if (e.code === 'KeyM') Game.showMap = !Game.showMap;
    if (e.code === 'KeyR') cycleRes();
    if (e.code === 'KeyF') toggleFull();
    if (e.code === 'Enter' && Game.over) { resetGame(); }
    if (e.code === 'Escape') stop();
  });
  addEventListener('keyup', e => {
    Game.keys[e.code] = false;
    if (e.code === 'Space') Game.firing = false;
  });
  cv.addEventListener('mousedown', () => { if (Game.started) { Game.firing = true; fire(); } });
  addEventListener('mouseup', () => { Game.firing = false; });
  addEventListener('mousemove', e => {
    if (!Game.locked) return;
    const p = Game.p;
    p.a += e.movementX * 0.0026;
    p.pitch = Math.max(-0.32, Math.min(0.32, p.pitch - e.movementY * 0.0016));
  });
  document.addEventListener('pointerlockchange', () => {
    Game.locked = document.pointerLockElement === cv;
    // losing the pointer is how you pause; the arrow keys still steer without it
    if (!Game.locked) stop();
  });
  cv.addEventListener('click', () => { if (!Game.started) start(); });
  document.getElementById('start').addEventListener('click', start);
  addEventListener('resize', () => Game.R.resize());
  for (const id of ['low', 'high', 'ultra'])
    document.getElementById('res-' + id).addEventListener('click', (ev) => {
      ev.stopPropagation(); setRes(id);
    });
}
/* Pointer lock is a nicety, not a requirement - if the browser refuses it
   (an iframe, a locked-down context) the game still plays on the keyboard. */
function start() {
  Game.started = true; Game.paused = false;
  document.getElementById('overlay').style.display = 'none';
  const r = Game.R.cv.requestPointerLock && Game.R.cv.requestPointerLock();
  if (r && r.catch) r.catch(() => {});
}
function stop() {
  Game.started = false; Game.paused = true; Game.firing = false;
  document.getElementById('overlay').style.display = 'flex';
  if (document.pointerLockElement) document.exitPointerLock();
}

function setRes(m) {
  Game.R.setMode(m);
  for (const id of ['low', 'high', 'ultra'])
    document.getElementById('res-' + id).classList.toggle('on', id === m);
  say('RESOLUTION: ' + RES_MODES[m].name + '  ' + Game.R.cols + 'x' + Game.R.rows);
}
function cycleRes() {
  const order = ['low', 'high', 'ultra'];
  setRes(order[(order.indexOf(Game.R.mode) + 1) % order.length]);
}
function toggleFull() {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen();
  else document.exitFullscreen();
}

function boot() {
  Game.R = new Renderer(document.getElementById('screen'));
  resetGame();
  initInput();
  setRes('low');
  Game.last = performance.now();
  requestAnimationFrame(frame);
}
