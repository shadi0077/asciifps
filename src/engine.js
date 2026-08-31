'use strict';
/* =============================================================
   ASCII RENDERER + HEIGHT-FIELD RAYCASTER

   Everything is drawn into three parallel cell buffers
   (glyph / foreground / background) and then blitted to a canvas
   as run-length batched fillRect + fillText calls.
   ============================================================= */

const RES_MODES = {
  low:   { cols: 100, name: 'LOW',   detail: 1 },
  high:  { cols: 200, name: 'HIGH',  detail: 1 },
  ultra: { cols: 300, name: 'ULTRA', detail: 1 }
};

function shade(c, k) {
  if (k < 0) k = 0; else if (k > 1.35) k = 1.35;
  let r = ((c >> 16) & 255) * k, g = ((c >> 8) & 255) * k, b = (c & 255) * k;
  if (r > 255) r = 255; if (g > 255) g = 255; if (b > 255) b = 255;
  return (((r | 0) & 0xf8) << 16) | (((g | 0) & 0xf8) << 8) | ((b | 0) & 0xf8);
}
function mixCol(a, b, t) {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  const r = (ar + (br - ar) * t) | 0, g = (ag + (bg - ag) * t) | 0, bl = (ab + (bb - ab) * t) | 0;
  return ((r & 0xf8) << 16) | ((g & 0xf8) << 8) | (bl & 0xf8);
}
const _cssCache = new Map();
function css(c) {
  let s = _cssCache.get(c);
  if (s === undefined) {
    s = '#' + (c >>> 0).toString(16).padStart(6, '0');
    _cssCache.set(c, s);
  }
  return s;
}

class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.mode = 'low';
    this.cols = 0; this.rows = 0;
    this.resize();
  }
  setMode(m) { this.mode = m; this.resize(); }
  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.cv.clientWidth || window.innerWidth;
    const h = this.cv.clientHeight || window.innerHeight;
    this.cv.width = Math.max(1, Math.round(w * dpr));
    this.cv.height = Math.max(1, Math.round(h * dpr));
    const target = RES_MODES[this.mode].cols;
    let cw = Math.max(3, w / target);
    let chh = cw * 2;
    this.cols = Math.max(20, Math.floor(w / cw));
    this.rows = Math.max(12, Math.floor(h / chh));
    this.cw = w / this.cols;
    this.chh = h / this.rows;
    this.aspect = this.cw / this.chh;
    const n = this.cols * this.rows;
    this.ch = new Int32Array(n);
    this.fg = new Int32Array(n);
    this.bg = new Int32Array(n);
    this.zbuf = new Float32Array(this.cols);
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // pick a font size whose monospace advance matches our cell width
    let px = this.chh * 0.86;
    ctx.font = px + 'px ' + Renderer.FONT;
    const adv = ctx.measureText('MMMMMMMMMM').width / 10;
    if (adv > 0.01) px = px * (this.cw / adv);
    this.fontPx = px;
    ctx.font = px + 'px ' + Renderer.FONT;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
  }
  clear(c) {
    this.ch.fill(32); this.fg.fill(0); this.bg.fill(c === undefined ? 0 : c);
  }
  put(x, y, code, f, b) {
    if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return;
    const o = y * this.cols + x;
    this.ch[o] = code; this.fg[o] = f;
    if (b !== undefined) this.bg[o] = b;
  }
  text(x, y, s, f, b) {
    for (let i = 0; i < s.length; i++) this.put(x + i, y, s.charCodeAt(i), f, b);
  }
  box(x, y, w, h, f, b, code) {
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) this.put(x + i, y + j, code === undefined ? 32 : code, f, b);
  }
  present() {
    const ctx = this.ctx, cols = this.cols, rows = this.rows, cw = this.cw, chh = this.chh;
    const ch = this.ch, fg = this.fg, bg = this.bg;
    ctx.font = this.fontPx + 'px ' + Renderer.FONT;
    ctx.textBaseline = 'middle';
    // background runs
    for (let y = 0; y < rows; y++) {
      const base = y * cols;
      let x = 0;
      while (x < cols) {
        const c = bg[base + x];
        let e = x + 1;
        while (e < cols && bg[base + e] === c) e++;
        if (c !== 0) {
          ctx.fillStyle = css(c);
          ctx.fillRect(x * cw, y * chh, (e - x) * cw + 0.5, chh + 0.5);
        } else {
          ctx.fillStyle = '#000';
          ctx.fillRect(x * cw, y * chh, (e - x) * cw + 0.5, chh + 0.5);
        }
        x = e;
      }
    }
    // glyph runs
    const yOff = chh * 0.5;
    for (let y = 0; y < rows; y++) {
      const base = y * cols;
      let x = 0;
      while (x < cols) {
        const c = fg[base + x];
        let e = x + 1;
        while (e < cols && fg[base + e] === c) e++;
        if (c !== 0) {
          let s = '', lead = -1;
          for (let i = x; i < e; i++) {
            const g = ch[base + i];
            if (g !== 32 && lead < 0) lead = i;
            if (lead >= 0) s += String.fromCharCode(g);
          }
          if (lead >= 0) {
            s = s.replace(/\s+$/, '');
            if (s) { ctx.fillStyle = css(c); ctx.fillText(s, lead * cw, y * chh + yOff); }
          }
        }
        x = e;
      }
    }
  }
}
Renderer.FONT = '"DejaVu Sans Mono","Liberation Mono","Menlo","Consolas",monospace';

/* ---------- world rendering ---------------------------------------- */
const MAXD = 46;
/* classic ASCII brightness ramp - glyph density carries the lighting */
const RAMP = [32, 46, 58, 45, 61, 43, 42, 35, 37, 64];   //  . : - = + * # % @
function rampFor(b) {
  let i = (b * 10) | 0;
  if (i < 0) i = 0; else if (i > 9) i = 9;
  return RAMP[i];
}
const AMBIENT = 0.34;   // malls are brightly lit - keep the far field readable
function lightFor(d) { return AMBIENT + (1 - AMBIENT) / (1 + d * 0.10 + d * d * 0.0035); }

function renderWorld(R, lv, cam, t) {
  const cols = R.cols, rows = R.rows;
  const CH = R.ch, FG = R.fg, BG = R.bg, ZB = R.zbuf;
  const LW = lv.W, LH = lv.H, fl = lv.fl, ce = lv.ce, mt = lv.mt, cm = lv.cm;
  const projX = (cols / 2) / cam.plane;
  const projY = projX * R.aspect;
  const hor = cam.horizon;
  const px = cam.x, py = cam.y, pz = cam.z;
  R.projX = projX; R.projY = projY;

  for (let col = 0; col < cols; col++) {
    const camx = 2 * col / cols - 1;
    const rdx = cam.dx + cam.plx * camx;
    const rdy = cam.dy + cam.ply * camx;
    let mapX = Math.floor(px), mapY = Math.floor(py);
    const ddx = rdx === 0 ? 1e30 : Math.abs(1 / rdx);
    const ddy = rdy === 0 ? 1e30 : Math.abs(1 / rdy);
    let stepX, stepY, sdx, sdy;
    if (rdx < 0) { stepX = -1; sdx = (px - mapX) * ddx; } else { stepX = 1; sdx = (mapX + 1 - px) * ddx; }
    if (rdy < 0) { stepY = -1; sdy = (py - mapY) * ddy; } else { stepY = 1; sdy = (mapY + 1 - py) * ddy; }

    let ci = mapY * LW + mapX;
    let curF = fl[ci], curC = ce[ci], curM = mt[ci], curCM = cm[ci];
    if (curF >= curC) { curF = pz - 1.6; curC = pz + 1.8; }
    let clipT = 0, clipB = rows, prevD = 0.03, dist = 0;
    ZB[col] = MAXD;

    for (let it = 0; it < 128; it++) {
      let side;
      if (sdx < sdy) { dist = sdx; side = 0; } else { dist = sdy; side = 1; }
      let capped = false;
      if (dist > MAXD) { dist = MAXD; capped = true; }

      /* ---- floor of the cell we are crossing ---- */
      if (curF < pz - 0.03) {
        const k = (pz - curF) * projY;
        let y0 = Math.ceil(hor + k / dist), y1 = Math.ceil(hor + k / prevD);
        if (y0 < clipT) y0 = clipT;
        if (y1 > clipB) y1 = clipB;
        if (y1 > y0) {
          const M = MAT[curM], pat = M.fp, bc = M.f, em = M.emis, lf = M.lf;
          for (let y = y0; y < y1; y++) {
            const dd = k / (y - hor);
            const wx = px + rdx * dd, wy = py + rdy * dd;
            let l = lightFor(dd); if (l < em) l = em;
            const o = y * cols + col;
            let code = patChar(pat, wx, wy, t);
            if (code === 32) code = rampFor(l * lf);
            CH[o] = code;
            FG[o] = shade(bc, l * 1.18); BG[o] = shade(bc, l * 0.36);
          }
        }
        if (y0 < clipB) clipB = y0;
      }
      /* ---- ceiling of the cell we are crossing ---- */
      if (curC > pz + 0.03 && clipB > clipT) {
        const k = (curC - pz) * projY;
        let y0 = Math.ceil(hor - k / prevD), y1 = Math.ceil(hor - k / dist);
        if (y0 < clipT) y0 = clipT;
        if (y1 > clipB) y1 = clipB;
        if (y1 > y0) {
          const M = MAT[curCM], pat = M.cp, bc = M.c, em = M.emis, lf = M.lc;
          for (let y = y0; y < y1; y++) {
            const dd = k / (hor - y);
            const wx = px + rdx * dd, wy = py + rdy * dd;
            let l = lightFor(dd) * 0.95; if (l < em) l = em;
            const o = y * cols + col;
            let code = patChar(pat, wx, wy, t);
            if (code === 111) { CH[o] = code; FG[o] = shade(0xfff3cc, 1.3); BG[o] = shade(0xffbe4a, 0.5); continue; }
            if (code === 32) code = rampFor(l * lf * 0.9);
            CH[o] = code;
            FG[o] = shade(bc, l * 1.18); BG[o] = shade(bc, l * 0.36);
          }
        }
        if (y1 > clipT) clipT = y1;
      }
      if (clipB <= clipT || capped) { ZB[col] = dist; break; }

      /* ---- step into the next cell ---- */
      if (side === 0) { sdx += ddx; mapX += stepX; } else { sdy += ddy; mapY += stepY; }
      if (mapX < 0 || mapY < 0 || mapX >= LW || mapY >= LH) { ZB[col] = dist; break; }
      const ni = mapY * LW + mapX;
      const nf = fl[ni], nc = ce[ni], nm = mt[ni];
      const sideL = side === 0 ? 0.76 : 1.0;
      const baseL = lightFor(dist);
      const u = side === 0 ? (py + rdy * dist) : (px + rdx * dist);

      if (nf >= nc) {                       /* solid wall -> column ends */
        const M = MAT[nm], bc = M.w;
        let l = baseL * sideL; if (l < M.emis) l = M.emis;
        const f1 = shade(bc, l * 1.18), b1 = shade(bc, l * 0.36), rc = rampFor(l * M.lw);
        for (let y = clipT; y < clipB; y++) {
          const hgt = pz - (y - hor) * dist / projY;
          const o = y * cols + col;
          const code = patChar(M.wp, u, hgt, t);
          CH[o] = code === 32 ? rc : code;
          FG[o] = f1; BG[o] = b1;
        }
        ZB[col] = dist;
        break;
      }
      if (nf > curF + 0.004) {              /* riser: step / kerb / balustrade */
        const M = MAT[nm], bc = M.w;
        let l = baseL * sideL * 1.08; if (l < M.emis) l = M.emis;
        let y0 = Math.ceil(hor + (pz - nf) * projY / dist);
        let y1 = Math.ceil(hor + (pz - curF) * projY / dist);
        if (y0 < clipT) y0 = clipT;
        if (y1 > clipB) y1 = clipB;
        const f1 = shade(bc, l * 1.18), b1 = shade(bc, l * 0.36), rc = rampFor(l * M.lw);
        // a capped riser gets a bright top band - handrails, counter tops, kerbs
        const cap = M.cap, capTop = nf - 0.26;
        const cf = cap ? shade(cap, l * 1.3) : 0, cb = cap ? shade(cap, l * 0.45) : 0;
        for (let y = y0; y < y1; y++) {
          const hgt = pz - (y - hor) * dist / projY;
          const o = y * cols + col;
          if (cap && hgt > capTop) { CH[o] = 61; FG[o] = cf; BG[o] = cb; continue; }
          const code = patChar(M.wp, u, hgt, t);
          CH[o] = code === 32 ? rc : code;
          FG[o] = f1; BG[o] = b1;
        }
        if (y0 < clipB) clipB = y0;
      }
      if (nc < curC - 0.004) {              /* soffit: shopfront header */
        const M = MAT[nm], bc = M.w;
        let l = baseL * sideL * 0.86; if (l < M.emis) l = M.emis;
        let y0 = Math.ceil(hor - (curC - pz) * projY / dist);
        let y1 = Math.ceil(hor - (nc - pz) * projY / dist);
        if (y0 < clipT) y0 = clipT;
        if (y1 > clipB) y1 = clipB;
        const f1 = shade(bc, l * 1.18), b1 = shade(bc, l * 0.36), rc = rampFor(l * M.lw);
        for (let y = y0; y < y1; y++) {
          const hgt = pz - (y - hor) * dist / projY;
          const o = y * cols + col;
          const code = patChar(M.wp, u, hgt, t);
          CH[o] = code === 32 ? rc : code;
          FG[o] = f1; BG[o] = b1;
        }
        if (y1 > clipT) clipT = y1;
      }
      curF = nf; curC = nc; curM = nm; curCM = cm[ni]; prevD = dist;
      if (clipB <= clipT) { ZB[col] = dist; break; }
    }
  }
}

/* ---------- billboards ---------------------------------------------- */
function project(R, cam, wx, wy) {
  const dx = wx - cam.x, dy = wy - cam.y;
  const inv = 1 / (cam.plx * cam.dy - cam.dx * cam.ply);
  const tx = inv * (cam.dy * dx - cam.dx * dy);
  const ty = inv * (-cam.ply * dx + cam.plx * dy);
  return { tx, ty };
}

/* sample(u,v) -> packed [code, colour] via out array; return false to skip */
function drawBillboard(R, cam, wx, wy, wz, worldW, worldH, sw, sh, sample, depthBias, emis) {
  const p = project(R, cam, wx, wy);
  const d = p.ty;
  if (d < 0.55 || d > MAXD) return;
  const cols = R.cols, rows = R.rows;
  const sx = (cols / 2) * (1 + p.tx / d);
  const halfW = (worldW / 2) * R.projX / d;
  const yB = cam.horizon + (cam.z - wz) * R.projY / d;
  const yT = cam.horizon + (cam.z - wz - worldH) * R.projY / d;
  let x0 = Math.floor(sx - halfW), x1 = Math.ceil(sx + halfW);
  let y0 = Math.floor(yT), y1 = Math.ceil(yB);
  if (x1 <= 0 || x0 >= cols || y1 <= 0 || y0 >= rows) return;
  const spanX = (sx + halfW) - (sx - halfW), spanY = yB - yT;
  if (spanX < 0.5 || spanY < 0.5) return;
  const dz = d - (depthBias || 0);
  let l = lightFor(d); if (emis && l < emis) l = emis;
  if (x0 < 0) x0 = 0; if (x1 > cols) x1 = cols;
  if (y0 < 0) y0 = 0; if (y1 > rows) y1 = rows;
  const out = [0, 0, 0];
  for (let x = x0; x < x1; x++) {
    if (dz >= R.zbuf[x]) continue;
    const u = ((x + 0.5) - (sx - halfW)) / spanX * sw;
    if (u < 0 || u >= sw) continue;
    const ui = u | 0;
    for (let y = y0; y < y1; y++) {
      const v = ((y + 0.5) - yT) / spanY * sh;
      if (v < 0 || v >= sh) continue;
      if (!sample(ui, v | 0, out)) continue;
      const o = y * cols + x;
      R.ch[o] = out[0];
      R.fg[o] = shade(out[1], l * 1.15);
      R.bg[o] = out[2] === -1 ? shade(out[1], l * 0.3) : shade(out[2], l * 0.55);
    }
  }
}

function drawSprite(R, cam, spr, wx, wy, wz, scale, tint) {
  const worldW = spr.w * scale, worldH = spr.h * scale;
  const art = spr.art, colr = spr.col, pal = spr.pal;
  drawBillboard(R, cam, wx, wy, wz, worldW, worldH, spr.w, spr.h, (u, v, out) => {
    const c = art[v][u];
    if (c === ' ' || c === undefined) return false;
    const key = colr[v][u];
    let col = pal[key];
    if (col === undefined) col = 0xcccccc;
    if (tint !== undefined && key === 't') col = tint;
    out[0] = c.charCodeAt(0); out[1] = col; out[2] = -1;
    return true;
  }, 0.02);
}

function drawSign(R, cam, sign) {
  if (!sign._bm) {
    sign._bm = signBitmap(sign.text);
    // fit the fascia width, but never taller than the band we have to play with
    sign._pix = Math.min(sign.span / (sign._bm.w + 2), (sign.tall || 1.05) / (sign._bm.h + 2));
  }
  const bm = sign._bm, pix = sign._pix;
  const worldW = (bm.w + 2) * pix, worldH = (bm.h + 2) * pix;
  const rows = bm.rows, bw = bm.w, bh = bm.h;
  drawBillboard(R, cam, sign.x, sign.y, sign.z, worldW, worldH, bw + 2, bh + 2, (u, v, out) => {
    const bu = u - 1, bv = v - 1;
    if (bu < 0 || bv < 0 || bu >= bw || bv >= bh || rows[bv][bu] !== '#') {
      out[0] = 32; out[1] = sign.back; out[2] = sign.back;
      return true;
    }
    out[0] = 35; out[1] = sign.col; out[2] = sign.col;
    return true;
  }, 0.05, 0.92);
}
