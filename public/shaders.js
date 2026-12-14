// Planet shaders ported to WebGL2 (GLSL ES 3.00) from Deep-Fold's
// Pixel Planet Generator: https://github.com/Deep-Fold/PixelPlanets
// Copyright (c) 2020 Deep-Fold, MIT License (see LICENSE-THIRD-PARTY.md).
//
// Changes from the originals: Godot's UV/COLOR become a local UV and a
// returned colour; colour indices are clamped; and every shader shares a
// main() that adds an ordered-dither dissolve used for the daily transitions.
// Shaders that tile their noise define RAND_TILE; the rest (asteroid, galaxy)
// use plain, untiled noise as in the originals.

export const VERTEX = `#version 300 es
in vec2 a_pos;
uniform vec4 u_rect;   // x, y (from bottom), width, height in canvas pixels
uniform vec2 u_res;
void main() {
  vec2 p = (u_rect.xy + a_pos * u_rect.zw) / u_res;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const PRELUDE = `#version 300 es
precision highp float;
precision highp int;
out vec4 fragColor;
uniform vec4 u_rect;
uniform float u_visible;
uniform float u_canvasH;

uniform float pixels;
uniform float rotation;
uniform vec2 light_origin;
uniform float time_speed;
uniform float dither_size;
uniform bool should_dither;
uniform float light_border_1;
uniform float light_border_2;
uniform float size;
uniform int OCTAVES;
uniform float seed;
uniform float time;
uniform vec4 colors[8];
uniform vec4 dark_colors[3];
uniform int n_colors;

vec2 UV;

float rand(vec2 coord) {
#ifdef RAND_TILE
  coord = mod(coord, RAND_TILE * round(size));
#endif
  return fract(sin(dot(coord.xy, vec2(12.9898, 78.233))) * RAND_MUL * seed);
}

float noise(vec2 coord) {
  vec2 i = floor(coord);
  vec2 f = fract(coord);
  float a = rand(i);
  float b = rand(i + vec2(1.0, 0.0));
  float c = rand(i + vec2(0.0, 1.0));
  float d = rand(i + vec2(1.0, 1.0));
  vec2 cubic = f * f * (3.0 - 2.0 * f);
  return mix(a, b, cubic.x) + (c - a) * cubic.y * (1.0 - cubic.x) + (d - b) * cubic.x * cubic.y;
}

float fbm(vec2 coord) {
  float value = 0.0;
  float scale = 0.5;
  for (int i = 0; i < OCTAVES; i++) {
    value += noise(coord) * scale;
    coord *= 2.0;
    scale *= 0.5;
  }
  return value;
}

bool dither(vec2 uv1, vec2 uv2) {
  return mod(uv1.x + uv2.y, 2.0 / pixels) <= 1.0 / pixels;
}

vec2 rotate(vec2 coord, float angle) {
  coord -= 0.5;
  coord *= mat2(vec2(cos(angle), -sin(angle)), vec2(sin(angle), cos(angle)));
  return coord + 0.5;
}

vec2 spherify(vec2 uv) {
  vec2 centered = uv * 2.0 - 1.0;
  float z = sqrt(max(0.0, 1.0 - dot(centered.xy, centered.xy)));
  vec2 sphere = centered / (z + 1.0);
  return sphere * 0.5 + 0.5;
}

float circleNoiseSoft(vec2 uv) {
  float uv_y = floor(uv.y);
  uv.x += uv_y * 0.31;
  vec2 f = fract(uv);
  float h = rand(vec2(floor(uv.x), floor(uv_y)));
  float m = length(f - 0.25 - (h * 0.5));
  float r = h * 0.25;
  return smoothstep(0.0, r, m * 0.75);
}

vec4 pickColor(int i) { return colors[clamp(i, 0, 7)]; }
vec4 pickDark(int i) { return dark_colors[clamp(i, 0, 2)]; }
`;

const MAIN = `
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
float bayer8(vec2 a) { return bayer4(0.5 * a) * 0.25 + bayer2(a); }

void main() {
  vec2 fc = gl_FragCoord.xy;
  UV = vec2((fc.x - u_rect.x) / u_rect.z, 1.0 - (fc.y - u_rect.y) / u_rect.w);
  vec4 c = shade();
  if (c.a < 0.5) discard;
  vec2 screen = vec2(floor(fc.x), u_canvasH - 1.0 - floor(fc.y));
  if (bayer8(screen) >= u_visible) discard;
  fragColor = vec4(c.rgb, 1.0);
}
`;

// Water / ground under land masses (LandMasses/PlanetUnder.gdshader).
const UNDER = `
vec4 shade() {
  vec2 uv = floor(UV * pixels) / pixels;
  bool dith = dither(uv, UV);
  float d_light = distance(uv, light_origin);
  float d_circle = distance(uv, vec2(0.5));
  float a = step(d_circle, 0.49999);
  uv = spherify(uv);
  uv = rotate(uv, rotation);
  d_light += fbm(uv * size + vec2(time * time_speed, 0.0)) * 0.3;
  float dither_border = (1.0 / pixels) * dither_size;
  vec4 col = colors[0];
  if (d_light > light_border_1) {
    col = colors[1];
    if (d_light < light_border_1 + dither_border && (dith || !should_dither)) col = colors[0];
  }
  if (d_light > light_border_2) {
    col = colors[2];
    if (d_light < light_border_2 + dither_border && (dith || !should_dither)) col = colors[1];
  }
  return vec4(col.rgb, a);
}`;

// LandMasses/PlanetLandmass.gdshader
const LANDMASS = `
uniform float land_cutoff;
vec4 shade() {
  vec2 uv = floor(UV * pixels) / pixels;
  float d_light = distance(uv, light_origin);
  float d_circle = distance(uv, vec2(0.5));
  float a = step(d_circle, 0.49999);
  uv = rotate(uv, rotation);
  uv = spherify(uv);
  vec2 base_fbm_uv = uv * size + vec2(time * time_speed, 0.0);
  float fbm1 = fbm(base_fbm_uv);
  float fbm2 = fbm(base_fbm_uv - light_origin * fbm1);
  float fbm3 = fbm(base_fbm_uv - light_origin * 1.5 * fbm1);
  float fbm4 = fbm(base_fbm_uv - light_origin * 2.0 * fbm1);
  if (d_light < light_border_1) fbm4 *= 0.9;
  if (d_light > light_border_1) { fbm2 *= 1.05; fbm3 *= 1.05; fbm4 *= 1.05; }
  if (d_light > light_border_2) { fbm2 *= 1.3; fbm3 *= 1.4; fbm4 *= 1.8; }
  d_light = pow(d_light, 2.0) * 0.1;
  vec4 col = colors[3];
  if (fbm4 + d_light < fbm1) col = colors[2];
  if (fbm3 + d_light < fbm1) col = colors[1];
  if (fbm2 + d_light < fbm1) col = colors[0];
  return vec4(col.rgb, step(land_cutoff, fbm1) * a);
}`;

// LandMasses/Clouds.gdshader (also used for GasPlanet's two layers).
const CLOUDS = `
uniform float cloud_cover;
uniform float stretch;
uniform float cloud_curve;
float cloud_alpha(vec2 uv) {
  float c_noise = 0.0;
  for (int i = 0; i < 9; i++) {
    c_noise += circleNoiseSoft((uv * size * 0.3) + (float(i + 1) + 10.0) + vec2(time * time_speed, 0.0));
  }
  return fbm(uv * size + c_noise + vec2(time * time_speed, 0.0));
}
vec4 shade() {
  vec2 uv = floor(UV * pixels) / pixels;
  float d_light = distance(uv, light_origin);
  float a = step(length(uv - vec2(0.5)), 0.49999);
  float d_to_center = distance(uv, vec2(0.5));
  uv = rotate(uv, rotation);
  uv = spherify(uv);
  uv.y += smoothstep(0.0, cloud_curve, abs(uv.x - 0.4));
  float c = cloud_alpha(uv * vec2(1.0, stretch));
  vec4 col = colors[0];
  if (c < cloud_cover + 0.03) col = colors[1];
  if (d_light + c * 0.2 > light_border_1) col = colors[2];
  if (d_light + c * 0.2 > light_border_2) col = colors[3];
  c *= step(d_to_center, 0.5);
  return vec4(col.rgb, step(cloud_cover, c) * a);
}`;

// Rivers/LandRivers.gdshader
const LAND_RIVERS = `
uniform float river_cutoff;
vec4 shade() {
  vec2 uv = floor(UV * pixels) / pixels;
  bool dith = dither(uv, UV);
  float a = step(length(uv - vec2(0.5)), 0.49999);
  uv = spherify(uv);
  float d_light = distance(uv, light_origin);
  uv = rotate(uv, rotation);
  vec2 base_fbm_uv = uv * size + vec2(time * time_speed, 0.0);
  float fbm1 = fbm(base_fbm_uv);
  float fbm2 = fbm(base_fbm_uv - light_origin * fbm1);
  float fbm3 = fbm(base_fbm_uv - light_origin * 1.5 * fbm1);
  float fbm4 = fbm(base_fbm_uv - light_origin * 2.0 * fbm1);
  float river_fbm = fbm(base_fbm_uv + fbm1 * 6.0);
  river_fbm = step(river_cutoff, river_fbm);
  float dither_border = (1.0 / pixels) * dither_size;
  if (d_light < light_border_1) fbm4 *= 0.9;
  if (d_light > light_border_1) { fbm2 *= 1.05; fbm3 *= 1.05; fbm4 *= 1.05; }
  if (d_light > light_border_2) {
    fbm2 *= 1.3; fbm3 *= 1.4; fbm4 *= 1.8;
    if (d_light < light_border_2 + dither_border && (dith || !should_dither)) fbm4 *= 0.5;
  }
  d_light = pow(d_light, 2.0) * 0.4;
  vec4 col = colors[3];
  if (fbm4 + d_light < fbm1 * 1.5) col = colors[2];
  if (fbm3 + d_light < fbm1 * 1.0) col = colors[1];
  if (fbm2 + d_light < fbm1) col = colors[0];
  if (river_fbm < fbm1 * 0.5) {
    col = colors[5];
    if (fbm4 + d_light < fbm1 * 1.5) col = colors[4];
  }
  return vec4(col.rgb, a);
}`;

// DryTerran (embedded shader in DryTerran.tscn)
const DRY_TERRAN = `
uniform float light_distance1;
uniform float light_distance2;
vec4 shade() {
  vec2 uv = floor(UV * pixels) / pixels;
  bool dith = dither(uv, UV);
  float d_circle = distance(uv, vec2(0.5));
  float a = step(d_circle, 0.49999);
  uv = spherify(uv);
  float d_light = distance(uv, light_origin);
  uv = rotate(uv, rotation);
  float f = fbm(uv * size + vec2(time * time_speed, 0.0));
  d_light = smoothstep(-0.3, 1.2, d_light);
  if (d_light < light_distance1) d_light *= 0.9;
  if (d_light < light_distance2) d_light *= 0.9;
  float c = d_light * pow(f, 0.8) * 3.5;
  if (dith || !should_dither) { c += 0.02; c *= 1.05; }
  float posterize = min(floor(c * 4.0) / 4.0, 1.0);
  vec4 col = pickColor(int(posterize * float(n_colors - 1)));
  return vec4(col.rgb, a);
}`;

// Ice world lakes (embedded shader in IceWorld.tscn)
const ICE_LAKES = `
uniform float lake_cutoff;
vec4 shade() {
  vec2 uv = floor(UV * pixels) / pixels;
  float d_light = distance(uv, light_origin);
  uv = rotate(uv, rotation);
  float d_circle = distance(uv, vec2(0.5));
  uv = spherify(uv);
  float lake = fbm(uv * size + vec2(time * time_speed, 0.0));
  d_light = pow(d_light, 2.0) * 0.4;
  d_light -= d_light * lake;
  vec4 col = colors[0];
  if (d_light > light_border_1) col = colors[1];
  if (d_light > light_border_2) col = colors[2];
  float a = step(lake_cutoff, lake) * step(d_circle, 0.5);
  return vec4(col.rgb, a);
}`;

// NoAtmosphere/NoAtmosphere.gdshader
const NO_ATMO = `
vec4 shade() {
  vec2 uv = floor(UV * pixels) / pixels;
  float d_circle = distance(uv, vec2(0.5));
  float d_light = distance(uv, light_origin);
  float a = step(d_circle, 0.49999);
  bool dith = dither(uv, UV);
  uv = rotate(uv, rotation);
  float fbm1 = fbm(uv);
  d_light += fbm(uv * size + fbm1 + vec2(time * time_speed, 0.0)) * 0.3;
  float dither_border = (1.0 / pixels) * dither_size;
  vec4 col = colors[0];
  if (d_light > light_border_1) {
    col = colors[1];
    if (d_light < light_border_1 + dither_border && (dith || !should_dither)) col = colors[0];
  }
  if (d_light > light_border_2) {
    col = colors[2];
    if (d_light < light_border_2 + dither_border && (dith || !should_dither)) col = colors[1];
  }
  return vec4(col.rgb, a);
}`;

// NoAtmosphere/Craters.gdshader
const CRATERS = `
uniform float light_border;
float circleNoise(vec2 uv) {
  float uv_y = floor(uv.y);
  uv.x += uv_y * 0.31;
  vec2 f = fract(uv);
  float h = rand(vec2(floor(uv.x), floor(uv_y)));
  float m = length(f - 0.25 - (h * 0.5));
  float r = h * 0.25;
  return smoothstep(r - 0.10 * r, r, m);
}
float crater(vec2 uv) {
  float c = 1.0;
  for (int i = 0; i < 2; i++) {
    c *= circleNoise((uv * size) + (float(i + 1) + 10.0) + vec2(time * time_speed, 0.0));
  }
  return 1.0 - c;
}
vec4 shade() {
  vec2 uv = floor(UV * pixels) / pixels;
  float d_circle = distance(uv, vec2(0.5));
  float d_light = distance(uv, light_origin);
  float a = step(d_circle, 0.49999);
  uv = rotate(uv, rotation);
  uv = spherify(uv);
  float c1 = crater(uv);
  float c2 = crater(uv + (light_origin - 0.5) * 0.03);
  vec4 col = colors[0];
  a *= step(0.5, c1);
  if (c2 < c1 - (0.5 - d_light) * 2.0) col = colors[1];
  if (d_light > light_border) col = colors[1];
  a *= step(d_circle, 0.5);
  return vec4(col.rgb, a);
}`;

// LavaWorld/Rivers.gdshader
const LAVA_RIVERS = `
uniform float river_cutoff;
vec4 shade() {
  vec2 uv = floor(UV * pixels) / pixels;
  float d_light = distance(uv, light_origin);
  float d_circle = distance(uv, vec2(0.5));
  float a = step(d_circle, 0.49999);
  uv = rotate(uv, rotation);
  uv = spherify(uv);
  float fbm1 = fbm(uv * size + vec2(time * time_speed, 0.0));
  float river_fbm = fbm(uv + fbm1 * 2.5);
  d_light = pow(d_light, 2.0) * 0.4;
  d_light -= d_light * river_fbm;
  river_fbm = step(river_cutoff, river_fbm);
  vec4 col = colors[0];
  if (d_light > light_border_1) col = colors[1];
  if (d_light > light_border_2) col = colors[2];
  a *= step(river_cutoff, river_fbm);
  return vec4(col.rgb, a);
}`;

// GasPlanetLayers/GasLayers.gdshader
const GAS_LAYERS = `
uniform float bands;
float turbulence(vec2 uv) {
  float c_noise = 0.0;
  for (int i = 0; i < 10; i++) {
    c_noise += circleNoiseSoft((uv * size * 0.3) + (float(i + 1) + 10.0) + vec2(time * time_speed, 0.0));
  }
  return c_noise;
}
vec4 shade() {
  vec2 uv = floor(UV * pixels) / pixels;
  float light_d = distance(uv, light_origin);
  bool dith = dither(uv, UV);
  float a = step(length(uv - vec2(0.5)), 0.49999);
  uv = rotate(uv, rotation);
  uv = spherify(uv);
  float band = fbm(vec2(0.0, uv.y * size * bands));
  float turb = turbulence(uv);
  float fbm1 = fbm(uv * size);
  float fbm2 = fbm(uv * vec2(1.0, 2.0) * size + fbm1 + vec2(-time * time_speed, 0.0) + turb);
  fbm2 *= pow(band, 2.0) * 7.0;
  float light = fbm2 + light_d * 1.8;
  fbm2 += pow(light_d, 1.0) - 0.3;
  fbm2 = smoothstep(-0.2, 4.0 - fbm2, light);
  if (dith && should_dither) fbm2 *= 1.1;
  float posterized = floor(fbm2 * 4.0) / 2.0;
  vec4 col;
  if (fbm2 < 0.625) col = pickColor(int(posterized * float(n_colors - 1)));
  else col = pickDark(int((posterized - 1.0) * float(n_colors - 1)));
  return vec4(col.rgb, a);
}`;

// GasPlanetLayers/Ring.gdshader
const RING = `
uniform float ring_width;
uniform float ring_perspective;
uniform float scale_rel_to_planet;
vec4 shade() {
  vec2 uv = floor(UV * pixels) / pixels;
  float light_d = distance(uv, light_origin);
  uv = rotate(uv, rotation);
  vec2 uv_center = uv - vec2(0.0, 0.5);
  uv_center *= vec2(1.0, ring_perspective);
  float center_d = distance(uv_center, vec2(0.5, 0.0));
  float ring = smoothstep(0.5 - ring_width * 2.0, 0.5 - ring_width, center_d);
  ring *= smoothstep(center_d - ring_width, center_d, 0.4);
  if (uv.y < 0.5) ring *= step(1.0 / scale_rel_to_planet, distance(uv, vec2(0.5)));
  uv_center = rotate(uv_center + vec2(0.0, 0.5), time * time_speed);
  ring *= fbm(uv_center * size);
  float posterized = min(floor((ring + pow(light_d, 2.0) * 2.0) * 4.0) / 4.0, 2.0);
  vec4 col;
  if (posterized <= 1.0) col = pickColor(int(posterized * float(n_colors - 1)));
  else col = pickDark(int((posterized - 1.0) * float(n_colors - 1)));
  return vec4(col.rgb, step(0.28, ring));
}`;

// Star/Star.gdshader: the star's surface of moving cells.
const STAR = `
uniform float TILES;
vec2 Hash2(vec2 p) {
  float r = 523.0 * sin(dot(p, vec2(53.3158, 43.6143)));
  return vec2(fract(15.32354 * r), fract(17.25865 * r));
}
// Tileable cell noise by Dave_Hoskins: https://www.shadertoy.com/view/4djGRh
float Cells(vec2 p, float numCells) {
  p *= numCells;
  float d = 1.0e10;
  for (int xo = -1; xo <= 1; xo++) {
    for (int yo = -1; yo <= 1; yo++) {
      vec2 tp = floor(p) + vec2(float(xo), float(yo));
      tp = p - tp - Hash2(mod(tp, numCells / TILES));
      d = min(d, dot(tp, tp));
    }
  }
  return sqrt(d);
}
vec4 shade() {
  vec2 pixelized = floor(UV * pixels) / pixels;
  float a = step(distance(pixelized, vec2(0.5)), 0.49999);
  bool dith = dither(UV, pixelized);
  pixelized = rotate(pixelized, rotation);
  pixelized = spherify(pixelized);
  float n = Cells(pixelized - vec2(time * time_speed * 2.0, 0.0), 10.0);
  n *= Cells(pixelized - vec2(time * time_speed * 1.0, 0.0), 20.0);
  n *= 2.0;
  n = clamp(n, 0.0, 1.0);
  if (dith || !should_dither) n *= 1.3;
  float interpolate = floor(n * float(n_colors - 1)) / float(n_colors - 1);
  vec4 col = pickColor(int(interpolate * float(n_colors - 1)));
  return vec4(col.rgb, a);
}`;

// Star/StarBlobs.gdshader: soft circles drifting outward around the star.
const STAR_BLOBS = `
uniform float circle_amount;
uniform float circle_size;
float circle(vec2 uv) {
  float invert = 1.0 / circle_amount;
  if (mod(uv.y, invert * 2.0) < invert) uv.x += invert * 0.5;
  vec2 rand_co = floor(uv * circle_amount) / circle_amount;
  uv = mod(uv, invert) * circle_amount;
  float r = rand(rand_co);
  r = clamp(r, invert, 1.0 - invert);
  float c = distance(uv, vec2(r));
  return smoothstep(c, c + 0.5, invert * circle_size * rand(rand_co * 1.5));
}
vec4 shade() {
  vec2 pixelized = floor(UV * pixels) / pixels;
  vec2 uv = rotate(pixelized, rotation);
  float angle = atan(uv.x - 0.5, uv.y - 0.5);
  float d = distance(pixelized, vec2(0.5));
  float c = 0.0;
  for (int i = 0; i < 15; i++) {
    float r = rand(vec2(float(i)));
    vec2 circleUV = vec2(d, angle);
    c += circle(circleUV * size - time * time_speed - (1.0 / d) * 0.1 + r);
  }
  c *= 0.37 - d;
  c = step(0.07, c - d);
  return vec4(colors[0].rgb, c);
}`;

// Star/StarFlares.gdshader: thin flares licking out from the surface.
const STAR_FLARES = `
uniform float storm_width;
uniform float storm_dither_width;
uniform float scale;
uniform float circle_amount;
uniform float circle_scale;
float circle(vec2 uv) {
  float invert = 1.0 / circle_amount;
  if (mod(uv.y, invert * 2.0) < invert) uv.x += invert * 0.5;
  vec2 rand_co = floor(uv * circle_amount) / circle_amount;
  uv = mod(uv, invert) * circle_amount;
  float r = rand(rand_co);
  r = clamp(r, invert, 1.0 - invert);
  float c = distance(uv, vec2(r));
  return smoothstep(c, c + 0.5, invert * circle_scale * rand(rand_co * 1.5));
}
vec4 shade() {
  vec2 pixelized = floor(UV * pixels) / pixels;
  bool dith = dither(UV, pixelized);
  pixelized = rotate(pixelized, rotation);
  vec2 uv = pixelized;
  float angle = atan(uv.x - 0.5, uv.y - 0.5) * 0.4;
  float d = distance(pixelized, vec2(0.5));
  vec2 circleUV = vec2(d, angle);
  float n = fbm(circleUV * size - time * time_speed);
  float nc = circle(circleUV * scale - time * time_speed + n);
  nc *= 1.5;
  float n2 = fbm(circleUV * size - time + vec2(100.0, 100.0));
  nc -= n2 * 0.1;
  float a = 0.0;
  if (1.0 - d > nc) {
    if (nc > storm_width - storm_dither_width + d && (dith || !should_dither)) a = 1.0;
    else if (nc > storm_width + d) a = 1.0;
  }
  vec4 col = pickColor(int(floor(n2 + nc)));
  a *= step(n2 * 0.25, d);
  return vec4(col.rgb, a);
}`;

// BlackHole/BlackHole.gdshader: the dark centre with a bright rim.
const BLACK_HOLE = `
uniform float radius;
uniform float light_width;
vec4 shade() {
  vec2 uv = floor(UV * pixels) / pixels;
  float d_to_center = distance(uv, vec2(0.5));
  vec4 col = colors[0];
  if (d_to_center > radius - light_width) col = colors[1];
  if (d_to_center > radius - light_width * 0.5) col = colors[2];
  return vec4(col.rgb, step(d_to_center, radius));
}`;

// BlackHole/BlackHoleRing.gdshader: the accretion disk, bent over the hole.
const BLACK_HOLE_DISK = `
uniform float disk_width;
uniform float ring_perspective;
vec4 shade() {
  vec2 uv = floor(UV * pixels) / pixels;
  bool dith = dither(UV, uv);
  uv = rotate(uv, rotation);
  vec2 uv2 = uv;
  uv.x -= 0.5;
  uv.x *= 1.3;
  uv.x += 0.5;
  uv = rotate(uv, sin(time * time_speed * 2.0) * 0.01);
  vec2 l_origin = vec2(0.5);
  float d_width = disk_width;
  if (uv.y < 0.5) {
    uv.y += smoothstep(distance(vec2(0.5), uv), 0.5, 0.2);
    d_width += smoothstep(distance(vec2(0.5), uv), 0.5, 0.3);
    l_origin.y -= smoothstep(distance(vec2(0.5), uv), 0.5, 0.2);
  } else if (uv.y > 0.53) {
    uv.y -= smoothstep(distance(vec2(0.5), uv), 0.4, 0.17);
    d_width += smoothstep(distance(vec2(0.5), uv), 0.5, 0.2);
    l_origin.y += smoothstep(distance(vec2(0.5), uv), 0.5, 0.2);
  }
  float light_d = distance(uv2 * vec2(1.0, ring_perspective), l_origin * vec2(1.0, ring_perspective)) * 0.3;
  vec2 uv_center = uv - vec2(0.0, 0.5);
  uv_center *= vec2(1.0, ring_perspective);
  float center_d = distance(uv_center, vec2(0.5, 0.0));
  float disk = smoothstep(0.1 - d_width * 2.0, 0.5 - d_width, center_d);
  disk *= smoothstep(center_d - d_width, center_d, 0.4);
  uv_center = rotate(uv_center + vec2(0.0, 0.5), time * time_speed * 3.0);
  disk *= pow(fbm(uv_center * size), 0.5);
  if (dith || !should_dither) disk *= 1.2;
  float n_posterized = float(n_colors - 1);
  float posterized = min(floor((disk + light_d) * n_posterized), n_posterized);
  vec4 col = pickColor(int(posterized));
  return vec4(col.rgb, step(0.15, disk));
}`;

// Asteroids/Asteroids.gdshader: a lumpy, cratered rock (spun via rotation).
const ASTEROID = `
float circleNoise(vec2 uv) {
  float uv_y = floor(uv.y);
  uv.x += uv_y * 0.31;
  vec2 f = fract(uv);
  float h = rand(vec2(floor(uv.x), floor(uv_y)));
  float m = length(f - 0.25 - (h * 0.5));
  float r = h * 0.25;
  return smoothstep(r - 0.10 * r, r, m);
}
float crater(vec2 uv) {
  float c = 1.0;
  for (int i = 0; i < 2; i++) c *= circleNoise((uv * size) + (float(i + 1) + 10.0));
  return 1.0 - c;
}
vec4 shade() {
  vec2 uv = floor(UV * pixels) / pixels;
  bool dith = dither(uv, UV);
  float d = distance(uv, vec2(0.5));
  uv = rotate(uv, rotation);
  float n = fbm(uv * size);
  float n2 = fbm(uv * size + (rotate(light_origin, rotation) - 0.5) * 0.5);
  float n_step = step(0.2, n - d);
  float n2_step = step(0.2, n2 - d);
  float noise_rel = (n2_step + n2) - (n_step + n);
  float c1 = crater(uv);
  float c2 = crater(uv + (light_origin - 0.5) * 0.03);
  vec4 col = colors[1];
  if (noise_rel < -0.06 || (noise_rel < -0.04 && (dith || !should_dither))) col = colors[0];
  if (noise_rel > 0.05 || (noise_rel > 0.03 && (dith || !should_dither))) col = colors[2];
  if (c1 > 0.4) col = colors[1];
  if (c2 < c1) col = colors[2];
  return vec4(col.rgb, n_step);
}`;

// Galaxy/Galaxy.gdshader: a tilted spiral made of stacked noise layers.
const GALAXY = `
uniform float tilt;
uniform float n_layers;
uniform float layer_height;
uniform float zoom;
uniform float swirl;
vec4 shade() {
  vec2 uv = floor(UV * pixels) / pixels;
  bool dith = dither(uv, UV);
  uv *= zoom;
  uv -= (zoom - 1.0) / 2.0;
  uv = rotate(uv, rotation);
  vec2 uv2 = uv;
  uv.y *= tilt;
  uv.y -= (tilt - 1.0) / 2.0;
  float d_to_center = distance(uv, vec2(0.5, 0.5));
  float rot = swirl * pow(d_to_center, 0.4);
  vec2 rotated_uv = rotate(uv, rot + time * time_speed);
  float f1 = fbm(rotated_uv * size);
  f1 = floor(f1 * n_layers) / n_layers;
  uv2.y *= tilt;
  uv2.y -= (tilt - 1.0) / 2.0 + f1 * layer_height;
  float d_to_center2 = distance(uv2, vec2(0.5, 0.5));
  float rot2 = swirl * pow(d_to_center2, 0.4);
  vec2 rotated_uv2 = rotate(uv2, rot2 + time * time_speed);
  float f2 = fbm(rotated_uv2 * size + vec2(f1) * 10.0);
  float a = step(f2 + d_to_center2, 0.7);
  f2 *= 2.3;
  if (should_dither && dith) f2 *= 0.94;
  f2 = min(floor(f2 * float(n_colors)), float(n_colors));
  vec4 col = pickColor(int(f2));
  return vec4(col.rgb, a);
}`;

const TILE2 = 'vec2(2.0, 1.0)';
const TILE1 = 'vec2(1.0, 1.0)';

// tile: null for untiled noise.
function build(body, tile, mul = '15.5453') {
  const defs = `${tile ? `#define RAND_TILE ${tile}\n` : ''}#define RAND_MUL ${mul}`;
  return PRELUDE.replace('#version 300 es', `#version 300 es\n${defs}`) + body + MAIN;
}

export const FRAGMENTS = {
  under: build(UNDER, TILE2),
  landmass: build(LANDMASS, TILE2),
  clouds: build(CLOUDS, TILE1),
  gasClouds: build(CLOUDS, TILE1),
  landRivers: build(LAND_RIVERS, TILE2),
  dryTerran: build(DRY_TERRAN, TILE2, '43758.5453'),
  iceLakes: build(ICE_LAKES, TILE2, '43758.5453'),
  noAtmo: build(NO_ATMO, TILE1),
  craters: build(CRATERS, TILE1),
  lavaRivers: build(LAVA_RIVERS, TILE2),
  gasLayers: build(GAS_LAYERS, TILE2),
  ring: build(RING, TILE2),
  star: build(STAR, TILE1),
  starBlobs: build(STAR_BLOBS, TILE1),
  starFlares: build(STAR_FLARES, TILE1),
  blackHole: build(BLACK_HOLE, TILE1),
  blackHoleDisk: build(BLACK_HOLE_DISK, TILE2),
  asteroid: build(ASTEROID, null),
  galaxy: build(GALAXY, null),
};
