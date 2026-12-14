// The 2D layer under the planet: the generated sky (colour, nebula, band,
// stars, clusters, distant galaxies) with slow twinkle, and the name text. Pure typed-array code, so it runs the
// same in the browser and in Node (for tests).

import { makeRng } from './rng.js';
import { createNoise3D, fbm } from './noise.js';
import { packColor } from './color.js';
import { STAR_RAMPS, TEXT_COLORS } from './palettes.js';
import { textPixels, measureText, GLYPH_H } from './font.js';
import { LINE_GAP } from './layout.js';

// Same ordered-dither formula as the shaders, so dissolves line up.
function bayer2(x, y) { x = Math.floor(x); y = Math.floor(y); const v = x / 2 + y * y * 0.75; return v - Math.floor(v); }
function bayer4(x, y) { return bayer2(0.5 * x, 0.5 * y) * 0.25 + bayer2(x, y); }
export const BAYER8 = (() => {
  const t = new Float32Array(64);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) t[y * 8 + x] = bayer4(0.5 * x, 0.5 * y) * 0.25 + bayer2(x, y);
  return t;
})();
export const bayerAt = (x, y) => BAYER8[(y & 7) * 8 + (x & 7)];

export class Background {
  constructor(recipe, layout) {
    this.recipe = recipe;
    this.layout = layout;
    const { w, h } = layout;
    this.w = w; this.h = h;
    const bg = recipe.background;
    const base = new Uint32Array(w * h).fill(packColor(bg.color));
    const g = makeRng(recipe.seed, 'starfield');
    this.twinklers = [];
    if (bg.stars) this.drawSky(base, bg, g, layout);
    else this.drawLegacySky(base, bg, g);
    this.base = base;

    // Text pixels, pre-baked as [index, colour].
    const t = layout.text;
    const pix = [];
    t.lines.forEach((line, li) => {
      const color = packColor(TEXT_COLORS[line.role]);
      const y0 = t.y + li * (GLYPH_H + LINE_GAP);
      for (const [px, py] of textPixels(line.text)) {
        const x = t.x + px, y = y0 + py;
        if (x >= 0 && y >= 0 && x < w && y < h) pix.push(y * w + x, color);
      }
    });
    this.textPix = new Uint32Array(pix);
  }

  // Generated sky (see makeBackground in recipe.js).
  drawSky(base, bg, g, layout) {
    const { w, h } = this;
    const S = bg.stars;
    const ramps = STAR_RAMPS.map((r) => r.map(packColor));
    const tint = S.tint.map((wt, i) => [i, wt]);
    const levelW = [[0, 6], [1, 3 * S.bright], [2, S.bright]];

    // Band: a soft stripe across the sky, 0..1 at each pixel.
    let bandAt = null;
    if (bg.band) {
      const B = bg.band, m = Math.min(w, h);
      const nx = -Math.sin(B.angle), ny = Math.cos(B.angle);
      const cx = w / 2 + nx * B.offset * m, cy = h / 2 + ny * B.offset * m;
      const bw = B.width * m;
      bandAt = (x, y) => { const d = ((x - cx) * nx + (y - cy) * ny) / bw; return Math.exp(-d * d); };
    }

    // Nebula: warped, stretched fractal noise in a few dithered steps.
    if (bg.nebula) {
      const N = bg.nebula;
      const n = createNoise3D(g.next);
      const cols = N.colors.map(packColor);
      const ca = Math.cos(N.angle), sa = Math.sin(N.angle);
      const step = 0.12;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          let u = (x * ca + y * sa) * N.scale, v = (-x * sa + y * ca) * N.scale * N.stretch;
          if (N.warp) {
            u += N.warp * n(u * 0.7, v * 0.7, N.z + 31);
            v += N.warp * n(u * 0.7, v * 0.7, N.z + 57);
          }
          let f = fbm(n, u, v, N.z, 4) + (bayerAt(x, y) - 0.5) * 0.08;
          if (bandAt) f += bg.band.strength * bandAt(x, y) * (0.7 + 0.6 * n(u * 2, v * 2, N.z + 89));
          const lv = Math.floor((f - N.cover) / step);
          if (lv >= 0) base[y * w + x] = cols[Math.min(lv, cols.length - 1)];
        }
      }
    }

    // Keep extras clear of the planet and the text.
    const T = layout.text, C = layout.clock;
    const inBox = (x, y, b, pad) => b && x > b.x - pad && x < b.x + b.w + pad && y > b.y - pad && y < b.y + b.h + pad;
    const clear = (x, y, pad) => Math.hypot(x - layout.cx, y - layout.cy) > layout.D / 2 + pad && !inBox(x, y, T, pad) && !inBox(x, y, C, pad);

    const star = (x, y, level) => {
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      const ramp = ramps[g.weighted(tint)];
      const lv = level ?? g.weighted(levelW);
      base[y * w + x] = ramp[lv];
      if (g.chance(S.twinkle)) this.twinklers.push({ i: y * w + x, ramp, level: lv, period: g.range(8, 24), phase: g.next() });
    };

    const count = Math.round((w * h) / S.perStar);
    for (let i = 0; i < count; i++) star(g.int(0, w - 1), g.int(0, h - 1));

    if (bandAt) {
      const extra = Math.round(count * bg.band.stars * bg.band.width * 2);
      for (let i = 0, placed = 0; i < extra * 6 && placed < extra; i++) {
        const x = g.int(0, w - 1), y = g.int(0, h - 1);
        if (g.next() < bandAt(x, y)) { star(x, y, g.weighted([[0, 8], [1, 2 * S.bright], [2, 0.5]])); placed++; }
      }
    }

    for (const c of bg.clusters) {
      const cx = c.x * w, cy = c.y * h, r = c.r * Math.min(w, h);
      for (let i = 0; i < c.n; i++) {
        // Sum of uniforms: crowded in the middle, thinning out.
        const a = g.range(0, Math.PI * 2), d = r * Math.abs(g.next() + g.next() + g.next() - 1.5) / 1.5;
        star(Math.round(cx + Math.cos(a) * d), Math.round(cy + Math.sin(a) * d), g.weighted([[0, 4], [1, 4], [2, 2 * S.bright]]));
      }
    }

    for (const gx of bg.galaxies) {
      const cx = Math.round(gx.x * w), cy = Math.round(gx.y * h);
      if (!clear(cx, cy, gx.len + 3)) continue;
      const cols = gx.colors.map(packColor);
      const ca = Math.cos(gx.angle), sa = Math.sin(gx.angle);
      const a = gx.len, b = Math.max(0.8, gx.len * gx.flat);
      for (let y = -a - 1; y <= a + 1; y++) {
        for (let x = -a - 1; x <= a + 1; x++) {
          const u = (x * ca + y * sa) / a, v = (-x * sa + y * ca) / b;
          const d = Math.sqrt(u * u + v * v) + (bayerAt(cx + x, cy + y) - 0.5) * 0.25;
          const px = cx + x, py = cy + y;
          if (d >= 1 || px < 0 || py < 0 || px >= w || py >= h) continue;
          base[py * w + px] = cols[d < 0.25 ? 2 : d < 0.6 ? 1 : 0];
        }
      }
    }

    for (let i = 0; i < S.crosses; i++) {
      const x = g.int(2, w - 3), y = g.int(2, h - 3);
      if (!clear(x, y, 3)) continue;
      const ramp = ramps[g.weighted(tint)];
      base[y * w + x] = ramp[3];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) base[(y + dy) * w + x + dx] = ramp[1];
    }
  }

  // Sky for recipes saved before skies were generated: fixed colour, optional
  // fixed nebula. Kept so past days look exactly as they did.
  drawLegacySky(base, bg, g) {
    const { w, h } = this;
    if (bg.nebula) {
      const n = createNoise3D(g.next);
      const [c1, c2] = bg.nebula.map(packColor);
      const z = g.range(0, 100), sx = g.range(0.012, 0.02);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const v = fbm(n, x * sx, y * sx * 1.4, z, 4) + (bayerAt(x, y) - 0.5) * 0.08;
          if (v > 0.38) base[y * w + x] = c2;
          else if (v > 0.26) base[y * w + x] = c1;
        }
      }
    }
    const ramps = STAR_RAMPS.slice(0, 3).map((r) => r.map(packColor));
    const count = Math.round((w * h) / 75);
    for (let i = 0; i < count; i++) {
      const x = g.int(0, w - 1), y = g.int(0, h - 1);
      const ramp = ramps[g.weighted([[0, 6], [1, 2], [2, 2]])];
      const level = g.weighted([[0, 6], [1, 3], [2, 1]]);
      base[y * w + x] = ramp[level];
      if (g.chance(0.12)) this.twinklers.push({ i: y * w + x, ramp, level, period: g.range(8, 24), phase: g.next() });
    }
    const crosses = g.int(2, 5);
    for (let i = 0; i < crosses; i++) {
      const x = g.int(2, w - 3), y = g.int(2, h - 3);
      const ramp = ramps[g.int(0, ramps.length - 1)];
      base[y * w + x] = ramp[3];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) base[(y + dy) * w + x + dx] = ramp[1];
    }
  }

  // Background and stars for time `now` (seconds).
  drawBase(out, now) {
    out.set(this.base);
    for (const s of this.twinklers) {
      const ph = (now / s.period + s.phase) % 1;
      let lv = s.level;
      if (ph < 0.06) lv = Math.min(3, lv + 1);
      else if (ph > 0.5 && ph < 0.53) lv = Math.max(0, lv - 1);
      out[s.i] = s.ramp[lv];
    }
  }

  // The clock: lines [time, date] drawn in the layout's clock box. Pixels are
  // cached until the text changes (once a minute).
  drawClock(out, lines, visible = 1) {
    const box = this.layout.clock;
    if (!box) return;
    const key = lines.join('|');
    if (key !== this.clockKey) {
      const { w, h } = this;
      const roles = ['name', 'type'];
      const pix = [];
      lines.forEach((text, li) => {
        const color = packColor(TEXT_COLORS[roles[li] || 'type']);
        const x0 = box.align === 'right' ? box.x + box.w - measureText(text) : box.x;
        const y0 = box.y + li * (GLYPH_H + LINE_GAP);
        for (const [px, py] of textPixels(text)) {
          const x = x0 + px, y = y0 + py;
          if (x >= 0 && y >= 0 && x < w && y < h) pix.push(y * w + x, color);
        }
      });
      this.clockKey = key;
      this.clockPix = new Uint32Array(pix);
    }
    this.drawPix(out, this.clockPix, visible);
  }

  // Text, dissolving in/out with the same ordered dither as the planet.
  drawText(out, visible = 1) {
    this.drawPix(out, this.textPix, visible);
  }

  drawPix(out, p, visible) {
    const w = this.w;
    for (let k = 0; k < p.length; k += 2) {
      const i = p[k];
      if (visible >= 1 || bayerAt(i % w, (i / w) | 0) < visible) out[i] = p[k + 1];
    }
  }
}
