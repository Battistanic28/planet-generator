// Layer palettes, light to dark, in the layout Deep-Fold's shaders expect.
// Variant A of each type is Deep-Fold's default (drawn from the DB32 pixel-art
// palette); the others are quieter variations.

export const PALETTES = {
  terran: [
    { land: ['#63ab3f', '#3b7d4f', '#2f5753', '#283540'], river: ['#4fa4b8', '#404973'], cloud: ['#f5ffe8', '#dfe0e8', '#686f99', '#404973'] },
    { land: ['#8a9a5b', '#5e7a4a', '#3e5a48', '#2a3440'], river: ['#6a9ab0', '#3c4a6a'], cloud: ['#f2f4ec', '#d8dce4', '#6a7094', '#3c4468'] },
    { land: ['#a8a040', '#7a7a3a', '#4a5a3e', '#2e3438'], river: ['#5a90a8', '#3a4466'], cloud: ['#f5f2e6', '#e0dcd8', '#6e6c8c', '#403e5e'] },
  ],
  forest: [
    { water: ['#5ea8a0', '#3a7a80', '#26404a'], land: ['#7fb04a', '#3f8a46', '#2a5e44', '#1e3a36'], cloud: ['#e8efe4', '#b4c2b8', '#5e7a78', '#36484e'] },
    { water: ['#6aa4b8', '#3e6c8a', '#283a54'], land: ['#9cb85a', '#5a9440', '#2f6a44', '#203c3a'], cloud: ['#dfe0e8', '#a3a7c2', '#686f99', '#404973'] },
  ],
  ocean: [
    { water: ['#92e8c0', '#4fa4b8', '#2c354d'], land: ['#c8d45d', '#63ab3f', '#2f5753', '#283540'], cloud: ['#dfe0e8', '#a3a7c2', '#686f99', '#404973'] },
    { water: ['#7ac4e8', '#3f7cb8', '#253a66'], land: ['#d8d08a', '#8ab05a', '#4a7a4e', '#2e4442'], cloud: ['#e6ecf2', '#aab4cc', '#62709c', '#3a4470'] },
  ],
  desert: [
    { land: ['#ff8933', '#e64539', '#ad2f45', '#52333f', '#3d2936'] },
    { land: ['#e8c47a', '#c8904e', '#9a6040', '#5a3a36', '#3a2a30'] },
    { land: ['#d8845a', '#b05a40', '#803c38', '#4a2c34', '#32222c'] },
  ],
  ice: [
    { land: ['#faffff', '#c7d4e1', '#928fb8'], lakes: ['#4fa4b8', '#4c6885', '#3a3f5e'], cloud: ['#e1f2ff', '#c0e3ff', '#5e70a5', '#404973'] },
    { land: ['#f4f8ff', '#c4cce8', '#8a88b0'], lakes: ['#6ab8c8', '#4a7a96', '#34405e'], cloud: ['#eef4ff', '#cfd8f0', '#6a70a0', '#3e4470'] },
  ],
  lava: [
    { land: ['#8f4d57', '#52333f', '#3d2936'], craters: ['#52333f', '#3d2936'], rivers: ['#ff8933', '#e64539', '#ad2f45'] },
    { land: ['#6a5a6a', '#443a4a', '#2e2836'], craters: ['#443a4a', '#2e2836'], rivers: ['#ffc040', '#f08030', '#c04a30'] },
  ],
  barren: [
    { land: ['#a3a7c2', '#4c6885', '#3a3f5e'], craters: ['#4c6885', '#3a3f5e'] },
    { land: ['#b08a74', '#7a5048', '#4a3238'], craters: ['#7a5048', '#4a3238'] },
    { land: ['#a8a49c', '#6a6660', '#3e3c3c'], craters: ['#6a6660', '#3e3c3c'] },
  ],
  // Gas giant, "storm cloud" style (two cloud layers).
  gasClouds: [
    { base: ['#3b2027', '#3b2027', '#000000', '#21181b'], top: ['#f0b541', '#cf752b', '#ab5130', '#7d3833'] },
    { base: ['#1e2a3a', '#1e2a3a', '#0a0e14', '#141a24'], top: ['#8ad0c8', '#4a9ab0', '#3a6a90', '#2e4466'] },
  ],
  // Gas giant, banded style (optional ring uses the same colours).
  gasBands: [
    { light: ['#eec39a', '#d9a066', '#8f563b'], dark: ['#663931', '#45283c', '#222034'] },
    { light: ['#c8b0e0', '#9a7ac0', '#5e4a8a'], dark: ['#40305e', '#2c2448', '#1a1830'] },
    { light: ['#e6d6a6', '#c8a66a', '#8a7448'], dark: ['#5a4a36', '#3e3430', '#222034'] },
  ],
  icegiant: [
    { light: ['#b8e8f0', '#7ac0d8', '#4a86a8'], dark: ['#2e5a78', '#22405e', '#161e34'] },
    { light: ['#a8c4f8', '#6a8ce0', '#4058a8'], dark: ['#2c3a78', '#20285a', '#141834'] },
  ],
  // Star: halo blobs (one colour), surface (light to dark), flares, and the
  // on-screen label. One per spectral class from hot to cool (O B A F G K M),
  // plus Deep-Fold's teal star. The yellow star is Deep-Fold's default.
  // recipe.js also makes Deep-Fold-style random colour schemes now and then.
  star: [
    { label: 'Blue star', blobs: ['#e8f0ff'], surface: ['#f0f4ff', '#9ab8ff', '#4a6ae8', '#1e2a8a'], flares: ['#9ab8ff', '#f0f4ff'] },
    { label: 'Blue-white star', blobs: ['#eef4ff'], surface: ['#f5f8ff', '#c0d4ff', '#7a9ae8', '#34489a'], flares: ['#c0d4ff', '#f5f8ff'] },
    { label: 'White star', blobs: ['#f4f6ff'], surface: ['#ffffff', '#dfe8ff', '#9ab0e0', '#4a5a90'], flares: ['#dfe8ff', '#ffffff'] },
    { label: 'Yellow-white star', blobs: ['#fffff0'], surface: ['#fffff0', '#fff4b8', '#e8c870', '#8a6a3a'], flares: ['#fff4b8', '#fffff0'] },
    { label: 'Yellow star', blobs: ['#ffffe4'], surface: ['#f5ffe8', '#ffd832', '#ff823b', '#7c191a'], flares: ['#ffd832', '#f5ffe8'] },
    { label: 'Orange star', blobs: ['#fff4e4'], surface: ['#fff0d8', '#ffb060', '#e0602a', '#6a2418'], flares: ['#ffb060', '#fff0d8'] },
    { label: 'Red dwarf', blobs: ['#ffe8dc'], surface: ['#ffd8c8', '#ff7a5a', '#c83a3a', '#4a1428'], flares: ['#ff7a5a', '#ffd8c8'] },
    { label: 'Teal star', blobs: ['#f0fff8'], surface: ['#f5ffe8', '#77d6c1', '#1c92a7', '#033e5e'], flares: ['#77d6c1', '#f5ffe8'] },
  ],
  // Black hole: the hole (centre, rim, outer rim) and the disk, light to dark.
  blackhole: [
    { hole: ['#272736', '#ffffeb', '#ed7b39'], disk: ['#ffffeb', '#fff540', '#ffb84a', '#ed7b39', '#bd4035'] },
    { hole: ['#272736', '#f0f6ff', '#5a8ad8'], disk: ['#f0f6ff', '#b8e0ff', '#7ab0f0', '#5a7ad8', '#4a48a0'] },
    { hole: ['#272736', '#fff0f0', '#d8487a'], disk: ['#fff0f0', '#ffc0b0', '#f08a8a', '#d8487a', '#8a3070'] },
  ],
  // Asteroid: light, mid, dark.
  asteroid: [
    { rock: ['#a3a7c2', '#4c6885', '#3a3f5e'] },
    { rock: ['#b8a08a', '#7a5e50', '#4a3a3a'] },
    { rock: ['#a8a49c', '#6a6660', '#3e3c3c'] },
  ],
  // Galaxy: core to rim (seven steps).
  galaxy: [
    { stars: ['#ffffeb', '#ffe98d', '#b5e066', '#65a566', '#395d64', '#32394d', '#322947'] },
    { stars: ['#ffffff', '#d8e0ff', '#a0a8f0', '#7060c8', '#48407a', '#302c52', '#241e3a'] },
    { stars: ['#fff6e0', '#ffd890', '#f0a060', '#c06050', '#7a3c4a', '#4a2a40', '#2e1e30'] },
  ],
};

// Fixed skies used by older saved recipes (new ones are generated in recipe.js).
export const BACKGROUNDS = ['#0a0d18', '#0c0b16', '#090e16'];

// Old fixed nebulae: two dithered steps each.
export const NEBULAE = [
  ['#13152a', '#1a1c38'],
  ['#0e1826', '#132233'],
  ['#181226', '#211832'],
  ['#101a1c', '#162426'],
];

// Star ramps: [dim, mid, bright, peak]
export const STAR_RAMPS = [
  ['#2c3352', '#5c6688', '#a8b2d0', '#f0f4ff'],
  ['#36302e', '#786458', '#d8c0a0', '#fff0d8'],
  ['#28344a', '#5470a0', '#a0c0f0', '#e8f2ff'],
  ['#3a2830', '#7a4a4a', '#e0a090', '#ffe4d8'],
];

export const TEXT_COLORS = { name: '#c8d0e2', type: '#5c637c' };
