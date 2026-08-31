/* Headless functional tests for the ASCII mall.  `npm test`
   Drives the real game loop in Chromium and asserts the level actually works:
   escalators carry you, stairs climb, railings hold, every shop is reachable. */
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--no-sandbox']
  });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html'));
  await p.waitForTimeout(400);
  const res = await p.evaluate(() => {
    const out = [];
    const ok = (name, cond, info) => out.push((cond ? 'PASS  ' : 'FAIL  ') + name + (info ? '   ' + info : ''));
    Game.peaceful = true;
    const sim = (secs, keys) => {
      Game.keys = {}; for (const k of (keys || [])) Game.keys[k] = true;
      for (let i = 0; i < secs * 60; i++) updatePlayer(1 / 60);
      Game.keys = {};
    };
    const place = (x, y, a) => {
      Game.p.x = x; Game.p.y = y; Game.p.a = a; Game.p.vx = Game.p.vy = 0;
      Game.p.zSmooth = floorAt(Game.lv, x, y);
    };
    const zoneName = () => Game.lv.zones[Game.lv.zn[cellIdx(Game.lv, Game.p.x, Game.p.y)]].name;

    // 1. escalator UP carries you without pressing anything
    place(35.5, 23.5, -Math.PI / 2);
    const y0 = Game.p.y; sim(11);
    ok('escalator UP carries player to level 2',
       Game.p.zSmooth > 3.4 && Game.p.y < y0 - 6,
       'y ' + y0.toFixed(1) + '->' + Game.p.y.toFixed(1) + '  z=' + Game.p.zSmooth.toFixed(2));

    // 2. step off onto the terrace through the railing gap
    place(36.5, 14.5, 0); sim(2.5, ['KeyW']);
    ok('walk off escalator onto terrace', Game.p.x > 38.5 && Game.p.zSmooth > 3.4,
       'x=' + Game.p.x.toFixed(1) + ' z=' + Game.p.zSmooth.toFixed(2) + ' zone=' + zoneName());

    // 3. the terrace railing stops you falling into the atrium
    place(39.5, 22.0, Math.PI); sim(3, ['KeyW']);
    ok('balustrade blocks the drop', Game.p.x > 38.4 && Game.p.zSmooth > 3.4,
       'x=' + Game.p.x.toFixed(1) + ' z=' + Game.p.zSmooth.toFixed(2));

    // 4. escalator DOWN returns you to level 1
    place(35.5, 27.0, Math.PI / 2); const z4 = Game.p.zSmooth; sim(12);
    ok('escalator DOWN returns to level 1', Game.p.zSmooth < 0.3 && Game.p.y > 34,
       'z ' + z4.toFixed(2) + '->' + Game.p.zSmooth.toFixed(2) + ' y=' + Game.p.y.toFixed(1));

    // 5. the grand staircase is walkable in both directions
    place(35.5, 12.5, -Math.PI / 2); sim(6, ['KeyW']);
    ok('grand staircase climbs to level 2', Game.p.zSmooth > 3.4,
       'z=' + Game.p.zSmooth.toFixed(2) + ' y=' + Game.p.y.toFixed(1));
    sim(6, ['KeyS']);
    ok('grand staircase descends', Game.p.zSmooth < 0.3, 'z=' + Game.p.zSmooth.toFixed(2));

    // 6. every shop interior is reachable and named
    const lv = Game.lv, seen = new Set();
    for (let y = 0; y < lv.H; y++) for (let x = 0; x < lv.W; x++) {
      const i = y * lv.W + x;
      if (lv.fl[i] < lv.ce[i]) seen.add(lv.zn[i]);
    }
    const missing = lv.zones.map((z, i) => i).filter(i => !seen.has(i)).map(i => lv.zones[i].name);
    ok('every zone has walkable floor', missing.length === 0, missing.join(', ') || (seen.size + ' zones'));

    // 7. walk into a shop through its doorway
    place(19.5, 12.0, -Math.PI / 2); sim(3, ['KeyW']);
    ok('can walk into TOYBOX', zoneName() === 'TOYBOX', 'zone=' + zoneName() + ' pos=' +
       Game.p.x.toFixed(1) + ',' + Game.p.y.toFixed(1));

    // 8. walls are solid
    place(19.5, 12.0, Math.PI); sim(4, ['KeyW']);
    ok('cannot leave the building westward', Game.p.x > 1.5, 'x=' + Game.p.x.toFixed(2));

    // 9. shooting an enemy kills it
    Game.peaceful = false;
    place(20.5, 14.0, -Math.PI / 2);
    Game.p.pitch = 0;
    const drone = Game.enemies.find(e => e.type === 'drone');
    drone.x = 20.5; drone.y = 11.5; drone.z = 0; drone.alive = true; drone.hp = 26;
    let shots = 0;
    for (let i = 0; i < 12 && drone.alive; i++) { Game.fireT = 0; fire(); shots++; }
    ok('hitscan kills a security drone', !drone.alive, shots + ' shots, score=' + Game.p.score);
    Game.peaceful = true;

    // 10. every zone is actually reachable on foot from the spawn
    const W = lv.W, H = lv.H, seenC = new Uint8Array(W * H);
    const sx = Math.floor(lv.spawn.x), sy = Math.floor(lv.spawn.y);
    const q = [sy * W + sx]; seenC[q[0]] = 1;
    const reach = new Set([lv.zn[q[0]]]);
    while (q.length) {
      const i = q.pop(), cx = i % W, cy = (i / W) | 0;
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx2 = cx + ox, ny2 = cy + oy;
        if (nx2 < 0 || ny2 < 0 || nx2 >= W || ny2 >= H) continue;
        const j = ny2 * W + nx2;
        if (seenC[j]) continue;
        if (lv.fl[j] >= lv.ce[j]) continue;
        if (lv.fl[j] - lv.fl[i] > 0.52) continue;
        if (lv.ce[j] - lv.fl[j] < 1.72) continue;
        seenC[j] = 1; reach.add(lv.zn[j]); q.push(j);
      }
    }
    const unreach = lv.zones.map((z, i) => i).filter(i => !reach.has(i)).map(i => lv.zones[i].name);
    ok('every zone reachable on foot from spawn', unreach.length === 0,
       unreach.length ? 'unreachable: ' + unreach.join(', ') : reach.size + ' zones reached');

    return out.join('\n');
  });
  console.log(res);
  if (errs.length) console.log('JS ERRORS:\n' + errs.join('\n'));
  await b.close();
  process.exit(res.includes('FAIL') || errs.length ? 1 : 0);
})();
