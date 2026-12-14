// Builds the static version of the site into dist/ (no server needed).
//   node tools/build-static.js [--out dist]
//
// The page works out the day's planet in the browser from site.json, and a
// click or tap shows a new random planet. Deploy dist/ to any static host;
// .github/workflows/pages.yml does it for GitHub Pages on every push to main.
//
// site.json holds the settings the static page needs. If it's missing, this
// script creates it, copying the universe from data/state.json so the static
// site shows the same daily planets as your Pi server. Commit it.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const outArg = args.indexOf('--out');
const OUT = path.resolve(ROOT, outArg >= 0 ? args[outArg + 1] : 'dist');

// ---------- site.json ----------
const SITE_FILE = path.join(ROOT, 'site.json');
if (!fs.existsSync(SITE_FILE)) {
  const stateFile = path.join(process.env.PLANET_DATA || path.join(ROOT, 'data'), 'state.json');
  const state = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, 'utf8')) : {};
  const site = {
    universe: state.universe || crypto.randomBytes(16).toString('hex'),
    timeZone: 'America/Denver',
    changeoverHour: 6,
    night: { enabled: false, start: '22:30', end: '06:30', mode: 'dim' },
  };
  fs.writeFileSync(SITE_FILE, `${JSON.stringify(site, null, 2)}\n`);
  console.log(`Created site.json (universe ${state.universe ? 'from data/state.json' : 'is new'}). Commit it.`);
}
const site = JSON.parse(fs.readFileSync(SITE_FILE, 'utf8'));
for (const key of ['universe', 'timeZone', 'changeoverHour']) {
  if (site[key] === undefined) throw new Error(`site.json is missing "${key}"`);
}
new Intl.DateTimeFormat('en-US', { timeZone: site.timeZone }); // throws on a bad zone

// ---------- copy files ----------
if (OUT === ROOT || !OUT.startsWith(ROOT + path.sep)) throw new Error(`Refusing to write outside the project: ${OUT}`);
fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'public'), OUT, {
  recursive: true,
  filter: (src) => path.basename(src) !== 'admin.html', // the admin page needs the server
});
fs.cpSync(path.join(ROOT, 'shared'), path.join(OUT, 'shared'), { recursive: true });

// ---------- index.html: hand the page its settings ----------
const indexFile = path.join(OUT, 'index.html');
const marker = '<script type="module" src="app.js"></script>';
const html = fs.readFileSync(indexFile, 'utf8');
if (!html.includes(marker)) throw new Error(`index.html no longer contains ${marker}`);
const settings = {
  universe: String(site.universe),
  timeZone: site.timeZone,
  changeoverHour: Number(site.changeoverHour),
  night: site.night || { enabled: false },
};
const inline = `<script>window.PLANET_STATIC = ${JSON.stringify(settings).replace(/</g, '\\u003c')};</script>`;
fs.writeFileSync(indexFile, html.replace(marker, `${inline}\n  ${marker}`));
fs.writeFileSync(path.join(OUT, '.nojekyll'), '');

console.log(`Static site written to ${path.relative(ROOT, OUT) || '.'}/`);
