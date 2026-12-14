// Seed in, recipe out. A recipe is a small JSON object that fully describes one
// planet: which Deep-Fold shader layers to stack, their settings and colours,
// plus names, size, placement and timing. The server makes it; the browser
// draws it. Rendering adds no randomness, so a recipe always looks the same.

import { makeRng, hashString } from './rng.js';
import { shiftHue, rgbToHex, hslToRgb } from './color.js';
import { PALETTES } from './palettes.js';
import { makePlanetName } from './names.js';

export const RECIPE_VERSION = 2;

const r3 = (v) => Math.round(v * 1000) / 1000;

// Shared defaults for every layer (Deep-Fold's names).
function base(g, lightOrigin, extra = {}) {
  return {
    light_origin: lightOrigin,
    dither_size: 2.0,
    should_dither: 1,
    ...extra,
  };
}

function cloudLayer(g, lo, colors, over = {}) {
  return {
    shader: 'clouds', anim: 'cloud', scale: 1, colors,
    uniforms: base(g, lo, {
      cloud_cover: r3(g.range(0.4, 0.55)), time_speed: 0.1, stretch: 2.0, cloud_curve: 1.3,
      light_border_1: 0.52, light_border_2: 0.62, size: r3(g.range(6.5, 8)), OCTAVES: 2, ...over,
    }),
  };
}

function bandedGiant(g, lo, pal, ringChance) {
  const layers = [{
    shader: 'gasLayers', anim: 'surface', scale: 1, colors: pal.light, dark: pal.dark,
    uniforms: base(g, lo, { time_speed: 0.05, bands: r3(g.range(0.8, 1.2)), n_colors: 3, size: g.int(9, 11), OCTAVES: 3 }),
  }];
  if (g.chance(ringChance)) {
    layers.push({
      shader: 'ring', anim: 'ring', scale: 3, colors: pal.light, dark: pal.dark,
      uniforms: base(g, lo, {
        time_speed: 0.2, ring_width: r3(g.range(0.11, 0.14)), ring_perspective: r3(g.range(4.5, 7)),
        scale_rel_to_planet: 6.0, n_colors: 3, size: 15, OCTAVES: 4,
      }),
    });
  }
  return layers;
}

// Deep-Fold's random colour scheme (Planet.gd _generate_new_colorscheme,
// after Inigo Quilez's cosine palettes): n colours as RGB in 0..1, unclamped.
function cosinePalette(g, n, hueDiff, saturation) {
  const c = [g.range(0.5, 1.5), g.range(0.5, 1.5), g.range(0.5, 1.5)].map((v) => v * hueDiff);
  const k = g.range(1, 3);
  const d = [g.next(), g.next(), g.next()].map((v) => v * k);
  const steps = Math.max(1, n - 1);
  return Array.from({ length: n }, (_, i) => [0, 1, 2].map((ch) => 0.5 + 0.5 * saturation * Math.cos(Math.PI * 2 * (c[ch] * (i / steps) + d[ch]))));
}

// Godot's Color.darkened / lightened, then to hex (clamped like Godot's export).
const darkened = (rgb, a) => rgb.map((v) => v * (1 - a));
const lightened = (rgb, a) => rgb.map((v) => v + (1 - v) * a);
const toHex = (rgb) => rgbToHex(rgb.map((v) => v * 255));

// Star.gd randomize_colors: a random star in any colour.
function randomStarPalette(g) {
  const seedColors = cosinePalette(g, 4, g.range(0.2, 0.4), 2.0);
  const cols = seedColors.map((c, i) => lightened(darkened(c, (i / 4) * 0.9), (1 - i / 4) * 0.8));
  cols[0] = lightened(cols[0], 0.8);
  const hex = cols.map(toHex);
  return { label: 'Star', blobs: [hex[0]], surface: hex, flares: [hex[1], hex[0]] };
}

// Each type: label, weight (how often it appears), size range (share of
// screen height), name style, and a builder that returns the shader layers.
export const TYPES = {
  terran: {
    label: 'Terran world', weight: 14, size: [0.42, 0.6], nameStyle: 'neutral',
    build(g, pal) {
      const lo = [0.39, 0.39];
      return [
        {
          shader: 'landRivers', anim: 'surface', scale: 1, colors: [...pal.land, ...pal.river],
          uniforms: base(g, lo, { time_speed: 0.1, light_border_1: 0.287, light_border_2: 0.476, river_cutoff: r3(g.range(0.33, 0.42)), size: g.int(4, 6), OCTAVES: 6 }),
        },
        cloudLayer(g, lo, pal.cloud),
      ];
    },
  },
  forest: {
    label: 'Forest world', weight: 10, size: [0.42, 0.6], nameStyle: 'soft',
    build(g, pal) {
      const lo = [0.39, 0.39];
      return [
        { shader: 'under', anim: 'surface', scale: 1, colors: pal.water, uniforms: base(g, lo, { time_speed: 0.1, light_border_1: 0.4, light_border_2: 0.6, size: 5, OCTAVES: 3 }) },
        { shader: 'landmass', anim: 'surface', scale: 1, colors: pal.land, uniforms: base(g, lo, { time_speed: 0.2, light_border_1: 0.32, light_border_2: 0.534, land_cutoff: r3(g.range(0.4, 0.48)), size: g.int(4, 5), OCTAVES: 6 }) },
        cloudLayer(g, lo, pal.cloud, { cloud_cover: r3(g.range(0.42, 0.55)) }),
      ];
    },
  },
  ocean: {
    label: 'Ocean world', weight: 10, size: [0.42, 0.62], nameStyle: 'soft',
    build(g, pal) {
      const lo = [0.39, 0.39];
      return [
        { shader: 'under', anim: 'surface', scale: 1, colors: pal.water, uniforms: base(g, lo, { time_speed: 0.1, light_border_1: 0.4, light_border_2: 0.6, size: 5, OCTAVES: 3 }) },
        { shader: 'landmass', anim: 'surface', scale: 1, colors: pal.land, uniforms: base(g, lo, { time_speed: 0.2, light_border_1: 0.32, light_border_2: 0.534, land_cutoff: r3(g.range(0.6, 0.66)), size: g.int(4, 5), OCTAVES: 6 }) },
        cloudLayer(g, lo, pal.cloud, { cloud_cover: r3(g.range(0.38, 0.5)) }),
      ];
    },
  },
  desert: {
    label: 'Desert world', weight: 12, size: [0.32, 0.55], nameStyle: 'neutral',
    build(g, pal) {
      return [{
        shader: 'dryTerran', anim: 'surface', scale: 1, colors: pal.land,
        uniforms: base(g, [0.4, 0.3], { time_speed: 0.1, light_distance1: 0.362, light_distance2: 0.525, n_colors: 5, size: g.int(6, 9), OCTAVES: 3 }),
      }];
    },
  },
  ice: {
    label: 'Ice world', weight: 10, size: [0.32, 0.55], nameStyle: 'neutral',
    build(g, pal) {
      const lo = [0.3, 0.3];
      return [
        { shader: 'under', anim: 'surface', scale: 1, colors: pal.land, uniforms: base(g, lo, { time_speed: 0.25, light_border_1: 0.48, light_border_2: 0.632, size: 8, OCTAVES: 2 }) },
        { shader: 'iceLakes', anim: 'surface', scale: 1, colors: pal.lakes, uniforms: base(g, lo, { time_speed: 0.2, light_border_1: 0.024, light_border_2: 0.047, lake_cutoff: r3(g.range(0.52, 0.6)), size: 10, OCTAVES: 3 }) },
        cloudLayer(g, lo, pal.cloud, { cloud_cover: r3(g.range(0.48, 0.6)), stretch: 2.5, light_border_1: 0.566, light_border_2: 0.781, size: 4, OCTAVES: 4 }),
      ];
    },
  },
  lava: {
    label: 'Lava world', weight: 7, size: [0.32, 0.45], nameStyle: 'harsh',
    build(g, pal) {
      const lo = [0.3, 0.3];
      return [
        { shader: 'noAtmo', anim: 'surface', scale: 1, colors: pal.land, uniforms: base(g, lo, { time_speed: 0.2, light_border_1: 0.4, light_border_2: 0.6, size: 10, OCTAVES: 3 }) },
        { shader: 'craters', anim: 'surface', scale: 1, colors: pal.craters, uniforms: base(g, lo, { time_speed: 0.2, light_border: 0.4, size: g.int(3, 4) }) },
        { shader: 'lavaRivers', anim: 'surface', scale: 1, colors: pal.rivers, uniforms: base(g, lo, { time_speed: 0.2, light_border_1: 0.019, light_border_2: 0.036, river_cutoff: r3(g.range(0.55, 0.61)), size: 10, OCTAVES: 4 }) },
      ];
    },
  },
  barren: {
    label: 'Barren world', weight: 10, size: [0.26, 0.42], nameStyle: 'harsh',
    build(g, pal) {
      const lo = [0.25, 0.25];
      return [
        { shader: 'noAtmo', anim: 'surface', scale: 1, colors: pal.land, uniforms: base(g, lo, { time_speed: 0.4, light_border_1: 0.615, light_border_2: 0.729, size: 8, OCTAVES: 4 }) },
        { shader: 'craters', anim: 'surface', scale: 1, colors: pal.craters, uniforms: base(g, lo, { time_speed: 0.2, light_border: 0.465, size: g.int(4, 6) }) },
      ];
    },
  },
  gas: {
    label: 'Gas giant', weight: 12, size: [0.62, 0.78], nameStyle: 'neutral', giant: true,
    palette: (g) => (g.chance(0.5) ? { style: 'clouds', ...g.pick(PALETTES.gasClouds) } : { style: 'bands', ...g.pick(PALETTES.gasBands) }),
    build(g, pal) {
      if (pal.style === 'bands') return bandedGiant(g, [-0.1, 0.3], pal, 0.7);
      const lo = [0.25, 0.25];
      return [
        { shader: 'gasClouds', anim: 'surface', scale: 1, colors: pal.base, uniforms: base(g, lo, { cloud_cover: 0.0, time_speed: 0.7, stretch: 1.0, cloud_curve: 1.3, light_border_1: 0.692, light_border_2: 0.666, size: 9, OCTAVES: 5 }) },
        { shader: 'gasClouds', anim: 'surface', scale: 1, colors: pal.top, uniforms: base(g, lo, { cloud_cover: r3(g.range(0.28, 0.5)), time_speed: 0.47, stretch: 1.0, cloud_curve: 1.3, light_border_1: 0.439, light_border_2: 0.746, size: 9, OCTAVES: 5 }) },
      ];
    },
  },
  icegiant: {
    label: 'Ice giant', weight: 8, size: [0.55, 0.7], nameStyle: 'soft', giant: true,
    build(g, pal) {
      return bandedGiant(g, [-0.1, 0.3], pal, 0.35);
    },
  },

  // The types below aren't planets. `footprint` is the visible shape as an
  // ellipse in planet diameters, for placement and the text.
  star: {
    label: 'Star', weight: 4, size: [0.36, 0.48], nameStyle: 'neutral', nameOptions: { designation: false },
    // Mostly the named classes; about one in six gets a random colour scheme.
    palette: (g) => (g.chance(1 / 6) ? randomStarPalette(g) : g.pick(PALETTES.star)),
    footprint: () => ({ rx: 0.75, ry: 0.75, rot: 0 }),
    build(g, pal) {
      const lo = [0.5, 0.5];
      return [
        {
          shader: 'starBlobs', anim: 'surface', scale: 2, periodScale: 2, colors: pal.blobs,
          uniforms: base(g, lo, { time_speed: 0.05, circle_amount: 2.0, circle_size: 1.0, size: r3(g.range(4.5, 5.5)), OCTAVES: 4 }),
        },
        {
          shader: 'star', anim: 'star', scale: 1, periodScale: 0.5, colors: pal.surface,
          uniforms: base(g, lo, { time_speed: 0.05, n_colors: 4, size: 4.463, OCTAVES: 4, TILES: 1.0 }),
        },
        {
          shader: 'starFlares', anim: 'surface', scale: 2, periodScale: 1.25, colors: pal.flares,
          uniforms: base(g, lo, {
            time_speed: 0.05, storm_width: r3(g.range(0.27, 0.33)), storm_dither_width: 0.0, scale: 1.0,
            circle_amount: 2.0, circle_scale: 1.0, size: 1.6, OCTAVES: 4,
          }),
        },
      ];
    },
  },
  blackhole: {
    label: 'Black hole', weight: 3, size: [0.5, 0.7], nameStyle: 'harsh', nameOptions: { designation: false },
    centered: true,
    footprint: (layers) => ({ rx: 1.05, ry: 0.36, rot: layers[1].uniforms.rotation }),
    build(g, pal) {
      const lo = [0.5, 0.5];
      return [
        { shader: 'blackHole', anim: 'static', scale: 1, colors: pal.hole, uniforms: base(g, lo, { radius: 0.247, light_width: 0.028 }) },
        {
          // `rotation` here is added to the recipe's tilt: Deep-Fold sets the disk 0.7 rad off.
          shader: 'blackHoleDisk', anim: 'disk', scale: 3, periodScale: 1.5, colors: pal.disk,
          uniforms: base(g, lo, {
            rotation: g.chance(0.5) ? 0.7 : -0.7, time_speed: 0.2, disk_width: r3(g.range(0.055, 0.075)),
            ring_perspective: r3(g.range(12, 16)), n_colors: 5, size: r3(g.range(6, 7.2)), OCTAVES: 3,
          }),
        },
      ];
    },
  },
  asteroid: {
    // The rock fills well under half its square, so the square is drawn large.
    // Lower noise sizes than Deep-Fold's 5.3 give one solid rock, not crumbs.
    label: 'Asteroid', weight: 5, size: [0.62, 0.8], nameStyle: 'harsh',
    footprint: () => ({ rx: 0.42, ry: 0.42, rot: 0 }),
    build(g, pal) {
      return [{
        shader: 'asteroid', anim: 'spin', scale: 1, colors: pal.rock,
        uniforms: base(g, [0.1, 0.1], { size: r3(g.range(2.7, 3.4)), OCTAVES: 2 }),
      }];
    },
  },
  galaxy: {
    label: 'Galaxy', weight: 3, size: [0.9, 1.1], nameStyle: 'soft', nameOptions: { designation: false },
    centered: true,
    footprint: (layers) => {
      const u = layers[0].uniforms;
      return { rx: r3(0.48), ry: r3(0.48 / u.tilt + 0.08), rot: u.rotation };
    },
    build(g, pal) {
      return [{
        shader: 'galaxy', anim: 'galaxy', scale: 1, colors: pal.stars,
        uniforms: base(g, [0.5, 0.5], {
          rotation: r3((g.chance(0.5) ? 1 : -1) * g.range(0.3, 0.6)), time_speed: 1.0, n_colors: 6,
          size: r3(g.range(6.5, 7.5)), OCTAVES: 1, tilt: r3(g.range(2.4, 3.2)), n_layers: 4.0,
          layer_height: 0.4, zoom: 1.375, swirl: -9.0,
        }),
      }];
    },
  },
};

function shiftColors(list, deg) {
  return list.map((c) => shiftHue(c, deg));
}

// The sky behind the planet. Kept dark and low-contrast so the planet stays
// the subject, but every day gets its own sky colour, star density and tint,
// and maybe a nebula, a Milky-Way-like band, a star cluster or two, and a
// distant galaxy. Background.js turns this into pixels.
function makeBackground(g) {
  const hsl = (h, s, l) => rgbToHex(hslToRgb([h, s, l]));
  const hue = g.range(...g.weighted([[[205, 285], 6], [[160, 205], 1.5], [[285, 340], 2], [[340, 380], 0.5]]));
  const sat = g.range(0.25, 0.6);
  const light = g.range(0.035, 0.065);
  const color = hsl(hue, sat, light);

  // Mood sets how busy the sky is.
  const mood = g.weighted([['void', 2], ['calm', 5], ['cloudy', 4], ['rich', 2]]);
  const busy = { void: 0, calm: 1, cloudy: 2, rich: 3 }[mood];

  let nebula = null;
  let band = null;
  const wantBand = busy > 0 && g.chance(0.3);
  if (busy >= 2 || (busy === 1 && g.chance(0.4)) || wantBand) {
    // Nebula hue: near the sky colour, or an accent (never muddy yellow-green).
    const nh = g.chance(0.6) ? hue + g.range(-35, 35) : g.pick([175, 195, 265, 295, 325, 350, 15]) + g.range(-10, 10);
    const ns = g.range(0.25, 0.5);
    const steps = busy === 3 ? 3 : 2;
    const dl = busy === 3 ? g.range(0.018, 0.026) : g.range(0.014, 0.022);
    const drift = g.range(-12, 12); // brighter steps drift in hue a little
    const colors = [];
    for (let k = 1; k <= steps; k++) colors.push(hsl(nh + drift * k, ns, light + dl * k));
    nebula = {
      colors,
      scale: r3(g.range(0.008, 0.03)),
      stretch: r3(g.range(1, 2.4)),
      angle: r3(g.range(0, Math.PI)),
      // Higher cover means less nebula; a band-only sky keeps it mostly clear.
      cover: r3(wantBand && busy < 2 ? g.range(0.34, 0.42) : { 1: g.range(0.24, 0.34), 2: g.range(0.14, 0.26), 3: g.range(0.06, 0.18) }[busy]),
      warp: r3(g.range(0, busy === 3 ? 0.8 : 0.45)),
      z: r3(g.range(0, 100)),
    };
  }
  if (wantBand) {
    band = {
      angle: r3(g.range(-0.9, 0.9) + (g.chance(0.3) ? Math.PI / 2 : 0)),
      offset: r3(g.range(-0.3, 0.3)),
      width: r3(g.range(0.1, 0.28)),
      strength: r3(g.range(0.4, 0.6)),
      stars: r3(g.range(1, 2.5)), // extra star density inside the band
    };
  }

  const stars = {
    perStar: Math.round([g.range(110, 180), g.range(65, 110), g.range(50, 90), g.range(40, 70)][busy]),
    // Weights for each star ramp: cool white, warm, blue, red.
    tint: [g.range(2, 8), g.range(0, 4), g.range(0, 4), g.range(0, 2)].map(r3),
    bright: r3(g.range(0.6, 1.6)),
    twinkle: r3(g.range(0.06, 0.18)),
    crosses: g.int(busy === 0 ? 1 : 0, 2 + busy),
  };

  const clusters = [];
  const nClusters = g.weighted([[0, 6], [1, 2 + busy], [2, busy]]);
  for (let i = 0; i < nClusters; i++) {
    clusters.push({ x: r3(g.range(0.05, 0.95)), y: r3(g.range(0.05, 0.95)), r: r3(g.range(0.04, 0.09)), n: g.int(12, 30) });
  }

  const galaxies = [];
  const nGalaxies = g.weighted([[0, 5], [1, 3], [2, 1]]);
  for (let i = 0; i < nGalaxies; i++) {
    const gh = g.chance(0.5) ? g.range(25, 50) : g.range(200, 260);
    galaxies.push({
      x: r3(g.range(0.06, 0.94)), y: r3(g.range(0.08, 0.92)),
      len: g.int(3, 7), flat: r3(g.range(0.25, 0.7)), angle: r3(g.range(0, Math.PI)),
      colors: [hsl(gh, 0.25, 0.2), hsl(gh, 0.35, 0.42), hsl(gh, 0.4, 0.78)],
    });
  }

  return { color, mood, nebula, band, stars, clusters, galaxies };
}

export function makeRecipe(seed, { dayKey = null, forceType = null } = {}) {
  seed = String(seed);
  const g = (stream) => makeRng(seed, stream);

  const type = forceType || g('type').weighted(Object.entries(TYPES).map(([k, t]) => [k, t.weight]));
  const T = TYPES[type];

  // Palette, with a small hue shift for daily variety.
  const pg = g('palette');
  const rawPal = T.palette ? T.palette(pg) : pg.pick(PALETTES[type]);
  const hue = pg.range(-10, 10);
  const pal = {};
  for (const [k, v] of Object.entries(rawPal)) pal[k] = Array.isArray(v) ? shiftColors(v, hue) : v;

  // Shader layers. All layers share one shader seed, as in Deep-Fold's planets.
  const lg = g('layers');
  const layers = T.build(lg, pal);
  const shaderSeed = r3(g('shaderSeed').range(1, 10));
  const orient = g('orient');
  const tilt = r3(orient.range(-0.3, 0.3));
  for (const layer of layers) {
    layer.uniforms.seed = shaderSeed;
    layer.uniforms.rotation = r3(tilt + (layer.uniforms.rotation || 0));
  }
  const hasRing = layers.some((l) => l.shader === 'ring');
  const footprint = T.footprint ? T.footprint(layers) : null;

  const sz = g('size');
  let size = sz.range(T.size[0], T.size[1]);
  if (hasRing) size = Math.min(size, 0.55);
  const big = size > 0.58 || hasRing || T.centered;
  const side = sz.chance(0.5) ? -1 : 1;
  const placement = {
    x: big ? 0.5 + sz.range(-0.03, 0.03) : 0.5 + side * sz.range(0.1, 0.16),
    y: 0.5 + sz.range(-0.05, 0.05),
  };

  const motion = g('motion');
  const rotationPeriod = Math.round(motion.range(240, 480) * (T.giant ? 0.75 : 1));
  const cloudPeriod = Math.round(rotationPeriod * motion.range(1.5, 2.5));
  const ringPeriod = rotationPeriod * 4;

  const background = makeBackground(g('background'));

  const planetName = makePlanetName(g('names'), T.nameStyle, T.nameOptions);

  const recipe = {
    version: RECIPE_VERSION,
    id: hashString(seed).toString(16),
    seed,
    dayKey,
    type,
    typeLabel: pal.label || T.label,
    planetName,
    size: r3(size),
    placement: { x: r3(placement.x), y: r3(placement.y) },
    rotationPeriod,
    cloudPeriod,
    ringPeriod,
    background,
    layers,
  };
  // Only set for the newer types, so older recipes keep their exact shape.
  if (footprint) recipe.footprint = footprint;
  return recipe;
}
