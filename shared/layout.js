// Where the planet and the text go on a canvas of a given size.
import { measureText, GLYPH_H } from './font.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Saved recipes from before may still carry a starName; it isn't shown.
export function textLines(recipe) {
  return [
    { text: recipe.planetName.toUpperCase(), role: 'name' },
    { text: recipe.typeLabel.toUpperCase(), role: 'type' },
  ];
}

// A footprint ellipse (in planet diameters, see recipe.js) tested in the same
// rotated frame the shaders use, so it lines up with what is drawn.
function ellipseTest(fp, D, cx, cy, margin) {
  const cos = Math.cos(fp.rot), sin = Math.sin(fp.rot);
  const a = fp.rx * D + margin, b = fp.ry * D + margin;
  return (px, py) => {
    const dx = px - cx, dy = py - cy;
    const u = dx * cos - dy * sin, v = dx * sin + dy * cos;
    return (u / a) ** 2 + (v / b) ** 2 < 1;
  };
}

// Half-width and half-height of a footprint's rotated ellipse, per unit D.
function footprintExtent(fp) {
  const cos = Math.cos(fp.rot), sin = Math.sin(fp.rot);
  return [Math.hypot(fp.rx * cos, fp.ry * sin), Math.hypot(fp.rx * sin, fp.ry * cos)];
}

function footprintLayout(recipe, w, h, opts) {
  const [ex, ey] = footprintExtent(recipe.footprint);
  // Sized from the shorter side, so portrait screens (phones) fit too.
  let D = Math.round(recipe.size * Math.min(w, h));
  D = Math.min(D, Math.floor((w - 8) / (2 * ex)), Math.floor((h - 8) / (2 * ey)));
  D = Math.max(16, D);
  const halfW = Math.ceil(D * ex), halfH = Math.ceil(D * ey);
  let cx = recipe.placement.x * w;
  cx = 2 * halfW + 8 > w ? w / 2 : clamp(cx, halfW + 4, w - halfW - 4);
  const cy = 2 * halfH + 8 > h ? h / 2 : clamp(recipe.placement.y * h, halfH + 4, h - halfH - 4);
  const ox = Math.round(cx - D / 2);
  const oy = Math.round(cy - D / 2);
  const layout = { w, h, D, ox, oy, cx: ox + D / 2, cy: oy + D / 2, hasRing: false, halfW };
  placeBlocks(recipe, layout, opts, ellipseTest(recipe.footprint, D, layout.cx, layout.cy, 4));
  return layout;
}

export const LINE_GAP = 4;

// opts.clock: the clock's widest possible lines (see clockTemplate), or null
// for no clock. The clock never moves the planet or its name.
export function computeLayout(recipe, w, h, opts = {}) {
  if (recipe.footprint) return footprintLayout(recipe, w, h, opts);
  const hasRing = recipe.layers.some((l) => l.scale === 3);
  // Sized from the shorter side, so portrait screens (phones) fit too.
  let D = Math.round(recipe.size * Math.min(w, h));
  // A ring reaches about 1.3x the planet's diameter to each side.
  if (hasRing) D = Math.min(D, Math.floor((w - 8) / 2.7));
  D = Math.max(16, Math.min(D, h - 8));
  const halfW = hasRing ? Math.ceil(D * 1.35) : Math.ceil(D / 2);

  let cx = recipe.placement.x * w;
  cx = 2 * halfW + 8 > w ? w / 2 : clamp(cx, halfW + 4, w - halfW - 4);
  let cy = clamp(recipe.placement.y * h, D / 2 + 4, h - D / 2 - 4);
  const ox = Math.round(cx - D / 2);
  const oy = Math.round(cy - D / 2);

  const layout = { w, h, D, ox, oy, cx: ox + D / 2, cy: oy + D / 2, hasRing, halfW };
  placeBlocks(recipe, layout, opts);
  return layout;
}

// Widest lines the clock can show, so its box never changes size.
export function clockTemplate(hour12) {
  return [hour12 ? '12:00 PM' : '00:00', 'WED 00 SEP 0000'];
}

const blockSize = (lines) => [
  Math.max(...lines.map((t) => measureText(t))),
  lines.length * GLYPH_H + (lines.length - 1) * LINE_GAP,
];

// Puts the name block (and the clock, if asked for) in free corners.
// `blocked`, if given, replaces the planet-and-ring test with a point test.
function placeBlocks(recipe, L, opts = {}, blocked = null) {
  const lines = textLines(recipe);
  const [bw, bh] = blockSize(lines.map((l) => l.text));
  const m = Math.max(5, Math.round(Math.min(L.w, L.h) * 0.04));
  const left = L.cx > L.w / 2;
  // Corner order: beside the planet first (bottom, top), then the far side.
  const cornersFor = (bw, bh) => [
    [left ? m : L.w - m - bw, L.h - m - bh],
    [left ? m : L.w - m - bw, m],
    [left ? L.w - m - bw : m, L.h - m - bh],
    [left ? L.w - m - bw : m, m],
  ];
  // Keep clear of the planet and, if present, its tilted ring.
  const ring = recipe.layers.find((l) => l.scale === 3);
  const tilt = recipe.layers[0].uniforms.rotation || 0;
  const cos = Math.cos(tilt), sin = Math.sin(tilt);
  const ra = L.D * 1.35 + 4;
  const rb = ring ? (L.D * 1.5) / ring.uniforms.ring_perspective + 6 : 0;
  const inRing = (px, py) => {
    const dx = px - L.cx, dy = py - L.cy;
    // The shader rotates UVs by `tilt`, so the ring appears rotated by -tilt.
    const u = dx * cos - dy * sin, v = dx * sin + dy * cos;
    return (u / ra) ** 2 + (v / rb) ** 2 < 1;
  };
  const hits = (x, y, bw, bh) => {
    if (blocked) {
      for (let py = y; py <= y + bh; py += 2) for (let px = x; px <= x + bw; px += 2) if (blocked(px, py)) return true;
      return false;
    }
    const nx = clamp(L.cx, x, x + bw), ny = clamp(L.cy, y, y + bh);
    if ((nx - L.cx) ** 2 + (ny - L.cy) ** 2 < (L.D / 2 + 4) ** 2) return true;
    if (ring) {
      for (let py = y; py <= y + bh; py += 2) for (let px = x; px <= x + bw; px += 2) if (inRing(px, py)) return true;
    }
    return false;
  };
  const corners = cornersFor(bw, bh);
  const ti = Math.max(0, corners.findIndex(([x, y]) => !hits(x, y, bw, bh)));
  const spot = corners[ti];
  L.text = { x: Math.round(spot[0]), y: Math.round(spot[1]), w: bw, h: bh, lines };

  if (!opts.clock) return;
  const [cw, ch] = blockSize(opts.clock);
  const cc = cornersFor(cw, ch);
  const T = L.text;
  const overlapsText = ([x, y]) => x < T.x + T.w + 4 && x + cw + 4 > T.x && y < T.y + T.h + 4 && y + ch + 4 > T.y;
  const free = cc.filter((c, i) => i !== ti && !overlapsText(c));
  const spotC = free.find(([x, y]) => !hits(x, y, cw, ch)) || free[0] || cc[(ti + 1) % 4];
  // Right-aligned on the right side, so it hugs the edge as its width changes.
  L.clock = { x: Math.round(spotC[0]), y: Math.round(spotC[1]), w: cw, h: ch, align: spotC[0] + cw / 2 > L.w / 2 ? 'right' : 'left' };
}
