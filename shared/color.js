// Colour helpers. Each surface material becomes a 6-step ramp:
//   [night, dark2, dark1, base, light1, light2]
// Darker steps shift hue toward blue/violet and lighter steps toward yellow,
// the usual pixel-art hue-shifting trick. Lighting only ever moves a pixel
// along its own ramp, so no new colours appear.

export function hexToRgb(hex) {
  const v = parseInt(hex.replace('#', ''), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

export function rgbToHex([r, g, b]) {
  const c = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

export function rgbToHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return [h, s, l];
}

export function hslToRgb([h, s, l]) {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}

const clamp01 = (v) => Math.max(0, Math.min(1, v));

function moveHue(h, target, deg) {
  let d = ((target - h + 540) % 360) - 180;
  if (Math.abs(d) < deg) return target;
  return h + Math.sign(d) * deg;
}

export function shiftHue(hex, deg) {
  const [h, s, l] = rgbToHsl(hexToRgb(hex));
  return rgbToHex(hslToRgb([h + deg, s, l]));
}

export function mix(hexA, hexB, t) {
  const a = hexToRgb(hexA), b = hexToRgb(hexB);
  return rgbToHex(a.map((v, i) => v + (b[i] - v) * t));
}

export function makeRamp(baseHex, bgHex, step = 0.085) {
  const [h, s, l] = rgbToHsl(hexToRgb(baseHex));
  const at = (k) => {
    const hh = k < 0 ? moveHue(h, 250, -k * 7) : moveHue(h, 55, k * 5);
    const ss = clamp01(s + (k < 0 ? -k * 0.04 : -k * 0.04));
    const ll = clamp01(l + k * step);
    return rgbToHex(hslToRgb([hh, ss, ll]));
  };
  const d2 = at(-2);
  return [mix(d2, bgHex, 0.55), d2, at(-1), baseHex, at(1), at(2)];
}

// Packs a colour for a Uint32Array view over RGBA bytes (little-endian).
export function packColor(hex) {
  const [r, g, b] = hexToRgb(hex);
  return ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
}
