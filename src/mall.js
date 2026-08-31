'use strict';
/* =============================================================
   THE LEVEL - "NORTHGATE ASCII MALL"

   The world is a height field.  Every cell carries
     fl : floor height (top of the walkable surface)
     ce : ceiling height        -> fl >= ce means "solid wall"
     mt : surface material (floor + any vertical face)
     cm : ceiling material
     zn : zone id (used for the "you are entering..." banner)
     ex,ey : escalator conveyor velocity
   Stairs / escalators are simply cells whose floor height ramps.
   ============================================================= */

const SOLID = 999;

/* ---- surface patterns ------------------------------------------- */
const PAT = {
  FLAT: 0, MARBLE: 1, TILE: 2, CARPET: 3, STEPS: 4, STAIR: 5,
  GRID: 6, SKY: 7, PANEL: 8, BRICK: 9, GLASS: 10, WATER: 11,
  GRASS: 12, WOOD: 13, NEON: 14, SHELF: 15
};

function hash2(a, b) {
  let h = (a * 73856093) ^ (b * 19349663);
  h = (h ^ (h >>> 13)) * 1274126177;
  return (h ^ (h >>> 16)) >>> 0;
}
const _f = Math.floor;

/* u,v are surface coordinates in world units, t is seconds.
   Patterns stay deliberately sparse: the background colour carries the
   surface, the glyphs carry the structure.  Dense '#' fills read as noise. */
function patChar(p, u, v, t) {
  switch (p) {
    case PAT.MARBLE: {
      const fu = u - _f(u), fv = v - _f(v);
      if (fu < 0.06 || fv < 0.06) return 46;                  // faint joint
      const h = hash2(_f(u * 2), _f(v * 2)) & 31;
      return h === 0 ? 96 : (h < 3 ? 46 : 32);                 // ` .
    }
    case PAT.TILE: {
      const fu = u - _f(u), fv = v - _f(v);
      if (fu < 0.1 && fv < 0.1) return 43;                     // +
      if (fv < 0.09) return 45;                                // -
      if (fu < 0.09) return 124;                               // |
      return ((hash2(_f(u * 2), _f(v * 2)) & 15) === 0) ? 46 : 32;
    }
    case PAT.CARPET: {
      const h = hash2(_f(u * 3), _f(v * 3)) & 7;
      return h === 0 ? 58 : (h === 1 ? 44 : (h === 2 ? 46 : 32));
    }
    case PAT.STEPS: {                                          // animated escalator
      const s = (v * 2.0 - t * 2.4);
      const fs = s - Math.floor(s);
      return fs < 0.22 ? 61 : (fs < 0.44 ? 45 : 32);           // = -
    }
    case PAT.STAIR: {
      const fv = v * 2 - Math.floor(v * 2);
      return fv < 0.22 ? 61 : (fv < 0.4 ? 45 : 32);
    }
    case PAT.GRID: {                                           // suspended ceiling
      const gu = u / 3, gv = v / 3;                            // downlights every 3 units
      if (Math.abs(gu - _f(gu) - 0.5) < 0.06 && Math.abs(gv - _f(gv) - 0.5) < 0.06) return 111;
      const fu = u * 0.5 - _f(u * 0.5), fv = v * 0.5 - _f(v * 0.5);
      if (fu < 0.05 && fv < 0.05) return 43;
      if (fu < 0.05 || fv < 0.05) return (fu < 0.05 ? 124 : 45);
      return 32;
    }
    case PAT.SKY: {
      const fu = u * 0.34 - _f(u * 0.34), fv = v * 0.34 - _f(v * 0.34);
      if (fu < 0.05 || fv < 0.05) return 43;                   // glazing bars
      const h = hash2(_f(u * 2), _f(v * 2)) & 31;
      return h === 0 ? 42 : (h < 4 ? 126 : 32);                // * ~ clouds
    }
    case PAT.PANEL: {                                          // plaster / panelling
      const fu = u - _f(u), fv = v * 0.5 - _f(v * 0.5);
      if (fu < 0.07) return 124;
      if (fv < 0.05) return 45;
      return ((hash2(_f(u * 2), _f(v * 2)) & 15) === 0) ? 58 : 32;
    }
    case PAT.BRICK: {
      const row = _f(v * 3);
      const off = (row & 1) ? 0.5 : 0;
      const fu = (u + off) - _f(u + off), fv = v * 3 - row;
      if (fv < 0.13) return 45;
      if (fu < 0.08) return 124;
      return 32;
    }
    case PAT.GLASS: {                                          // balustrade glazing
      const fu = u - _f(u), fv = v - _f(v);
      if (fv < 0.1) return 61;
      if (fu < 0.08) return 124;
      return ((hash2(_f(u * 2), _f(v * 2)) & 7) === 0) ? 47 : 32;
    }
    case PAT.WATER: {
      const s = Math.sin(u * 3.1 + t * 2.3) + Math.sin(v * 2.7 - t * 1.7);
      return s > 1.1 ? 126 : (s > 0.1 ? 45 : 32);
    }
    case PAT.GRASS: {
      const h = hash2(_f(u * 5), _f(v * 5)) & 3;
      return h === 0 ? 34 : (h === 1 ? 39 : 44);
    }
    case PAT.WOOD: {
      const fv = v * 1.5 - _f(v * 1.5);
      return fv < 0.07 ? 61 : ((hash2(_f(u * 2), _f(v)) & 7) === 0 ? 126 : 32);
    }
    case PAT.NEON: {                                           // back-lit shop wall
      const fv = v * 1.5 - _f(v * 1.5);
      if (fv < 0.14) return 61;
      const h = hash2(_f(u * 2), _f(v * 2)) & 7;
      return h === 0 ? 42 : (h === 1 ? 111 : 32);
    }
    case PAT.SHELF: {                                          // merchandise racking
      const fv = v * 1.6 - _f(v * 1.6);
      if (fv < 0.16) return 61;
      const h = hash2(_f(u * 3), _f(v * 2)) & 3;
      return h === 0 ? 111 : (h === 1 ? 91 : 32);
    }
    default: return 32;
  }
}

/* ---- materials --------------------------------------------------- */
const MAT = [];
const lum = c => (((c >> 16) & 255) * 0.299 + ((c >> 8) & 255) * 0.587 + (c & 255) * 0.114) / 255;
function defMat(name, o) {
  const m = Object.assign({
    name, f: 0x808080, w: 0x808080, c: 0x404040,
    fp: PAT.FLAT, wp: PAT.PANEL, cp: PAT.GRID, glow: 0, emis: 0.20
  }, o);
  // perceptual weight of each surface, used to pick the ASCII shading glyph
  m.cap = o.cap;
  m.lf = 0.35 + lum(m.f) * 0.8; m.lw = 0.35 + lum(m.w) * 0.8; m.lc = 0.35 + lum(m.c) * 0.8;
  MAT.push(m);
  return MAT.length - 1;
}

const M_WALL   = defMat('wall',      { f: 0x2a2c35, w: 0xc4ccd9, wp: PAT.PANEL, emis: .28 });
const M_CONC   = defMat('concourse', { f: 0xf2ece0, w: 0xc4ccd9, fp: PAT.MARBLE, emis: 0.34 });
const M_TERR   = defMat('terrace',   { f: 0xe4dff2, w: 0xc6bee0, fp: PAT.TILE, emis: 0.34 });
const M_GAMES  = defMat('games',     { f: 0x4b1f7a, w: 0xb14bff, fp: PAT.CARPET, wp: PAT.NEON, emis: .46 });
const M_TOYS   = defMat('toys',      { f: 0xff7ab8, w: 0xffd23f, fp: PAT.CARPET, wp: PAT.BRICK, emis: .40 });
const M_BOOKS  = defMat('books',     { f: 0x8a5a33, w: 0xc9924f, fp: PAT.WOOD,   wp: PAT.SHELF });
const M_DEPT   = defMat('dept',      { f: 0x2b9d94, w: 0x36c7bb, fp: PAT.TILE,   wp: PAT.SHELF, emis: .36 });
const M_SPORT  = defMat('sport',     { f: 0x2f9b3f, w: 0x59d16a, fp: PAT.CARPET, wp: PAT.SHELF });
const M_PHARM  = defMat('pharm',     { f: 0xecf7f0, w: 0x35d17e, fp: PAT.TILE,   wp: PAT.SHELF, emis: .40 });
const M_COFFEE = defMat('coffee',    { f: 0x6b4429, w: 0xa9713c, fp: PAT.WOOD,   wp: PAT.BRICK });
const M_WC     = defMat('wc',        { f: 0xdfeaf5, w: 0xa8cae6, fp: PAT.TILE,   wp: PAT.TILE });
const M_ELEC   = defMat('elec',      { f: 0x22314f, w: 0x2fb8ff, fp: PAT.TILE,   wp: PAT.NEON,  emis: .46 });
const M_MUSIC  = defMat('music',     { f: 0x4a1750, w: 0xff54bd, fp: PAT.CARPET, wp: PAT.NEON,  emis: .46 });
const M_JEWEL  = defMat('jewel',     { f: 0x4a3f27, w: 0xffd54a, fp: PAT.TILE,   wp: PAT.PANEL, emis: .46 });
const M_CINE   = defMat('cinema',    { f: 0x5e1620, w: 0xe8384f, fp: PAT.CARPET, wp: PAT.NEON,  emis: .44 });
const M_FOOD   = defMat('food',      { f: 0xf7e2b4, w: 0xff8a4a, fp: PAT.TILE,   wp: PAT.BRICK, emis: .40 });
const M_ESC    = defMat('escalator', { f: 0xbcc9d8, w: 0x6c7987, fp: PAT.STEPS,  wp: PAT.PANEL, cap: 0xd7e2ee, emis: .30 });
const M_STAIR  = defMat('stairs',    { f: 0xcfc6b4, w: 0x8e8474, fp: PAT.STAIR,  wp: PAT.BRICK, cap: 0xe6ddc8, emis: .28 });
const M_RAIL   = defMat('railing',   { f: 0x7d8899, w: 0x7d8899, fp: PAT.FLAT,   wp: PAT.PANEL, cap: 0xffd76a, emis: .32 });
const M_PLANT  = defMat('planter',   { f: 0x3fbf5f, w: 0x8f5f3d, fp: PAT.GRASS,  wp: PAT.BRICK, cap: 0xc98a5a });
const M_COUNT  = defMat('counter',   { f: 0x8d6236, w: 0x7a5330, fp: PAT.WOOD,   wp: PAT.WOOD, cap: 0xd9a86a });
const M_WATER  = defMat('water',     { f: 0x35b6f5, w: 0xbfc7cf, fp: PAT.WATER,  wp: PAT.BRICK, emis: .52 });
const M_STONE  = defMat('stone',     { f: 0xb9b2a4, w: 0x8e887c, fp: PAT.TILE,   wp: PAT.BRICK, cap: 0xd8d2c4 });
const M_CEIL   = defMat('ceiling',   { c: 0x939eb2, cp: PAT.GRID, emis: 0.36 });
const M_SKY    = defMat('skylight',  { c: 0xbfe6ff, cp: PAT.SKY, emis: .95 });
const M_VOID   = defMat('void',      { f: 0x0a0a0e, w: 0x1a1a22, c: 0x0a0a0e });

/* ---- level build ------------------------------------------------- */
function buildMall() {
  const W = 64, H = 48, N = W * H;
  const fl = new Float32Array(N).fill(SOLID);
  const ce = new Float32Array(N).fill(3.2);
  const mt = new Uint8Array(N).fill(M_WALL);
  const cm = new Uint8Array(N).fill(M_CEIL);
  const zn = new Uint8Array(N);
  const ex = new Float32Array(N), ey = new Float32Array(N);

  const zones = [{ name: 'MALL CONCOURSE', sub: 'LEVEL 1', col: 0xffe9a8 }];
  const signs = [], props = [], enemies = [], pickups = [], npcs = [];

  const TOP = 3.6;          // terrace floor height
  const HIGH = 8.0;         // atrium ceiling
  const SHOP_C = 3.2;       // ground shop ceiling

  const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  function fill(x0, y0, w, h, m, f, c, z, cmat) {
    for (let y = y0; y < y0 + h; y++)
      for (let x = x0; x < x0 + w; x++) {
        if (!inb(x, y)) continue;
        const i = y * W + x;
        mt[i] = m; fl[i] = f; ce[i] = c;
        if (z !== undefined) zn[i] = z;
        if (cmat !== undefined) cm[i] = cmat;
      }
  }
  function wallLine(x0, y0, w, h, m) {
    for (let y = y0; y < y0 + h; y++)
      for (let x = x0; x < x0 + w; x++) {
        if (!inb(x, y)) continue;
        const i = y * W + x;
        mt[i] = m; fl[i] = SOLID; ce[i] = 0;
      }
  }
  function zone(name, sub, col) { zones.push({ name, sub, col }); return zones.length - 1; }

  /* --- base plates ------------------------------------------------ */
  const zUpper = zone('UPPER TERRACE', 'LEVEL 2', 0xc9b6ff);
  fill(2, 2, 32, 44, M_CONC, 0, HIGH, 0, M_CEIL);          // ground concourse
  fill(38, 2, 24, 44, M_TERR, TOP, HIGH, zUpper, M_CEIL);  // upper terrace
  fill(34, 2, 4, 44, M_CONC, 0, HIGH, 0, M_CEIL);          // transition strip

  // glazed roof over the atrium
  for (let y = 8; y < 40; y++) for (let x = 26; x < 46; x++) cm[y * W + x] = M_SKY;

  /* --- shops ------------------------------------------------------
     side: 'S' | 'N' | 'E' | 'W'  = which face carries the storefront */
  function shop(o) {
    const z = zone(o.name, o.sub, o.tag || MAT[o.mat].w);
    const { x, y, w, h, mat, side } = o;
    const base = o.level ? TOP : 0;
    const top = base + (o.level ? 3.2 : SHOP_C);
    fill(x, y, w, h, mat, base, top, z);
    // solid shell
    wallLine(x, y, w, 1, mat); wallLine(x, y + h - 1, w, 1, mat);
    wallLine(x, y, 1, h, mat); wallLine(x + w - 1, y, 1, h, mat);
    // storefront opening: knock the front wall out, leave a low soffit
    const openW = Math.max(3, (side === 'N' || side === 'S' ? w : h) - 4);
    let sx, sy, sw, sh, cx, cy, nx = 0, ny = 0;
    if (side === 'S') { sw = openW; sh = 1; sx = x + ((w - openW) >> 1); sy = y + h - 1; ny = 1; }
    else if (side === 'N') { sw = openW; sh = 1; sx = x + ((w - openW) >> 1); sy = y; ny = -1; }
    else if (side === 'E') { sw = 1; sh = openW; sx = x + w - 1; sy = y + ((h - openW) >> 1); nx = 1; }
    else { sw = 1; sh = openW; sx = x; sy = y + ((h - openW) >> 1); nx = -1; }
    fill(sx, sy, sw, sh, mat, base, base + 2.6, z);   // soffit above the entrance
    cx = sx + sw / 2; cy = sy + sh / 2;
    // the fascia sign spans the whole storefront, not just the doorway
    const span = ((side === 'N' || side === 'S') ? w : h) - 1.2;
    signs.push({
      x: cx + nx * 0.6, y: cy + ny * 0.6, z: base + 3.25, tall: 1.05,
      text: o.name, col: MAT[mat].w, back: 0x0e0e15, span
    });
    if (o.sub) signs.push({
      x: cx + nx * 0.6, y: cy + ny * 0.6, z: base + 2.66, tall: 0.5,
      text: o.sub, col: 0xfff3c4, back: 0x0e0e15, span: span * 0.8
    });
    return { z, x, y, w, h, base, side };
  }

  /* ground floor, north row */
  const s1 = shop({ name: 'PIXEL PALACE', sub: 'ARCADE', x: 3, y: 2, w: 10, h: 8, mat: M_GAMES, side: 'S' });
  const s2 = shop({ name: 'TOYBOX', sub: 'TOYS', x: 15, y: 2, w: 9, h: 8, mat: M_TOYS, side: 'S' });
  const s3 = shop({ name: 'PAGE TURNER', sub: 'BOOKS', x: 25, y: 2, w: 8, h: 8, mat: M_BOOKS, side: 'S' });
  /* ground floor, south row */
  const s4 = shop({ name: 'MEGAMART', sub: 'DEPARTMENT STORE', x: 3, y: 37, w: 14, h: 9, mat: M_DEPT, side: 'N' });
  const s5 = shop({ name: 'PEAK GEAR', sub: 'SPORTS', x: 19, y: 38, w: 8, h: 8, mat: M_SPORT, side: 'N' });
  const s6 = shop({ name: 'WELLCO', sub: 'PHARMACY', x: 28, y: 38, w: 6, h: 8, mat: M_PHARM, side: 'N' });
  /* ground floor, west wall */
  const s7 = shop({ name: 'BEAN THERE', sub: 'COFFEE', x: 2, y: 13, w: 7, h: 7, mat: M_COFFEE, side: 'E' });
  const s8 = shop({ name: 'RESTROOMS', sub: 'WC', x: 2, y: 23, w: 7, h: 7, mat: M_WC, side: 'E' });
  /* upper terrace */
  const s9 = shop({ name: 'VOLTZ', sub: 'ELECTRONICS', x: 40, y: 2, w: 10, h: 9, mat: M_ELEC, side: 'S', level: 1 });
  const s10 = shop({ name: 'VINYL VAULT', sub: 'MUSIC', x: 51, y: 2, w: 10, h: 9, mat: M_MUSIC, side: 'S', level: 1 });
  const s11 = shop({ name: 'LUXE', sub: 'JEWELRY', x: 40, y: 37, w: 8, h: 9, mat: M_JEWEL, side: 'N', level: 1 });
  const s12 = shop({ name: 'CINE NINE', sub: 'CINEMA', x: 50, y: 37, w: 11, h: 9, mat: M_CINE, side: 'N', level: 1 });

  /* food court: open plan on the terrace, stalls along the east wall */
  const zFood = zone('FOOD COURT', 'LEVEL 2', 0xffa04a);
  fill(48, 13, 13, 23, M_FOOD, TOP, TOP + 3.4, zFood);
  wallLine(48, 13, 13, 1, M_FOOD); wallLine(48, 35, 13, 1, M_FOOD);
  wallLine(60, 13, 1, 23, M_FOOD);
  const stalls = [['BURGER BARN', 15], ['NOODLE NOOK', 22], ['PIZZA PIT', 29]];
  for (const [nm, sy] of stalls) {
    wallLine(57, sy, 1, 5, M_FOOD);
    fill(58, sy, 2, 5, M_FOOD, TOP, TOP + 2.6, zFood);
    fill(57, sy + 1, 1, 3, M_COUNT, TOP + 1.1, TOP + 3.4, zFood);
    signs.push({ x: 56.35, y: sy + 2.5, z: TOP + 1.9, tall: 0.72, text: nm, col: 0xffd08a, back: 0x241208, span: 4.4 });
  }
  // food court tables
  for (let ty = 16; ty <= 32; ty += 4)
    for (let tx = 50; tx <= 55; tx += 3) {
      fill(tx, ty, 1, 1, M_COUNT, TOP + 0.85, TOP + 3.4, zFood);
      props.push({ spr: 'snack', x: tx + 0.5, y: ty + 0.5, z: TOP + 0.9, s: 0.16 });
    }

  /* --- stairs & escalators in the transition strip ----------------- */
  const zStair = zone('GRAND STAIRCASE', 'TO LEVEL 2', 0xdcd2bb);
  const zEsc = zone('ESCALATOR', 'MIND THE STEP', 0xa9d8ff);
  fill(34, 2, 4, 1, M_TERR, TOP, HIGH, zUpper);               // top landing
  for (let y = 3; y <= 12; y++) {                              // stairs (0.4 / step)
    const h = TOP * (12 - y) / 9;
    fill(34, y, 4, 1, M_STAIR, h, HIGH, zStair);
  }
  for (let y = 14; y <= 24; y++) {                             // escalator UP (-y)
    const h = TOP * (24 - y) / 10;
    fill(34, y, 4, 1, M_ESC, h, HIGH, zEsc);
    // the comb plate at the very top must not keep pushing riders off the end
    if (y > 14) for (let x = 34; x < 38; x++) { ey[y * W + x] = -1.55; }
  }
  for (let y = 26; y <= 36; y++) {                             // escalator DOWN (+y)
    const h = TOP * (36 - y) / 10;
    fill(34, y, 4, 1, M_ESC, h, HIGH, zEsc);
    for (let x = 34; x < 38; x++) { ey[y * W + x] = 1.55; }
  }
  // end balustrades so nobody walks off the head of an escalator into the atrium
  fill(34, 13, 4, 1, M_RAIL, TOP + 0.9, HIGH, zEsc);
  fill(34, 25, 4, 1, M_RAIL, TOP + 0.9, HIGH, zEsc);

  /* --- terrace edge railing, with gaps at each landing -------------- */
  const gaps = new Set();
  for (const g of [[2, 4], [14, 15], [26, 27]]) for (let y = g[0]; y <= g[1]; y++) gaps.add(y);
  for (let y = 2; y < 46; y++) {
    if (gaps.has(y)) continue;
    const i = y * W + 38;
    if (fl[i] === SOLID) continue;
    mt[i] = M_RAIL; fl[i] = TOP + 1.05; ce[i] = HIGH;
  }
  // balustrade down the west side of the stair / escalator wells
  for (let y = 3; y <= 36; y++) {
    const hs = fl[y * W + 34];
    if (hs === SOLID || hs < 0.55) continue;
    const i = y * W + 33;
    if (fl[i] === SOLID) continue;
    mt[i] = M_RAIL; fl[i] = hs + 1.0; ce[i] = HIGH;
  }

  /* --- atrium centrepiece: fountain -------------------------------- */
  const zPlaza = zone('CENTRE PLAZA', 'FOUNTAIN COURT', 0x7fdcff);
  fill(15, 19, 7, 7, M_STONE, 0.42, HIGH, zPlaza);   // rim: low enough to step onto
  fill(16, 20, 5, 5, M_WATER, 0.06, HIGH, zPlaza);   // shallow basin - you can paddle
  fill(18, 22, 1, 1, M_STONE, 1.15, HIGH, zPlaza);   // the jet plinth

  /* --- street furniture -------------------------------------------- */
  const planters = [[11, 12], [11, 33], [24, 12], [24, 33], [30, 16], [30, 29],
                    [43, 14], [43, 33], [46, 22]];
  for (const [px, py] of planters) {
    const lvl = px >= 38 ? TOP : 0;
    fill(px, py, 2, 2, M_PLANT, lvl + 0.7, HIGH);
    props.push({ spr: 'plant', x: px + 1, y: py + 1, z: lvl + 0.7, s: 0.30 });
  }
  const kiosks = [[20, 15], [20, 30], [41, 20]];
  for (const [kx, ky] of kiosks) {
    const lvl = kx >= 38 ? TOP : 0;
    fill(kx, ky, 3, 2, M_COUNT, lvl + 1.15, HIGH);
  }
  // benches
  for (const [bx, by] of [[13, 22], [26, 22], [13, 27], [26, 27], [44, 26]]) {
    const lvl = bx >= 38 ? TOP : 0;
    fill(bx, by, 1, 2, M_COUNT, lvl + 0.42, HIGH);
  }

  /* --- shop fittings ------------------------------------------------ */
  function rack(s, rx, ry, rw, rh, hgt) {
    fill(s.x + rx, s.y + ry, rw, rh, mt[(s.y + ry) * W + s.x + rx], s.base + (hgt || 1.5),
         s.base + (s.base ? 3.2 : SHOP_C));
  }
  rack(s1, 1, 1, 1, 5); rack(s1, 3, 1, 1, 5); rack(s1, 5, 1, 1, 5); rack(s1, 7, 1, 3, 1, 1.2);
  rack(s2, 1, 1, 6, 1, 1.3); rack(s2, 1, 3, 6, 1, 1.3); rack(s2, 1, 5, 3, 1, 1.3);
  rack(s3, 1, 1, 1, 6); rack(s3, 3, 1, 1, 6); rack(s3, 5, 1, 1, 6);
  rack(s4, 1, 1, 12, 1); rack(s4, 1, 3, 12, 1); rack(s4, 1, 5, 5, 1); rack(s4, 8, 5, 5, 1);
  rack(s5, 1, 1, 6, 1); rack(s5, 1, 3, 6, 1);
  rack(s6, 1, 1, 4, 1); rack(s6, 1, 3, 4, 1);
  rack(s7, 4, 1, 1, 5, 1.15);
  rack(s8, 1, 1, 1, 5, 1.4); rack(s8, 3, 1, 1, 5, 1.4);
  rack(s9, 1, 1, 8, 1, 1.4); rack(s9, 1, 3, 8, 1, 1.4); rack(s9, 1, 5, 4, 1, 1.4);
  rack(s10, 1, 1, 8, 1, 1.35); rack(s10, 1, 3, 8, 1, 1.35); rack(s10, 1, 5, 8, 1, 1.35);
  rack(s11, 1, 2, 6, 1, 1.15); rack(s11, 1, 5, 6, 1, 1.15);
  rack(s12, 1, 1, 9, 1, 1.6); rack(s12, 1, 4, 9, 1, 1.6);
  // WC stalls get their own dividers
  fill(s8.x + 1, s8.y + 2, 5, 1, M_WC, 1.6, SHOP_C);

  /* --- entrance vestibule ------------------------------------------ */
  const zEnt = zone('NORTHGATE MALL', 'MAIN ENTRANCE', 0xffe9a8);
  fill(2, 32, 6, 4, M_STONE, 0, 4.2, zEnt);
  signs.push({ x: 8.62, y: 34, z: 2.5, tall: 1.1, text: 'NORTHGATE MALL', col: 0xffe08a, back: 0x181410, span: 3.6 });
  signs.push({ x: 33.45, y: 21.5, z: 4.6, tall: 1.3, text: 'LEVEL 2', col: 0xa9e8ff, back: 0x101820, span: 4.0 });
  signs.push({ x: 33.45, y: 8.0, z: 4.6, tall: 1.3, text: 'STAIRS UP', col: 0xa9ffc4, back: 0x101820, span: 4.0 });

  /* --- inhabitants -------------------------------------------------- */
  const droneSpots = [[20, 11], [29, 24], [24, 10], [42, 18], [54, 24], [45, 40], [8, 21], [31, 34]];
  for (const [x, y] of droneSpots)
    enemies.push({ type: 'drone', x: x + .5, y: y + .5, hp: 26, spd: 1.55, dmg: 7, score: 100 });
  const cartSpots = [[6, 17], [27, 16], [46, 30], [52, 12], [10, 25]];
  for (const [x, y] of cartSpots)
    enemies.push({ type: 'cart', x: x + .5, y: y + .5, hp: 16, spd: 2.5, dmg: 6, score: 60 });

  for (const [x, y, k] of [[6, 11, 'battery'], [31, 12, 'battery'], [21, 35, 'snack'],
                           [43, 24, 'battery'], [53, 34, 'snack'], [10, 44, 'snack'],
                           [59, 6, 'battery'], [4, 27, 'snack'], [29, 44, 'battery'],
                           [45, 8, 'snack']])
    pickups.push({ x: x + .5, y: y + .5, kind: k });

  const npcSpots = [[13, 16], [22, 27], [28, 20], [17, 12], [30, 40], [8, 35],
                    [41, 16], [45, 31], [52, 20], [55, 28], [43, 8], [52, 42]];
  npcSpots.forEach((p, i) => npcs.push({
    x: p[0] + .5, y: p[1] + .5, tint: SHOPPER_TINTS[i % SHOPPER_TINTS.length],
    dir: Math.random() * 6.28, t: Math.random() * 4
  }));

  // centroid of each zone, for the directory markers on the floorplan
  const acc = zones.map(() => ({ x: 0, y: 0, n: 0 }));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (fl[i] >= ce[i]) continue;
    const a = acc[zn[i]]; a.x += x; a.y += y; a.n++;
  }
  zones.forEach((z, i) => {
    const a = acc[i];
    z.cx = a.n ? a.x / a.n : 0; z.cy = a.n ? a.y / a.n : 0; z.cells = a.n;
  });

  return {
    W, H, fl, ce, mt, cm, zn, ex, ey, zones, signs, props, enemies, pickups, npcs,
    TOP, spawn: { x: 14.5, y: 33.5, a: -1.0 }
  };
}
