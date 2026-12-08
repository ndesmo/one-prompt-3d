// The mountain. One analytic, seeded description that physics, meshing, object placement
// and the test bot all read, so they cannot disagree.
//
// World axes: +Z is down the mountain, Y is up, X is across. The route has a centreline
// cx(z); "d" is the signed distance across from it and halfW(z) is the rideable half-width.

import { mulberry32, vnoise, fbm, ridged, smooth, clamp } from './noise.js';

export const SEED = 20261207;
export const FINISH_Z = 9000;
export const END_Z = 9120;
export const START_Z = 14;
export const Z_MIN = -500;
export const Z_MAX = 9900;
export const BUCKET = 128; // metres of z per object bucket and per near terrain chunk

export const LEGS = [
  { name: 'The Crown', z: 0, line: 'Blue hour. The flame is lit.' },
  { name: 'The Glacier', z: 2300, line: 'The peaks are turning pink.' },
  { name: 'The Pinewood', z: 4600, line: 'First light in the trees.' },
  { name: 'The Home Run', z: 6900, line: 'The village is waking.' },
];
export function legAt(z) {
  let i = 0;
  for (let k = 0; k < LEGS.length; k++) if (z >= LEGS[k].z) i = k;
  return i;
}

// ---- parameter tracks: [z, value] keys, smooth interpolation, baked to 1 m tables ----
const N = Z_MAX - Z_MIN + 1;
function bake(keys) {
  const out = new Float32Array(N);
  let k = 0;
  for (let i = 0; i < N; i++) {
    const z = Z_MIN + i;
    while (k < keys.length - 2 && z > keys[k + 1][0]) k++;
    const [z0, v0] = keys[k], [z1, v1] = keys[k + 1];
    out[i] = v0 + (v1 - v0) * smooth((z - z0) / (z1 - z0));
  }
  return out;
}

const T = {
  slope: bake([[-500, -38], [-60, -34], [-14, 0], [8, 2], [40, 15], [140, 23], [330, 25], [700, 15],
    [1000, 20], [1250, 13], [1500, 21], [1800, 13], [2150, 18], [2400, 13], [2800, 17], [3100, 10],
    [3500, 18], [3900, 11], [4300, 16], [4600, 13], [5000, 16], [5400, 10], [5800, 17], [6200, 11],
    [6600, 15], [6900, 11], [7300, 14], [7700, 10.5], [8100, 12.5], [8500, 9], [8800, 5.5], [8960, 2],
    [9000, 0], [9140, 0], [9300, 3], [9900, 2]]),
  halfW: bake([[-500, 20], [0, 12], [120, 16], [420, 70], [1500, 85], [2100, 55], [2380, 27], [3250, 30],
    [3600, 62], [4400, 55], [4700, 46], [5600, 40], [6400, 50], [7000, 62], [8300, 44], [8720, 13],
    [8980, 10], [9010, 24], [9120, 24], [9300, 40], [9900, 60]]),
  bowl: bake([[-500, 0], [0, 0.4], [400, 4], [2000, 5], [2380, 9], [3250, 9], [3600, 4], [4700, 2.2],
    [8300, 2], [8720, 0.3], [9900, 0.3]]),
  // side walls beyond the rideable width: +1 rises (valley wall), -1 falls away (ridge)
  sideL: bake([[-500, -1], [1700, -1], [2250, 1], [4400, 1], [4800, 0.55], [8300, 0.4], [8800, 0.12], [9900, 0.3]]),
  sideR: bake([[-500, -1], [380, -1], [620, 0.5], [2000, 0.7], [2300, 1], [4400, 1], [4800, 0.5], [8300, 0.35], [8800, 0.12], [9900, 0.3]]),
  rough: bake([[-500, 0.5], [-20, 0.05], [30, 0.05], [200, 1], [2300, 1], [2500, 0.6], [3300, 0.6], [3700, 1],
    [8300, 0.8], [8750, 0.12], [9300, 0.12], [9900, 0.6]]),
  wander: bake([[-500, 0], [60, 0], [500, 40], [2200, 55], [2500, 70], [4500, 62], [6900, 58], [8200, 45],
    [8700, 6], [8850, 0], [9900, 0]]),
  // object densities
  treeOut: bake([[-500, 0], [1750, 0], [2250, 0.18], [2600, 0.04], [4250, 0.06], [4700, 1], [7000, 1], [7600, 0.55],
    [8700, 0.35], [9900, 0.5]]),
  treeIn: bake([[-500, 0], [4450, 0], [4750, 0.5], [5200, 1], [5600, 0.45], [6100, 1], [6600, 0.6], [6950, 0.25],
    [7400, 0.1], [8300, 0.06], [8650, 0], [9900, 0]]),
  rock: bake([[-500, 0.3], [0, 0.2], [300, 1], [2200, 1], [2500, 0.7], [4400, 0.7], [4900, 0.2], [8000, 0.1],
    [8600, 0], [9900, 0]]),
};

// derived tables: centreline, lantern line, long profile
const CX = new Float32Array(N), LINE = new Float32Array(N), BASE = new Float32Array(N);
{
  for (let i = 0; i < N; i++) {
    const z = Z_MIN + i, a = T.wander[i];
    CX[i] = a * (0.6 * Math.sin(z / 205 + 1.3) + 0.38 * Math.sin(z / 97 + 4.1) + 0.5 * Math.sin(z / 530 + 0.4));
    const w = T.halfW[i];
    const fade = smooth((z - 60) / 200) * smooth((8900 - z) / 250);
    LINE[i] = clamp(0.5 * w * Math.sin(z / 173 + 0.7) + 0.2 * w * Math.sin(z / 61 + 2.0), -(w - 7), w - 7) * fade;
  }
  // integrate slope both ways from z = 0 at a nominal summit altitude
  const i0 = -Z_MIN;
  BASE[i0] = 3120;
  for (let i = i0 + 1; i < N; i++) BASE[i] = BASE[i - 1] - Math.tan((T.slope[i] * Math.PI) / 180);
  for (let i = i0 - 1; i >= 0; i--) BASE[i] = BASE[i + 1] + Math.tan((T.slope[i] * Math.PI) / 180);
}

function tab(t, z) {
  const f = clamp(z, Z_MIN, Z_MAX - 1) - Z_MIN;
  const i = f | 0, r = f - i;
  return t[i] + (t[i + 1] - t[i]) * r;
}
export const cx = (z) => tab(CX, z);
export const halfW = (z) => tab(T.halfW, z);
export const lineD = (z) => tab(LINE, z);
export const baseY = (z) => tab(BASE, z);
export const param = (name, z) => tab(T[name], z);
export const lineX = (z) => cx(z) + lineD(z);
export function centreYaw(z) {
  return Math.atan2(lineX(z + 6) - lineX(z - 6), 12);
}

// ---- kickers: built snow jumps on or near the lantern line ----
export const kickers = [];
const kickBuckets = new Map();
{
  const rnd = mulberry32(SEED ^ 0x51ed);
  kickers.push({ z: 262, d: lineD(270), len: 11, h: 1.5, wid: 9 }); // one early, on the line, to teach the jump
  let z = 520;
  while (z < 8500) {
    const leg = legAt(z);
    const w = halfW(z);
    const onLine = rnd() < 0.6;
    const d = onLine ? lineD(z + 8) : clamp(lineD(z + 8) + (rnd() < 0.5 ? -1 : 1) * (12 + rnd() * 14), -(w - 8), w - 8);
    const big = rnd() < 0.3;
    kickers.push({
      z, d, len: big ? 15 : 10 + rnd() * 3, h: big ? 2.6 + rnd() * 0.6 : 1.3 + rnd() * 0.7,
      wid: big ? 11 : 7 + rnd() * 3,
    });
    z += [230, 200, 260, 250][leg] * (0.75 + rnd() * 0.6);
  }
  kickers.forEach((k) => {
    for (let b = Math.floor((k.z - 4) / BUCKET); b <= Math.floor((k.z + k.len + 4) / BUCKET); b++) {
      if (!kickBuckets.has(b)) kickBuckets.set(b, []);
      kickBuckets.get(b).push(k);
    }
  });
}
// 0..1 across the last metres of a kicker's ramp, for the dyed line on its lip
export function kickLip(x, z) {
  const list = kickBuckets.get(Math.floor(z / BUCKET));
  if (!list) return 0;
  const d = x - cx(z);
  let m = 0;
  for (const k of list) {
    const s = z - k.z;
    if (s < k.len - 2.6 || s > k.len + 0.4 || Math.abs(d - k.d) > k.wid * 0.5 + 0.5) continue;
    m = Math.max(m, 1);
  }
  return m;
}
function kickerH(z, d) {
  const list = kickBuckets.get(Math.floor(z / BUCKET));
  if (!list) return 0;
  let h = 0;
  for (let i = 0; i < list.length; i++) {
    const k = list[i];
    const s = z - k.z;
    if (s < 0 || s > k.len + 1.2) continue;
    const lat = smooth(1 - (Math.abs(d - k.d) - k.wid * 0.5) / 3);
    if (lat <= 0) continue;
    const t = s / k.len;
    const prof = t <= 1 ? t * t * (1.6 - 0.6 * t) : 1 - (s - k.len) / 1.2;
    h += k.h * prof * lat;
  }
  return h;
}

// other mountains, far from the route (absolute altitude)
export function farField(x, z) {
  return 820 + ridged(x / 3100 + 3.7, z / 3100 - 1.2, 5, 91) * 2250 + fbm(x / 700, z / 700, 3, 63) * 120;
}

// ---- the height function ----
export function height(x, z) {
  const f = clamp(z, Z_MIN, Z_MAX - 1) - Z_MIN;
  const i = f | 0, r = f - i;
  const L = (t) => t[i] + (t[i + 1] - t[i]) * r;
  const d = x - L(CX), ad = Math.abs(d), w = L(T.halfW), bowl = L(T.bowl), rough = L(T.rough);
  let h = L(BASE);
  const u = ad / w;
  let e = 0, side = 0;
  if (u < 1) h += bowl * u * u;
  else {
    e = ad - w;
    side = d > 0 ? L(T.sideL) : L(T.sideR); // +X is screen-left when looking downhill
    const edge = (2 * bowl) / w; // carry the bowl's edge slope outwards, fading
    h += bowl + edge * 18 * (1 - Math.exp(-e / 18));
    const q = (e * e) / (e + 10);
    h += side > 0 ? side * 380 * (1 - Math.exp(-q / 380)) : side * 520 * (1 - Math.exp(-q / 400));
  }
  const pf = 0.3 + 0.7 * smooth(u);
  h += rough * (fbm(x / 150, z / 150, 3, 11) * 7 * pf + fbm(x / 37, z / 37, 2, 23) * 1.4 * pf + vnoise(x / 9, z / 9, 37) * 0.2);
  if (e > 30) {
    const m = smooth((e - 30) / 280);
    h += ridged(x / 430, z / 430, 4, 7) * m * 230 * Math.max(side, -0.15) + fbm(x / 60, z / 60, 3, 51) * m * 14;
    // far field: beyond the route's own valley the world becomes a range of other mountains
    const zo = Math.max(Z_MIN + 150 - z, z - (Z_MAX - 250), 0);
    const fb = Math.max(smooth((e - 650) / 2400), smooth(zo / 2600));
    if (fb > 0) h += (farField(x, z) - h) * fb;
  } else if (z > Z_MAX - 250 || z < Z_MIN + 150) {
    const zo = Math.max(Z_MIN + 150 - z, z - (Z_MAX - 250), 0);
    h += (farField(x, z) - h) * smooth(zo / 2600);
  }
  if (u < 1.05) h += kickerH(z, d);
  return h;
}

const EPS = 0.6;
export function normal(x, z, out) {
  const hx = height(x + EPS, z) - height(x - EPS, z);
  const hz = height(x, z + EPS) - height(x, z - EPS);
  let nx = -hx, ny = 2 * EPS, nz = -hz;
  const l = Math.hypot(nx, ny, nz);
  out.x = nx / l; out.y = ny / l; out.z = nz / l;
  return out;
}

// ---- trail lanterns ----
export const lanterns = [];
for (let z = 70, i = 0; z < 8960; z += 78, i++) {
  const side = i % 2 ? 1 : -1;
  const x = lineX(z) + side * 4.5;
  lanterns.push({ i, x, z, y: height(x, z), side });
}

// ---- the village: chalets along the lane and round the square, the brazier, the shrine ----
export const SQUARE = { x: cx(9060), z: 9060 };
export const BRAZIER = { x: SQUARE.x, z: 9064, y: height(SQUARE.x, 9064) };
export const SHRINE = { x: lineX(4) + 5.5, z: 3, y: height(lineX(4) + 5.5, 3) };
export const houses = [];
{
  const rnd = mulberry32(SEED ^ 0x7711);
  const add = (x, z, fx, fz) => houses.push({ type: 'house', x, z, y: height(x, z), r: 5.2, h: 9, rot: Math.atan2(fx, fz), s: 0.92 + rnd() * 0.2, v: houses.length });
  for (let z = 8660, i = 0; z <= 8975; z += 31, i++)
    for (const side of [-1, 1]) {
      if (rnd() < 0.18) continue;
      const zz = z + (side > 0 ? 9 : 0) + rnd() * 4;
      add(cx(zz) + side * (halfW(zz) + 9.5 + rnd() * 3), zz, -side, 0.25);
    }
  for (let k = 0; k < 9; k++) {
    const a = -1.15 + (k / 8) * 2.3 + (rnd() - 0.5) * 0.08; // an arc round the far side of the square
    const r = 36 + (k % 2) * 7;
    add(SQUARE.x + Math.sin(a) * r, SQUARE.z + 6 + Math.cos(a) * r, -Math.sin(a), -Math.cos(a));
  }
}

// ---- obstacles (trees and rocks), generated per bucket on demand, deterministic ----
const obsCache = new Map();
export function obstacles(b) {
  let list = obsCache.get(b);
  if (list) return list;
  list = [];
  const rnd = mulberry32((SEED ^ Math.imul(b + 1000, 2654435761)) >>> 0);
  const z0 = b * BUCKET;
  for (let n = 0; n < 520; n++) {
    const z = z0 + rnd() * BUCKET;
    const side = rnd() < 0.5 ? -1 : 1;
    const q = rnd();
    const ad = q * q * 330; // denser near the route, where the player looks
    const kind = rnd();
    const s1 = rnd(), s2 = rnd(), s3 = rnd();
    if (z < Z_MIN + 20 || z > Z_MAX - 20) continue;
    const w = halfW(z), d = side * ad, x = cx(z) + d;
    const inside = ad < w;
    if (inside && (z < 60 || z > 8700)) continue;
    const pTree = inside ? param('treeIn', z) * 0.16 : param('treeOut', z) * smooth((ad - w + 6) / 14);
    const pRock = (inside ? 0.012 : 0.07) * param('rock', z);
    let o = null;
    if (kind < pTree) o = { type: 'tree', x, z, r: 0.42, h: 9 + s1 * 9, s: 0.8 + s1 * 0.6, rot: s2 * 6.283 };
    else if (kind > 1 - pRock) o = { type: 'rock', x, z, r: 0.9 + s1 * s1 * 2.4, h: 0, s: 1, rot: s2 * 6.283, v: (s3 * 4) | 0 };
    if (!o) continue;
    if (o.type === 'rock') o.h = o.r * (z > 2380 && z < 4420 ? 1.9 : 1.1);
    // keep the lantern line and the jumps clear
    if (inside || ad < w + 4) {
      if (Math.abs(d - lineD(z)) < 6.5 + o.r) continue;
      let blocked = false;
      for (const k of kickers) {
        if (z > k.z - 14 && z < k.z + k.len + 60 && Math.abs(d - k.d) < k.wid * 0.5 + 5 + o.r) { blocked = true; break; }
      }
      if (blocked) continue;
    }
    let nearHouse = Math.hypot(x - SQUARE.x, z - SQUARE.z) < 34;
    for (const hs of houses) if (Math.abs(hs.z - z) < 11 && Math.abs(hs.x - x) < 11) nearHouse = true;
    if (nearHouse) continue;
    // no trees on cliffs
    const y = height(x, z);
    if (o.type === 'tree' && Math.abs(height(x + 2, z) - height(x - 2, z)) > 5.5) continue;
    o.y = y;
    list.push(o);
  }
  for (const hs of houses) if (Math.floor(hs.z / BUCKET) === b) list.push(hs);
  obsCache.set(b, list);
  return list;
}

// where the dawn's sunline is on the route at a given game clock (seconds)
export const DAWN_START = 30;
export const DAWN_SPEED = 16.4;
export const sunZ = (t) => clamp((t - DAWN_START) * DAWN_SPEED, -200, Z_MAX);
