// Kiosk client: gets the day's recipe from the Pi server and draws it.
// In the static build (tools/build-static.js sets window.PLANET_STATIC) there is
// no server: the page works out the day's planet itself, and a click or tap
// shows a new random planet.
//   ?scale=3       canvas pixel size in screen pixels (default 3)
//   ?fps=10        frames per second (default 10)
//   ?transition=60 daily transition length in seconds (default 60)
//   ?clock         show Earth date and time (24-hour); ?clock=12 for 12-hour
//   ?tz=Europe/Rome time zone for the clock (default: this device's zone)
// Static build only:
//   ?seed=abc      show the planet for this seed instead of today's
//   ?kiosk         wall display: today's planet only, clicks do nothing
// Paths are relative so the static build also works from a subfolder (GitHub Pages).
import { computeLayout, clockTemplate } from './shared/layout.js';
import { Background, bayerAt } from './shared/background.js';
import { PlanetRenderer } from './planet-gl.js';

const params = new URLSearchParams(location.search);
const SCALE = Math.max(1, Math.round(Number(params.get('scale')) || 4));
const FPS = Math.min(30, Math.max(1, Number(params.get('fps')) || 10));
const TRANSITION = Math.max(3, Number(params.get('transition')) || 60);
const INTRO = 6;
const CLOCK = params.has('clock') ? { hour12: params.get('clock') === '12' } : null;

const stage = document.getElementById('stage');
const bgCanvas = document.getElementById('bg');
const glCanvas = document.getElementById('planet');
const errorBox = document.getElementById('error');
const ctx = bgCanvas.getContext('2d');

// Earth date and time for the clock, as [time, date], e.g. ['19:05', 'SAT 12 DEC 2026'].
function makeClock() {
  let timeZone = params.get('tz') || undefined;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
  } catch {
    errorBox.textContent = `Unknown time zone "${timeZone}", showing this device's time. Use a name like America/Denver.`;
    timeZone = undefined;
  }
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
    hour: CLOCK.hour12 ? 'numeric' : '2-digit', minute: '2-digit', hourCycle: CLOCK.hour12 ? 'h12' : 'h23',
  });
  let minute = null, lines = null;
  return () => {
    const m = Math.floor(Date.now() / 60000);
    if (m !== minute) {
      minute = m;
      const p = Object.fromEntries(fmt.formatToParts(new Date(m * 60000)).map((x) => [x.type, x.value]));
      const time = `${p.hour}:${p.minute}${CLOCK.hour12 ? ` ${p.dayPeriod}` : ''}`;
      lines = [time, `${p.weekday} ${p.day} ${p.month} ${p.year}`].map((t) => t.toUpperCase());
    }
    return lines;
  };
}
const clockLines = CLOCK ? makeClock() : null;

let renderer = null;
try {
  renderer = new PlanetRenderer(glCanvas);
} catch (e) {
  errorBox.textContent = e.message;
}

let W = 0, H = 0, image = null, out = null, tmp = null;
let current = null;   // { recipe, layout, bg }
let previous = null;  // scene fading out during a transition
let transStart = 0;
let transDur = TRANSITION; // seconds; clicks use a short transition
let lastRecipe = null;
let codeVersion = null;

const clock = () => performance.now() / 1000;

function makeScene(recipe) {
  const layout = computeLayout(recipe, W, H, { clock: CLOCK && clockTemplate(CLOCK.hour12) });
  return { recipe, layout, bg: new Background(recipe, layout) };
}

function resize() {
  const dpr = window.devicePixelRatio || 1;
  const physW = Math.floor(window.innerWidth * dpr), physH = Math.floor(window.innerHeight * dpr);
  const w = Math.floor(physW / SCALE), h = Math.floor(physH / SCALE);
  if (w === W && h === H) return;
  W = w; H = h;
  for (const c of [bgCanvas, glCanvas]) { c.width = W; c.height = H; }
  stage.style.width = `${(W * SCALE) / dpr}px`;
  stage.style.height = `${(H * SCALE) / dpr}px`;
  image = ctx.createImageData(W, H);
  out = new Uint32Array(image.data.buffer);
  tmp = new Uint32Array(W * H);
  if (current) current = makeScene(current.recipe);
  if (previous) previous = makeScene(previous.recipe);
}

function setRecipe(recipe, duration = TRANSITION) {
  if (current && current.recipe.id === recipe.id) return;
  transDur = duration;
  if (renderer) {
    try { renderer.prepare(recipe); } catch (e) { errorBox.textContent = e.message; }
  }
  document.body.style.background = recipe.background.color;
  const scene = makeScene(recipe);
  previous = current;
  current = scene;
  transStart = clock();
}

function drawPlanet(scene, now, visible) {
  if (renderer) renderer.render(scene.recipe, scene.layout, now, visible);
}

function frame() {
  if (!current) return;
  const now = Date.now() / 1000;
  const t = clock() - transStart;

  if (previous && t < transDur) {
    // Old planet dissolves out, background swaps, new planet dissolves in.
    const p1 = transDur * 0.4, p2 = transDur * 0.2, p3 = transDur * 0.4;
    if (t < p1) {
      const v = 1 - t / p1;
      previous.bg.drawBase(out, now);
      previous.bg.drawText(out, v);
      if (clockLines) previous.bg.drawClock(out, clockLines(), v);
      drawPlanet(previous, now, v);
    } else if (t < p1 + p2) {
      const q = (t - p1) / p2;
      previous.bg.drawBase(out, now);
      current.bg.drawBase(tmp, now);
      for (let y = 0, i = 0; y < H; y++) {
        for (let x = 0; x < W; x++, i++) if (bayerAt(x, y) < q) out[i] = tmp[i];
      }
      drawPlanet(current, now, 0);
    } else {
      const v = Math.min(1, (t - p1 - p2) / p3);
      current.bg.drawBase(out, now);
      current.bg.drawText(out, v);
      if (clockLines) current.bg.drawClock(out, clockLines(), v);
      drawPlanet(current, now, v);
    }
  } else {
    previous = null;
    // First planet fades in over INTRO; after a short transition it is already in.
    const v = Math.min(1, t / Math.min(INTRO, transDur));
    current.bg.drawBase(out, now);
    current.bg.drawText(out, v);
    if (clockLines) current.bg.drawClock(out, clockLines(), v);
    drawPlanet(current, now, v);
  }
  ctx.putImageData(image, 0, 0);
}

function applyState(state) {
  if (codeVersion && state.codeVersion && state.codeVersion !== codeVersion) {
    location.reload();
    return;
  }
  codeVersion = state.codeVersion;
  stage.classList.toggle('dim', state.night?.active && state.night.mode === 'dim');
  stage.classList.toggle('off', state.night?.active && state.night.mode === 'off');
  lastRecipe = state.recipe;
  setRecipe(state.recipe);
}

async function poll() {
  try {
    const res = await fetch('/api/state', { cache: 'no-store' });
    if (res.ok) applyState(await res.json());
  } catch { /* keep showing the current planet */ }
}

function connect() {
  const es = new EventSource('/api/events');
  es.addEventListener('state', (e) => applyState(JSON.parse(e.data)));
  // EventSource reconnects by itself; the poll below is a safety net.
}

// ---------- static build ----------
const CLICK_TRANSITION = 2.5;
const randomSeed = () => Math.random().toString(36).slice(2, 10);

async function startStatic(cfg) {
  const [{ makeRecipe }, { dayKeyFor }] = await Promise.all([
    import('./shared/recipe.js'), import('./shared/schedule.js'),
  ]);
  const kiosk = params.has('kiosk');
  const todayButton = document.getElementById('today');
  const hint = document.getElementById('hint');
  let seed = kiosk ? null : params.get('seed'); // null: showing today's planet
  let dayKey = null, daily = null;

  const todayRecipe = () => {
    const key = dayKeyFor(new Date(), cfg);
    if (key !== dayKey) { dayKey = key; daily = makeRecipe(`${cfg.universe}:${key}`, { dayKey: key }); }
    return daily;
  };
  const setUrlSeed = (s) => {
    const url = new URL(location.href);
    if (s) url.searchParams.set('seed', s); else url.searchParams.delete('seed');
    history.replaceState(null, '', url);
  };
  // Keep the button and hint on the opposite edge from the planet's name.
  const placeOverlays = () => {
    const top = current && current.layout.text.y > H / 2;
    for (const el of [todayButton, hint]) if (el) el.classList.toggle('top', top);
  };
  window.addEventListener('resize', placeOverlays);
  const show = (recipe, duration) => {
    lastRecipe = recipe;
    setRecipe(recipe, duration);
    placeOverlays();
    if (todayButton) todayButton.hidden = !seed;
  };
  const busy = () => previous && clock() - transStart < transDur;

  const newPlanet = () => {
    if (busy()) return;
    seed = randomSeed();
    setUrlSeed(seed);
    show(makeRecipe(seed), CLICK_TRANSITION);
    if (hint) hint.classList.add('gone');
  };
  const backToToday = () => {
    if (!seed || busy()) return;
    seed = null;
    setUrlSeed(null);
    show(todayRecipe(), CLICK_TRANSITION);
  };

  show(seed ? makeRecipe(seed) : todayRecipe());
  // The daily changeover, when showing today's planet.
  setInterval(() => { if (!seed) show(todayRecipe()); }, 15 * 1000);

  if (kiosk) return;
  document.body.classList.add('interactive');
  // pointerup, not click: iOS Safari sends no click for a tap on a canvas or the
  // page background, since they are not "clickable" elements.
  window.addEventListener('pointerup', (e) => {
    if (!e.isPrimary || e.button !== 0 || e.target === todayButton) return;
    newPlanet();
  });
  // The button gets its own click, which also covers Enter and Space on it.
  if (todayButton) todayButton.addEventListener('click', backToToday);
  window.addEventListener('keydown', (e) => {
    if (e.target === todayButton) return; // the button handles its own keys
    if (e.key === 'Escape') backToToday();
    else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); newPlanet(); }
  });
  if (hint) {
    hint.hidden = false;
    setTimeout(() => hint.classList.add('gone'), 6000);
  }
}

window.addEventListener('resize', resize);
resize();
if (window.PLANET_STATIC) {
  startStatic(window.PLANET_STATIC).catch((e) => { errorBox.textContent = e.message; });
} else {
  poll().then(connect);
  setInterval(poll, 5 * 60 * 1000);
}
setInterval(frame, 1000 / FPS);

// For testing in a browser console or headless runs.
window.planetDebug = {
  show(recipe) { previous = null; current = null; setRecipe(recipe); transStart = -1e9; frame(); },
  frameAt(nowSec) { const real = Date.now; Date.now = () => nowSec * 1000; frame(); Date.now = real; },
  get recipe() { return lastRecipe; },
};
