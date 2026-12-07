// The circuit. One closed path made of straights and arcs, sampled every ~2 m.
// Rendering, physics, AI and scenery placement all read these samples.
import * as THREE from 'three';

const D = Math.PI / 180;
const X8 = 'X8', X10 = 'X10';

// ['s', length]  or  ['a', degrees (right positive), radius]. Heading 0 is +x, right is +z.
const SEGS = [
  ['s', 820, 'grid'],
  ['a', 70, 190, 'sweeper'],
  ['s', 470, 'climb'],
  ['a', 160, 58, 'crucible'],
  ['s', 110, 'drop'],
  ['a', -80, 75, 'pipes'],
  ['a', 30, 170, 'pipes'],
  ['s', 260, 'leap'],
  ['a', 40, 210, 'hall'],
  ['a', -80, 150, 'hall'],
  ['a', 40, 210, 'hall'],
  ['s', X8, 'hall'],
  ['a', 130, 62, 'stacks'],
  ['s', 80, 'stacks'],
  ['a', -75, 90, 'chicane'],
  ['a', 35, 140, 'chicane'],
  ['s', X10, 'chicane'],
  ['a', 90, 95, 'last'],
];

// Height of the road against distance along the raw path (metres), looped smoothly.
const HEIGHT_KEYS = [
  [0, 0], [820, 0], [1052, 6], [1522, 30], [1684, 34], [1899, 24], [2248, 16],
  [2604, 10], [2916, 14], [3056, 18], [3340, 6], [3500, 0],
];

export const JUMP_S_RAW = 2150;   // lip of the ramp, on the 'leap' straight
export const JUMP_RAMP = 80;      // length of the run-up
export const JUMP_HEIGHT = 5.5;
export const JUMP_GAP = 46;       // length of road missing after the lip
const START_S_RAW = 300;          // where the finish line sits on the grid straight
export const HALF_WIDTH = 13;
export const DS_TARGET = 2;

function walk(L8, L10, emit) {
  let x = 0, z = 0, h = 0, len = 0;
  for (const seg of SEGS) {
    if (seg[0] === 's') {
      const L = seg[1] === X8 ? L8 : seg[1] === X10 ? L10 : seg[1];
      if (emit) emit({ kind: 's', x, z, h, L, len, name: seg[2] });
      x += Math.cos(h) * L; z += Math.sin(h) * L; len += L;
    } else {
      const a = seg[1] * D, R = seg[2], sg = Math.sign(a);
      const cx = x - Math.sin(h) * R * sg, cz = z + Math.cos(h) * R * sg;
      if (emit) emit({ kind: 'a', cx, cz, h, a, R, sg, len, L: Math.abs(a) * R, name: seg[3] });
      h += a;
      x = cx + Math.sin(h) * R * sg; z = cz - Math.cos(h) * R * sg; len += Math.abs(a) * R;
    }
  }
  return [x, z, len];
}

function heightAt(s, total) {
  // periodic Catmull-Rom through HEIGHT_KEYS
  const K = HEIGHT_KEYS, n = K.length;
  let i = n - 1;
  for (let k = 0; k < n; k++) if (K[k][0] <= s) i = k;
  const key = (k) => {
    const w = Math.floor(k / n), m = ((k % n) + n) % n;
    return [K[m][0] + w * total, K[m][1]];
  };
  const p0 = key(i - 1), p1 = key(i), p2 = key(i + 1), p3 = key(i + 2);
  const t = (s - p1[0]) / (p2[0] - p1[0]);
  // monotone-ish: finite-difference tangents scaled by span
  const m1 = ((p2[1] - p0[1]) / (p2[0] - p0[0])) * (p2[0] - p1[0]);
  const m2 = ((p3[1] - p1[1]) / (p3[0] - p1[0])) * (p2[0] - p1[0]);
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2;
}

const mod = (a, n) => ((a % n) + n) % n;

export function buildTrack() {
  // Two straights are solved so that the loop closes exactly.
  const [ex, ez] = walk(0, 0);
  const L8 = ex, L10 = ez;
  const pieces = [];
  const [, , total] = walk(L8, L10, (p) => pieces.push(p));

  const N = Math.round(total / DS_TARGET);
  const ds = total / N;
  const P = [], T = [], R = [], U = [], curv = new Float32Array(N), names = [];
  const flat = [];
  let pi = 0;
  for (let i = 0; i < N; i++) {
    const sRaw = mod(i * ds + START_S_RAW, total);
    while (pi < pieces.length - 1 && sRaw >= pieces[pi].len + pieces[pi].L) pi++;
    while (pi > 0 && sRaw < pieces[pi].len) pi--;
    if (sRaw < pieces[0].len + pieces[0].L) pi = 0;
    const p = pieces[pi], u = sRaw - p.len;
    let x, z, h, c;
    if (p.kind === 's') {
      x = p.x + Math.cos(p.h) * u; z = p.z + Math.sin(p.h) * u; h = p.h; c = 0;
    } else {
      h = p.h + (u / p.R) * p.sg;
      x = p.cx + Math.sin(h) * p.R * p.sg; z = p.cz - Math.cos(h) * p.R * p.sg; c = p.sg / p.R;
    }
    flat.push({ x, z, h, c, sRaw, name: p.name });
    names.push(p.name);
  }
  // Smooth the curvature so banking and the racing line ease in and out of corners.
  const cs = new Float32Array(N);
  const W = 14;
  for (let i = 0; i < N; i++) {
    let a = 0, w = 0;
    for (let k = -W; k <= W; k++) { const g = 1 - Math.abs(k) / (W + 1); a += flat[mod(i + k, N)].c * g; w += g; }
    cs[i] = a / w;
  }
  // Positions with height; the jump ramp is added afterwards so frames stay smooth.
  const baseY = new Float32Array(N), bump = new Float32Array(N);
  const gap = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const f = flat[i];
    baseY[i] = heightAt(f.sRaw, total);
    const d = f.sRaw - JUMP_S_RAW;
    if (d > -JUMP_RAMP && d <= 0) {
      const t = 1 + d / JUMP_RAMP;
      bump[i] = JUMP_HEIGHT * t * t * (3 - 2 * t) * (0.4 + 0.6 * t);
    }
    if (d > 0 && d < JUMP_GAP) gap[i] = 1;
  }
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < N; i++) {
    const a = flat[mod(i - 1, N)], b = flat[mod(i + 1, N)];
    const t = new THREE.Vector3(b.x - a.x, baseY[mod(i + 1, N)] - baseY[mod(i - 1, N)], b.z - a.z).normalize();
    const r0 = new THREE.Vector3().crossVectors(t, up).normalize();
    const u0 = new THREE.Vector3().crossVectors(r0, t).normalize();
    const bank = THREE.MathUtils.clamp(cs[i] * 26, -0.34, 0.34);
    const r = r0.clone().multiplyScalar(Math.cos(bank)).addScaledVector(u0, -Math.sin(bank));
    const u = u0.clone().multiplyScalar(Math.cos(bank)).addScaledVector(r0, Math.sin(bank));
    P.push(new THREE.Vector3(flat[i].x, baseY[i] + bump[i], flat[i].z));
    T.push(t); R.push(r); U.push(u);
    curv[i] = cs[i];
  }
  // Racing line: drift to the inside of what is coming.
  const line = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    let a = 0;
    for (let k = 0; k < 30; k++) a += cs[mod(i + k * 2 - 14, N)];
    line[i] = THREE.MathUtils.clamp((a / 30) * 1100, -(HALF_WIDTH - 5), HALF_WIDTH - 5);
  }
  const jumpIndex = Math.round(mod(JUMP_S_RAW - START_S_RAW, total) / ds);

  const track = {
    N, ds, length: total, P, T, R, U, curv, line, names, gap, halfW: HALF_WIDTH, jumpIndex,
    mod: (i) => mod(i, N),
    indexOfName(name) { // middle sample of the first run carrying this name
      let first = -1, last = -1;
      for (let i = 0; i < N; i++) if (names[i] === name) { if (first < 0) first = i; last = i; }
      return (first + last) >> 1;
    },
    // Where is `pos` relative to the road? `hint` is the last known sample index.
    query(pos, hint, out, wide = false) {
      let best = hint, bd = Infinity;
      const lo = wide ? 0 : -10, hi = wide ? N - 1 : 24;
      for (let k = lo; k <= hi; k++) {
        const i = mod(hint + k, N), p = P[i];
        const dx = pos.x - p.x, dy = pos.y - p.y, dz = pos.z - p.z;
        const d = dx * dx + dz * dz + dy * dy * 0.25;
        if (d < bd) { bd = d; best = i; }
      }
      const p = P[best], t = T[best];
      let f = ((pos.x - p.x) * t.x + (pos.y - p.y) * t.y + (pos.z - p.z) * t.z) / ds;
      let i0 = best;
      if (f < 0) { i0 = mod(best - 1, N); f += 1; }
      f = Math.min(1, Math.max(0, f));
      const i1 = mod(i0 + 1, N);
      out.i = i0; out.f = f;
      out.P.lerpVectors(P[i0], P[i1], f);
      out.T.lerpVectors(T[i0], T[i1], f).normalize();
      out.R.lerpVectors(R[i0], R[i1], f).normalize();
      out.U.lerpVectors(U[i0], U[i1], f).normalize();
      const dx = pos.x - out.P.x, dy = pos.y - out.P.y, dz = pos.z - out.P.z;
      out.lat = dx * out.R.x + dy * out.R.y + dz * out.R.z;
      out.h = dx * out.U.x + dy * out.U.y + dz * out.U.z;
      out.curv = curv[i0] + (curv[i1] - curv[i0]) * f;
      return out;
    },
    newQuery() {
      return { i: 0, f: 0, lat: 0, h: 0, curv: 0, P: new THREE.Vector3(), T: new THREE.Vector3(), R: new THREE.Vector3(), U: new THREE.Vector3() };
    },
    // World position at sample index i (may be fractional) and lateral offset.
    pointAt(i, lat, height, out) {
      const i0 = mod(Math.floor(i), N), i1 = mod(i0 + 1, N), f = i - Math.floor(i);
      out.lerpVectors(P[i0], P[i1], f);
      out.addScaledVector(R[i0], lat).addScaledVector(U[i0], height);
      return out;
    },
    yawAt(i) { const t = T[mod(Math.round(i), N)]; return Math.atan2(t.z, t.x); },
  };
  return track;
}

// Boost strips: [distance along the raw path, lateral offset].
const PADS_RAW = [[560, 0], [1150, -5], [1400, 5], [2060, 0], [2780, -4], [3400, 4], [120, 0]];
export function padsFor(track) {
  return PADS_RAW.map(([s, lat]) => ({
    i: Math.round((((s - START_S_RAW) % track.length) + track.length) % track.length / track.ds) % track.N,
    lat,
  }));
}
