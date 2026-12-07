// Builds everything you can see from the track samples.
import * as THREE from 'three';
import { makeRng } from './rng.js';

function roadTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#2a2c31'; g.fillRect(0, 0, 512, 512);
  const rng = makeRng(7);
  for (let i = 0; i < 2600; i++) {
    const v = 30 + rng() * 30; g.fillStyle = `rgba(${v},${v},${v + 4},0.35)`;
    g.fillRect(rng() * 512, rng() * 512, 1 + rng() * 3, 1 + rng() * 10);
  }
  g.strokeStyle = '#15161a'; g.lineWidth = 3;
  for (let y = 0; y <= 512; y += 128) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
  for (let x = 0; x <= 512; x += 128) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); }
  // centre chevrons pointing along +v
  g.strokeStyle = 'rgba(255,170,80,0.55)'; g.lineWidth = 7;
  for (let y = 40; y < 512; y += 256) { g.beginPath(); g.moveTo(226, y + 30); g.lineTo(256, y); g.lineTo(286, y + 30); g.stroke(); }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildRoad(track) {
  const { N, P, R, U, halfW, gap, ds } = track;
  const group = new THREE.Group();
  // --- deck
  {
    const pos = [], uv = [], nor = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const k = i % N, p = P[k], r = R[k], u = U[k];
      pos.push(p.x - r.x * halfW, p.y - r.y * halfW, p.z - r.z * halfW, p.x + r.x * halfW, p.y + r.y * halfW, p.z + r.z * halfW);
      nor.push(u.x, u.y, u.z, u.x, u.y, u.z);
      const v = -(i * ds) / 26; uv.push(0, v, 1, v);
      if (i < N && !gap[k] && !gap[(k + 1) % N]) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    const mat = new THREE.MeshStandardMaterial({ map: roadTexture(), roughness: 0.62, metalness: 0.55, side: THREE.DoubleSide });
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; group.add(m);
  }
  // --- barriers and glowing edge strips, both sides
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x3a3d45, roughness: 0.7, metalness: 0.5, side: THREE.DoubleSide });
  const stripMat = new THREE.MeshBasicMaterial({ color: 0xffa040, side: THREE.DoubleSide });
  stripMat.color.multiplyScalar(2.2);
  for (const sg of [-1, 1]) {
    const pos = [], idx = [], spos = [], sidx = [];
    for (let i = 0; i <= N; i++) {
      const k = i % N, p = P[k], r = R[k], u = U[k];
      const e = (w, h) => [p.x + r.x * w * sg + u.x * h, p.y + r.y * w * sg + u.y * h, p.z + r.z * w * sg + u.z * h];
      pos.push(...e(halfW, 0), ...e(halfW, 1.5), ...e(halfW + 0.9, 1.5), ...e(halfW + 0.9, -1.2));
      spos.push(...e(halfW - 0.75, 0.04), ...e(halfW - 0.35, 0.04));
      if (i < N && !gap[k] && !gap[(k + 1) % N]) {
        const a = i * 4;
        for (let j = 0; j < 3; j++) idx.push(a + j, a + j + 1, a + j + 4, a + j + 1, a + j + 5, a + j + 4);
        const b = i * 2; sidx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    group.add(new THREE.Mesh(geo, wallMat));
    const sgeo = new THREE.BufferGeometry();
    sgeo.setAttribute('position', new THREE.Float32BufferAttribute(spos, 3)); sgeo.setIndex(sidx);
    group.add(new THREE.Mesh(sgeo, stripMat));
  }
  return group;
}

export function buildPads(track, pads) {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x40e0ff).multiplyScalar(2.5), side: THREE.DoubleSide, transparent: true, opacity: 0.9 });
  const v = new THREE.Vector3();
  for (const p of pads) {
    const pos = [], idx = [];
    for (let j = 0; j <= 7; j++) {
      track.pointAt(p.i + j, p.lat - 3.2, 0.06, v); pos.push(v.x, v.y, v.z);
      track.pointAt(p.i + j, p.lat + 3.2, 0.06, v); pos.push(v.x, v.y, v.z);
      if (j < 7) { const a = j * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
    group.add(new THREE.Mesh(geo, mat));
  }
  return group;
}

export function buildStartLine(track) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 32; const g = c.getContext('2d');
  for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { g.fillStyle = (x + y) % 2 ? '#e8e8e8' : '#111'; g.fillRect(x * 16, y * 16, 16, 16); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const v = new THREE.Vector3(), pos = [];
  for (const [i, lat] of [[0, -track.halfW], [0, track.halfW], [1.6, -track.halfW], [1.6, track.halfW]]) { track.pointAt(i, lat, 0.05, v); pos.push(v.x, v.y, v.z); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
  geo.setIndex([0, 1, 2, 1, 3, 2]);
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
}

// Grey-box surroundings: a canyon floor and blocks standing where the foundry will be.
export function buildGreybox(track) {
  const group = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ color: 0x6b4a3a, roughness: 1 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(500, -30, 300); group.add(floor);
  const rng = makeRng(99);
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshStandardMaterial({ color: 0x8a5a44, roughness: 0.95 });
  const count = 420, inst = new THREE.InstancedMesh(geo, mat, count);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  for (let k = 0; k < count; k++) {
    const i = Math.floor(rng() * track.N), side = rng() < 0.5 ? -1 : 1;
    const off = track.halfW + 14 + rng() * 90;
    track.pointAt(i, side * off, 0, p);
    const h = 20 + rng() * 90, w = 12 + rng() * 30;
    // keep blocks off other parts of the road
    let clear = true;
    for (let j = 0; j < track.N; j += 6) { const t = track.P[j]; if ((t.x - p.x) ** 2 + (t.z - p.z) ** 2 < (w * 0.75 + track.halfW + 6) ** 2) { clear = false; break; } }
    if (!clear) { s.set(0, 0, 0); } else s.set(w, h, w);
    p.y = -30 + h / 2;
    q.setFromEuler(new THREE.Euler(0, rng() * 3, 0));
    m.compose(p, q, s); inst.setMatrixAt(k, m);
  }
  group.add(inst);
  return group;
}

export function buildShipMesh(color) {
  const g = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1c1d22, roughness: 0.5, metalness: 0.7 });
  const hull = new THREE.Mesh(new THREE.ConeGeometry(0.95, 4.6, 4), body);
  hull.rotation.z = -Math.PI / 2; hull.rotation.x = Math.PI / 4; hull.scale.set(1, 1, 0.42); hull.position.x = 0.3;
  const hullWrap = new THREE.Group(); hullWrap.add(hull); hullWrap.scale.set(1, 0.42, 1.5); g.add(hullWrap);
  for (const sg of [-1, 1]) {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.42, 0.55), dark); pod.position.set(-0.8, -0.05, sg * 1.35); g.add(pod);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.08), body); fin.position.set(-1.7, 0.4, sg * 1.35); g.add(fin);
  }
  const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb060).multiplyScalar(3) });
  const glow = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.3, 1.4), glowMat); glow.position.set(-2.05, 0, 0); g.add(glow);
  g.userData.glow = glowMat;
  return g;
}
