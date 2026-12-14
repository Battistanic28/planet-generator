// Draws a recipe's shader layers with WebGL2 onto a transparent canvas.
import { VERTEX, FRAGMENTS } from './shaders.js';

const INT_UNIFORMS = new Set(['OCTAVES', 'n_colors', 'should_dither']);

function hexToRgba(hex) {
  const v = parseInt(hex.slice(1), 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255, 1];
}

function flatColors(list, count) {
  const out = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) out.set(hexToRgba(list[Math.min(i, list.length - 1)]), i * 4);
  return out;
}

const frac = (x) => x - Math.floor(x);
const TAU = Math.PI * 2;

// How each kind of layer moves: its loop period (seconds), how many steps a
// loop takes on a planet D pixels wide, and the shader time for a phase 0..1
// that makes the loop seamless (matching Deep-Fold's set_custom_time).
const ANIMS = {
  surface: { period: (r) => r.rotationPeriod, steps: (D) => 4 * D, time: (u, p) => (p * 2 * Math.round(u.size)) / u.time_speed },
  cloud: { period: (r) => r.cloudPeriod, steps: (D) => 2 * D, time: (u, p) => (p * Math.round(u.size)) / u.time_speed },
  ring: { period: (r) => r.ringPeriod, steps: (D) => TAU * 1.3 * D, time: (u, p) => (p * TAU) / u.time_speed },
  // Star surface: the cell noise tiles once per unit of offset.
  star: { period: (r) => r.rotationPeriod, steps: (D) => 2 * D, time: (u, p) => p / u.time_speed },
  // Black hole disk: three turns per loop so the wobble loops too.
  disk: { period: (r) => r.rotationPeriod, steps: (D) => TAU * 3 * D, time: (u, p) => (p * TAU) / u.time_speed },
  // Galaxy: one full turn of the spiral per loop.
  galaxy: { period: (r) => r.rotationPeriod, steps: (D) => Math.PI * D, time: (u, p) => (p * TAU) / u.time_speed },
  // Asteroid: tumbles in the picture plane (see the rotation override in draw).
  spin: { period: (r) => r.rotationPeriod, steps: (D) => Math.PI * D, time: () => 0 },
  static: { time: () => 0 },
};

export class PlanetRenderer {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: false, antialias: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL2 is not available in this browser.');
    this.gl = gl;
    this.canvas = canvas;
    this.programs = new Map();
    this.buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]), gl.STATIC_DRAW);
  }

  program(name) {
    if (this.programs.has(name)) return this.programs.get(name);
    const gl = this.gl;
    const compile = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`Shader ${name}: ${gl.getShaderInfoLog(s)}`);
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, FRAGMENTS[name]));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`Program ${name}: ${gl.getProgramInfoLog(p)}`);
    const entry = { p, loc: new Map(), aPos: gl.getAttribLocation(p, 'a_pos') };
    entry.u = (n) => {
      if (!entry.loc.has(n)) entry.loc.set(n, gl.getUniformLocation(p, n));
      return entry.loc.get(n);
    };
    this.programs.set(name, entry);
    return entry;
  }

  // Compile every program a recipe needs, so the first frame doesn't stall.
  prepare(recipe) {
    for (const layer of recipe.layers) this.program(layer.shader);
  }

  // Layer phase (0..1) quantised to about one screen pixel of movement per
  // step, so the surface scrolls in whole-pixel steps like hand-made pixel art
  // instead of shimmering. Each layer loops exactly once per period, as in
  // Deep-Fold's loop export. Phases use JS doubles to keep shader floats small.
  layerPhase(recipe, layer, nowSec, D) {
    const anim = ANIMS[layer.anim] || ANIMS.surface;
    if (!anim.period) return 0;
    const period = anim.period(recipe) * (layer.periodScale || 1);
    const steps = Math.max(1, Math.round(anim.steps(D)));
    return Math.floor(frac(nowSec / period) * steps) / steps;
  }

  layerTime(layer, phase) {
    return (ANIMS[layer.anim] || ANIMS.surface).time(layer.uniforms, phase);
  }

  // Draws a scene; skips the GPU work when nothing would change.
  render(recipe, layout, nowSec, visible) {
    const phases = recipe.layers.map((l) => this.layerPhase(recipe, l, nowSec, layout.D));
    const key = `${recipe.id}|${layout.w}x${layout.h}|${layout.ox},${layout.oy}|${visible}|${phases.join(',')}`;
    if (key === this.lastKey) return false;
    this.lastKey = key;
    this.clear();
    if (visible > 0) this.draw(recipe, layout, phases, visible);
    return true;
  }

  clear() {
    const gl = this.gl;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  // layout: { D, ox, oy } with ox/oy the planet's top-left in canvas pixels.
  draw(recipe, layout, phases, visible = 1) {
    const gl = this.gl;
    const W = this.canvas.width, H = this.canvas.height;
    recipe.layers.forEach((layer, li) => {
      const prog = this.program(layer.shader);
      gl.useProgram(prog.p);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
      gl.enableVertexAttribArray(prog.aPos);
      gl.vertexAttribPointer(prog.aPos, 2, gl.FLOAT, false, 0, 0);

      const size = layout.D * layer.scale;
      const x = layout.ox - (size - layout.D) / 2;
      const yTop = layout.oy - (size - layout.D) / 2;
      const yGL = H - (yTop + size);
      gl.uniform4f(prog.u('u_rect'), x, yGL, size, size);
      gl.uniform2f(prog.u('u_res'), W, H);
      gl.uniform1f(prog.u('u_visible'), visible);
      gl.uniform1f(prog.u('u_canvasH'), H);
      gl.uniform1f(prog.u('pixels'), size);
      gl.uniform1f(prog.u('time'), this.layerTime(layer, phases[li]));

      for (const [name, value] of Object.entries(layer.uniforms)) {
        const loc = prog.u(name);
        if (loc === null) continue;
        if (Array.isArray(value)) gl.uniform2f(loc, value[0], value[1]);
        else if (INT_UNIFORMS.has(name)) gl.uniform1i(loc, value);
        else gl.uniform1f(loc, value);
      }
      if (layer.anim === 'spin') gl.uniform1f(prog.u('rotation'), (layer.uniforms.rotation || 0) + phases[li] * TAU);
      const cLoc = prog.u('colors');
      if (cLoc) gl.uniform4fv(cLoc, flatColors(layer.colors, 8));
      const dLoc = prog.u('dark_colors');
      if (dLoc && layer.dark) gl.uniform4fv(dLoc, flatColors(layer.dark, 3));

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    });
  }
}
