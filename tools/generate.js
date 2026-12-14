#!/usr/bin/env node
// Generates a new planet and puts it on every connected display right away.
// It replaces today's planet until the next daily changeover (or until you
// choose "Back to today's planet" on the admin page, or run with --reset).
//
// Usage:
//   node tools/generate.js                     any type
//   node tools/generate.js --type gas          a specific type
//   node tools/generate.js --seed hello        a repeatable planet from a seed
//   node tools/generate.js --reset             go back to today's planet
//   node tools/generate.js --list              show the planet types
//   node tools/generate.js --server http://planets.local:8080
//
// The server address defaults to PLANET_SERVER, then http://localhost:8080.

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const flag = (name) => args.includes(`--${name}`);

if (flag('help') || flag('h')) {
  console.log(`Usage: node tools/generate.js [--type TYPE] [--seed TEXT] [--reset] [--list] [--server URL]`);
  process.exit(0);
}

const server = (opt('server') || process.env.PLANET_SERVER || 'http://localhost:8080').replace(/\/$/, '');

async function call(path, body) {
  let res;
  try {
    res = await fetch(server + path, body === undefined ? {} : {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
  } catch {
    console.error(`Couldn't reach the planet server at ${server}. Is it running? (systemctl status planet-server)`);
    process.exit(1);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(data.error || `Server answered ${res.status}.`);
    process.exit(1);
  }
  return data;
}

if (flag('list')) {
  const types = await call('/api/types');
  for (const t of types) console.log(`${t.type.padEnd(10)} ${t.label}`);
} else if (flag('reset')) {
  await call('/api/reset', {});
  const { recipe } = await call('/api/state');
  console.log(`Back to today's planet: ${recipe.planetName} (${recipe.typeLabel}).`);
} else {
  const body = {};
  if (opt('type')) body.type = opt('type');
  if (opt('seed')) body.seed = opt('seed');
  const { recipe } = await call('/api/skip', body);
  console.log(`New planet: ${recipe.planetName} (${recipe.typeLabel}).`);
  console.log('Displays will dissolve over to it within a few seconds.');
}
