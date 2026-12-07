// Terrain meshing: chunks of the analytic height function around the rider.
// Near strip (2 m), wings (8 m) and a far layer (32 m, sunk a little so it never pokes
// through). Every patch has a skirt, which hides the joins between resolutions.

import * as THREE from 'three';
import * as C from './course.js';

const CH = C.BUCKET;

function buildPatch(x0, z0, nx, nz, step, sink, colorFn) {
  const W = nx + 1, D = nz + 1;
  // heights on a grid one cell larger all round, for normals
  const hs = new Float32Array((W + 2) * (D + 2));
  for (let j = -1; j <= D; j++)
    for (let i = -1; i <= W; i++) hs[(j + 1) * (W + 2) + i + 1] = C.height(x0 + i * step, z0 + j * step);
  const H = (i, j) => hs[(j + 1) * (W + 2) + i + 1];
  const nv = W * D + 2 * (W + D);
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3);
  const c = [0, 0, 0];
  let v = 0;
  const put = (i, j, drop) => {
    const x = x0 + i * step, z = z0 + j * step, h = H(i, j);
    pos[v * 3] = x; pos[v * 3 + 1] = h - sink - drop; pos[v * 3 + 2] = z;
    let ax = H(i - 1, j) - H(i + 1, j), ay = 2 * step, az = H(i, j - 1) - H(i, j + 1);
    const l = Math.hypot(ax, ay, az); ax /= l; ay /= l; az /= l;
    nor[v * 3] = ax; nor[v * 3 + 1] = ay; nor[v * 3 + 2] = az;
    colorFn(x, h, z, ay, c);
    col[v * 3] = c[0]; col[v * 3 + 1] = c[1]; col[v * 3 + 2] = c[2];
    return v++;
  };
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) put(i, j, 0);
  const idx = [];
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const a = j * W + i, b = a + 1, d = a + W, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  // skirts
  const drop = step * 1.5 + 1;
  const skirt = (cells, at) => {
    let prevTop = -1, prevBot = -1;
    for (let k = 0; k < cells; k++) {
      const [i, j] = at(k);
      const top = j * W + i, bot = put(i, j, drop);
      if (k > 0) idx.push(prevTop, prevBot, top, top, prevBot, bot, prevTop, top, prevBot, top, bot, prevBot);
      prevTop = top; prevBot = bot;
    }
  };
  skirt(W, (k) => [k, 0]); skirt(W, (k) => [k, nz]); skirt(D, (k) => [0, k]); skirt(D, (k) => [nx, k]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('aMat', new THREE.BufferAttribute(col, 3));
  g.setIndex(nv > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  return g;
}

export class Terrain {
  constructor(scene, material, opts = {}) {
    this.scene = scene; this.material = material;
    this.near = new Map(); this.far = new Map();
    this.colorFn = opts.colorFn || ((x, h, z, ny, c) => { c[0] = c[1] = c[2] = 1; });
    this.onChunk = opts.onChunk || (() => {}); this.onDrop = opts.onDrop || (() => {});
    this.ahead = opts.ahead ?? 1300; this.behind = opts.behind ?? 260;
  }
  buildNear(b) {
    const z0 = b * CH, mid = Math.round(C.cx(z0 + CH / 2) / 16) * 16;
    const grp = new THREE.Group();
    const add = (x0, nx, step, sink) => {
      const m = new THREE.Mesh(buildPatch(x0, z0, nx, CH / step, step, sink, this.colorFn), this.material);
      m.receiveShadow = true; m.matrixAutoUpdate = false; grp.add(m);
    };
    add(mid - 96, 96, 2, 0);
    add(mid - 480, 48, 8, 0.4); add(mid + 96, 48, 8, 0.4);
    this.scene.add(grp);
    const chunk = { b, grp, extra: null };
    chunk.extra = this.onChunk(b, grp);
    this.near.set(b, chunk);
  }
  buildFar(b) {
    const L = CH * 4, z0 = b * L, mid = Math.round(C.cx(z0 + L / 2) / 64) * 64;
    const m = new THREE.Mesh(buildPatch(mid - 1408, z0, 88, L / 32, 32, 7, this.colorFn), this.material);
    m.matrixAutoUpdate = false; m.receiveShadow = false;
    this.scene.add(m);
    this.far.set(b, m);
  }
  // build at most `budget` chunks per call; returns true when everything wanted exists
  update(z, budget = 1) {
    const b0 = Math.floor((z - this.behind) / CH), b1 = Math.floor((z + this.ahead) / CH);
    const bMin = Math.floor(C.Z_MIN / CH), bMax = Math.floor((C.Z_MAX - 1) / CH);
    let done = true;
    for (let b = Math.max(b0, bMin); b <= Math.min(b1, bMax); b++) {
      if (this.near.has(b)) continue;
      if (budget-- > 0) this.buildNear(b); else done = false;
    }
    for (const [b, ch] of this.near) {
      if (b < b0 - 1 || b > b1 + 1) {
        this.scene.remove(ch.grp);
        ch.grp.traverse((o) => o.geometry && o.geometry.dispose());
        this.onDrop(b, ch.extra);
        this.near.delete(b);
      }
    }
    const FL = CH * 4;
    const f0 = Math.floor((z - 700) / FL), f1 = Math.floor((z + 6500) / FL);
    for (let b = Math.max(f0, Math.floor(C.Z_MIN / FL)); b <= Math.min(f1, Math.floor((C.Z_MAX - 1) / FL)); b++) {
      if (this.far.has(b)) continue;
      if (budget-- > 0) this.buildFar(b); else done = false;
    }
    for (const [b, m] of this.far) {
      if (b < f0 - 1 || b > f1 + 1) { this.scene.remove(m); m.geometry.dispose(); this.far.delete(b); }
    }
    return done;
  }
}

// The far range: one coarse static mesh of the whole world out to the horizon, sunk
// along the route so the detailed chunks always draw over it.
export function buildBackdrop(material) {
  const step = 125, x0 = -15000, z0 = -11000, nx = 240, nz = 264;
  const g = buildPatch(x0, z0, nx, nz, step, 0, (x, h, z, ny, c) => {
    c[0] = Math.min(1, Math.max(0, (0.8 - ny) / 0.2)) * 0.95; c[1] = 0; c[2] = 0.6;
  });
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const d = Math.abs(x - C.cx(z));
    const near = Math.max(0, Math.min(1, (1900 - d) / 500)) * (z > -1500 && z < 11500 ? 1 : 0);
    p.setY(i, p.getY(i) - 90 * near);
  }
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, material);
  m.matrixAutoUpdate = false; m.frustumCulled = false;
  return m;
}

// Height of the drawn near-terrain mesh (2 m grid, split on the same diagonal as buildPatch),
// so decals and the board sit on what is actually rendered rather than on the analytic surface.
export function meshHeight(x, z) {
  const i = Math.floor(x / 2), j = Math.floor(z / 2), fx = x / 2 - i, fz = z / 2 - j;
  const x0 = i * 2, z0 = j * 2;
  const h10 = C.height(x0 + 2, z0), h01 = C.height(x0, z0 + 2);
  if (fx + fz <= 1) { const h00 = C.height(x0, z0); return h00 + (h10 - h00) * fx + (h01 - h00) * fz; }
  const h11 = C.height(x0 + 2, z0 + 2);
  return h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz);
}
