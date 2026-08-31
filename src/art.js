'use strict';
/* =============================================================
   ASCII FPS - art assets
   * 3x5 pixel font used for the illuminated shop signage
   * sprite sheets (chars + colour keys) for entities & the weapon
   ============================================================= */

const FONT3 = {
  'A': '###,#.#,###,#.#,#.#', 'B': '##.,#.#,##.,#.#,##.',
  'C': '###,#..,#..,#..,###', 'D': '##.,#.#,#.#,#.#,##.',
  'E': '###,#..,##.,#..,###', 'F': '###,#..,##.,#..,#..',
  'G': '###,#..,#.#,#.#,###', 'H': '#.#,#.#,###,#.#,#.#',
  'I': '###,.#.,.#.,.#.,###', 'J': '..#,..#,..#,#.#,###',
  'K': '#.#,#.#,##.,#.#,#.#', 'L': '#..,#..,#..,#..,###',
  'M': '#.#,###,###,#.#,#.#', 'N': '#.#,##.,###,.##,#.#',
  'O': '###,#.#,#.#,#.#,###', 'P': '###,#.#,###,#..,#..',
  'Q': '###,#.#,#.#,###,..#', 'R': '###,#.#,##.,#.#,#.#',
  'S': '###,#..,###,..#,###', 'T': '###,.#.,.#.,.#.,.#.',
  'U': '#.#,#.#,#.#,#.#,###', 'V': '#.#,#.#,#.#,#.#,.#.',
  'W': '#.#,#.#,###,###,#.#', 'X': '#.#,#.#,.#.,#.#,#.#',
  'Y': '#.#,#.#,.#.,.#.,.#.', 'Z': '###,..#,.#.,#..,###',
  '0': '###,#.#,#.#,#.#,###', '1': '.#.,##.,.#.,.#.,###',
  '2': '##.,..#,.#.,#..,###', '3': '###,..#,.##,..#,###',
  '4': '#.#,#.#,###,..#,..#', '5': '###,#..,###,..#,###',
  '6': '###,#..,###,#.#,###', '7': '###,..#,..#,..#,..#',
  '8': '###,#.#,###,#.#,###', '9': '###,#.#,###,..#,###',
  ' ': '...,...,...,...,...', '-': '...,...,###,...,...',
  '.': '...,...,...,...,.#.', "'": '.#.,.#.,...,...,...',
  '!': '.#.,.#.,.#.,...,.#.', '&': '##.,##.,###,#.#,###',
  ':': '...,.#.,...,.#.,...', '/': '..#,..#,.#.,#..,#..',
  '+': '...,.#.,###,.#.,...', '9F': null
};

/* Turn a string into a boolean pixel grid (1 col gap between glyphs). */
function signBitmap(text) {
  const chars = String(text).toUpperCase().split('');
  const glyphs = chars.map(c => (FONT3[c] || FONT3[' ']).split(','));
  const rows = [];
  for (let r = 0; r < 5; r++) {
    let s = '';
    for (let g = 0; g < glyphs.length; g++) {
      s += glyphs[g][r];
      if (g < glyphs.length - 1) s += '.';
    }
    rows.push(s);
  }
  return { w: rows[0].length, h: 5, rows };
}

/* ---------- sprites -------------------------------------------------
   art[] = glyph per pixel, col[] = palette key per pixel, ' ' = clear */
function sprite(art, col, pal) {
  const w = Math.max(...art.map(r => r.length));
  const pad = (r) => r + ' '.repeat(w - r.length);
  return { w, h: art.length, art: art.map(pad), col: col.map(pad), pal };
}

const SPR = {};

SPR.drone = sprite([
  '  _===_  ',
  ' /#####\\ ',
  '|##<O>##|',
  '|#######|',
  ' \\##_##/ ',
  '  =|_|=  ',
  '   """   '
], [
  '  aaaaa  ',
  ' bbbbbbb ',
  'bbbrrrbbb',
  'bbbbbbbbb',
  ' bbbbbbb ',
  '  ccccc  ',
  '   ddd   '
], { a: 0xc9d4e0, b: 0x5d7a99, c: 0xff5a3c, d: 0x9aa6b2, r: 0xff2020 });

SPR.cart = sprite([
  ' \\#####/ ',
  '  |###|  ',
  ' /=====\\ ',
  '|#######|',
  ' \\_____/ ',
  ' (o) (o) '
], [
  ' aaaaaaa ',
  '  aaaaa  ',
  ' bbbbbbb ',
  'bbbbbbbbb',
  ' bbbbbbb ',
  ' cccdccc '
], { a: 0xd9dee6, b: 0xa8b2bd, c: 0x3a3f47, d: 0x2a2e34 });

SPR.shopper = sprite([
  ' ___ ',
  '/o o\\',
  '\\ - /',
  ' |#| ',
  '/###\\',
  '|###|',
  ' /_\\ ',
  ' | | '
], [
  ' hhh ',
  'sffs ',
  'sfffs',
  ' ttt ',
  'ttttt',
  'ttttt',
  ' ppp ',
  ' ppp '
], { h: 0x4a2c17, f: 0xf2c49b, s: 0xf2c49b, t: 0x3fa9f5, p: 0x2b3a55 });

SPR.plant = sprite([
  '  \\|/  ',
  ' \\\\|// ',
  '--*|*--',
  '  /|\\  ',
  '   |   ',
  ' [===] ',
  ' \\___/ '
], [
  '  ggg  ',
  ' ggggg ',
  'gggmggg',
  '  ggg  ',
  '   m   ',
  ' ppppp ',
  ' ppppp '
], { g: 0x3fbf5f, m: 0x2f7a3a, p: 0xc1663f });

SPR.battery = sprite([
  ' [+] ',
  '|###|',
  '|#=#|',
  '|###|',
  ' \\_/ '
], [
  ' yyy ',
  'cccec',
  'ceeec',
  'cccec',
  ' ccc '
], { y: 0xffe066, c: 0x2f6fbf, e: 0x7fe3ff });

SPR.snack = sprite([
  ' ,-. ',
  '(o o)',
  ' \\-/ '
], [
  ' bbb ',
  'bbbbb',
  ' bbb '
], { b: 0xff9f43 });

SPR.boom = sprite([
  ' \\ | / ',
  '- *#* -',
  ' / | \\ '
], [
  ' y y y ',
  'yywwwyy',
  ' y y y '
], { y: 0xffd21e, w: 0xfff6c2 });

/* HUD weapon - the "ZAP-O-MATIC" */
SPR.gun = sprite([
  '       _____       ',
  '      /=====\\      ',
  '     |=======|     ',
  '  ___|=======|___  ',
  ' |###############| ',
  ' |###############| ',
  '  \\#############/  ',
  '   \\___________/   '
], [
  '       eeeee       ',
  '      eeeeeee      ',
  '     eeeeeeeee     ',
  '  gggggggggggggg   ',
  ' gggggggggggggggg  ',
  ' gggggggggggggggg  ',
  '  gggggggggggggg   ',
  '   gggggggggggg    '
], { e: 0x66e0ff, g: 0x8792a2 });

SPR.gunFire = sprite([
  '    \\  ***  /      ',
  '   --*#####*--     ',
  '     |*****|       ',
  '  ___|=====|___    ',
  ' |###############| ',
  ' |###############| ',
  '  \\#############/  ',
  '   \\___________/   '
], [
  '    y  yyy  y      ',
  '   yywwwwwyyy      ',
  '     wwwwwww       ',
  '  gggggggggggg     ',
  ' gggggggggggggggg  ',
  ' gggggggggggggggg  ',
  '  gggggggggggggg   ',
  '   gggggggggggg    '
], { y: 0xffd21e, w: 0xfff8d0, g: 0x8792a2, e: 0x66e0ff });

const SHOPPER_TINTS = [
  0x3fa9f5, 0xff6b6b, 0x9b5de5, 0x00bbf9, 0xfee440,
  0x2ec4b6, 0xff9f1c, 0xe071a8, 0x7bd389, 0xc0c0d0
];
