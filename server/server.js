// Planet of the Day server. Plain Node, no dependencies.
//   node server/server.js
// Serves the kiosk page, decides each day's planet, keeps history, and pushes
// changes to connected displays with Server-Sent Events.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { makeRecipe, RECIPE_VERSION, TYPES } from '../shared/recipe.js';
import { dayKeyFor as scheduleDayKey, isNight as scheduleIsNight } from '../shared/schedule.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = process.env.PLANET_DATA || path.join(ROOT, 'data');
fs.mkdirSync(DATA, { recursive: true });

// ---------- config ----------
const DEFAULTS = {
  port: 8080,
  host: '0.0.0.0',
  timeZone: 'America/Denver',
  changeoverHour: 6,           // local hour when a new planet appears
  night: { enabled: true, start: '22:30', end: '06:30', mode: 'dim' }, // mode: dim | off
};
function loadConfig() {
  const file = path.join(ROOT, 'config.json');
  let user = {};
  if (fs.existsSync(file)) user = JSON.parse(fs.readFileSync(file, 'utf8'));
  return { ...DEFAULTS, ...user, night: { ...DEFAULTS.night, ...(user.night || {}) } };
}
const config = loadConfig();

// ---------- persistence ----------
const STATE_FILE = path.join(DATA, 'state.json');
const HISTORY_FILE = path.join(DATA, 'history.json');
const readJson = (f, fallback) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : fallback);
function writeJson(f, value) {
  const tmp = `${f}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 1));
  fs.renameSync(tmp, f);
}

const state = readJson(STATE_FILE, {});
if (!state.universe) state.universe = crypto.randomBytes(16).toString('hex');
state.overrides ||= {};
writeJson(STATE_FILE, state);
const history = readJson(HISTORY_FILE, {}); // dayKey -> recipe

// ---------- time ----------
export function dayKeyFor(date = new Date()) {
  return scheduleDayKey(date, config);
}

function isNight(date = new Date()) {
  return scheduleIsNight(date, config);
}

// ---------- recipes ----------
function recipeForDay(dayKey) {
  if (state.overrides[dayKey]) return state.overrides[dayKey];
  const saved = history[dayKey];
  if (saved && saved.version === RECIPE_VERSION) return saved;
  const recipe = makeRecipe(`${state.universe}:${dayKey}`, { dayKey });
  history[dayKey] = recipe;
  writeJson(HISTORY_FILE, history);
  return recipe;
}

// ---------- code version (displays reload when the page code changes) ----------
function hashDir(dir, h) {
  for (const name of fs.readdirSync(dir).sort()) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) hashDir(p, h);
    else h.update(name).update(fs.readFileSync(p));
  }
}
const codeVersion = (() => {
  const h = crypto.createHash('sha1');
  hashDir(path.join(ROOT, 'public'), h);
  hashDir(path.join(ROOT, 'shared'), h);
  return h.digest('hex').slice(0, 12);
})();

function currentState() {
  const dayKey = dayKeyFor();
  return {
    dayKey,
    recipe: recipeForDay(dayKey),
    night: { active: isNight(), mode: config.night.mode },
    codeVersion,
    serverTime: new Date().toISOString(),
  };
}

// ---------- live updates ----------
const clients = new Set();
let lastSignature = '';
function signature(s) { return `${s.recipe.id}|${s.night.active}`; }
function broadcast(s = currentState()) {
  lastSignature = signature(s);
  const msg = `event: state\ndata: ${JSON.stringify(s)}\n\n`;
  for (const res of clients) res.write(msg);
}
setInterval(() => {
  const s = currentState();
  if (signature(s) !== lastSignature) broadcast(s);
}, 15_000);
setInterval(() => { for (const res of clients) res.write(': keep-alive\n\n'); }, 25_000);

// ---------- http ----------
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
};

function sendJson(res, code, value) {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
}

function serveFile(res, baseDir, rel) {
  const file = path.resolve(baseDir, `.${path.posix.normalize(`/${rel}`)}`);
  if (!file.startsWith(baseDir + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); res.end('Not found'); return;
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  fs.createReadStream(file).pipe(res);
}

function readBody(req) {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 1e5) req.destroy(); });
    req.on('end', () => { try { resolve(body ? JSON.parse(body) : {}); } catch { resolve({}); } });
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;
  try {
    if (p === '/api/state') return sendJson(res, 200, currentState());

    if (p === '/api/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      res.write('retry: 5000\n\n');
      res.write(`event: state\ndata: ${JSON.stringify(currentState())}\n\n`);
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }

    if (p === '/api/history') {
      const days = Object.keys(history).sort().reverse().map((k) => ({
        dayKey: k, planetName: history[k].planetName, typeLabel: history[k].typeLabel,
      }));
      return sendJson(res, 200, { today: dayKeyFor(), override: state.overrides[dayKeyFor()] ? true : false, days });
    }

    if (p === '/api/types') return sendJson(res, 200, Object.entries(TYPES).map(([k, t]) => ({ type: k, label: t.label })));

    if (req.method === 'POST' && p === '/api/skip') {
      const body = await readBody(req);
      const today = dayKeyFor();
      if (body.type && !TYPES[body.type]) return sendJson(res, 400, { error: `Unknown type "${body.type}". Types: ${Object.keys(TYPES).join(', ')}` });
      const seed = body.seed ? String(body.seed).slice(0, 100) : crypto.randomBytes(8).toString('hex');
      state.overrides[today] = makeRecipe(seed, { dayKey: today, forceType: body.type || null });
      writeJson(STATE_FILE, state);
      broadcast();
      return sendJson(res, 200, { ok: true, recipe: state.overrides[today] });
    }

    if (req.method === 'POST' && p === '/api/restore') {
      const body = await readBody(req);
      const recipe = history[body.dayKey];
      if (!recipe) return sendJson(res, 404, { error: 'No planet saved for that day.' });
      state.overrides[dayKeyFor()] = recipe;
      writeJson(STATE_FILE, state);
      broadcast();
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === 'POST' && p === '/api/reset') {
      delete state.overrides[dayKeyFor()];
      writeJson(STATE_FILE, state);
      broadcast();
      return sendJson(res, 200, { ok: true });
    }

    if (p.startsWith('/shared/')) return serveFile(res, path.join(ROOT, 'shared'), p.slice('/shared/'.length));
    if (p === '/' ) return serveFile(res, path.join(ROOT, 'public'), 'index.html');
    if (p === '/admin') return serveFile(res, path.join(ROOT, 'public'), 'admin.html');
    return serveFile(res, path.join(ROOT, 'public'), p.slice(1));
  } catch (err) {
    console.error(err);
    sendJson(res, 500, { error: 'Server error' });
  }
});

server.listen(config.port, config.host, () => {
  const s = currentState();
  lastSignature = signature(s);
  console.log(`Planet of the Day on http://${config.host}:${config.port}  (today: ${s.dayKey}, ${s.recipe.planetName}, ${s.recipe.typeLabel})`);
});
