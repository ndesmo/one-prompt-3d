// Presentation-only effects: powder spray, the carved track, contact shadow, lantern glows.
// None of this feeds back into the simulation (its randomness is its own seeded stream).

import * as THREE from 'three';
import * as C from './course.js';
import { U } from './atmo.js';
import { meshHeight } from './terrain.js';
import { mulberry32, clamp } from './noise.js';

const rnd = mulberry32(4242);
const rr = (a, b) => a + (b - a) * rnd();

// ---------------- powder ----------------
const NP = 1400;
export class Powder {
  constructor(scene) {
    this.pos = new Float32Array(NP * 3); this.vel = new Float32Array(NP * 3);
    this.life = new Float32Array(NP); this.max = new Float32Array(NP); this.size = new Float32Array(NP);
    this.data = new Float32Array(NP * 2); // x = life fraction (0 dead), y = size
    this.next = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('aData', new THREE.BufferAttribute(this.data, 2));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { ...U, uAmb: { value: new THREE.Color() }, uScale: { value: 600 } },
      transparent: true, depthWrite: false,
      vertexShader: `attribute vec2 aData; varying float vA; varying vec3 vW; uniform float uScale;
        void main(){ vW = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
          float f = aData.x; vA = f <= 0.0 ? 0.0 : smoothstep(0.0, 0.12, f) * (1.0 - f) ;
          gl_PointSize = f <= 0.0 ? 0.0 : min(aData.y * (0.5 + 1.6 * f) * uScale / max(-mv.z, 0.5), 170.0); }`,
      fragmentShader: `varying float vA; varying vec3 vW; uniform vec3 uAmb, uLanternPos, uLanternCol, uSunCol, uMoonCol; uniform vec4 uSunPlane; uniform float uSunSoft;
        void main(){ vec2 q = gl_PointCoord - 0.5; float r = length(q) * 2.0; float a = exp(-r * r * 3.2) * smoothstep(1.0, 0.6, r);
          float ld = distance(vW, uLanternPos);
          float sm = smoothstep(-uSunSoft, uSunSoft, dot(uSunPlane.xyz, vW) + uSunPlane.w);
          vec3 col = uAmb + uMoonCol * 0.7 + uSunCol * sm * 0.35 + uLanternCol * (1.1 / (1.0 + ld * ld * 0.3));
          gl_FragColor = vec4(col * 0.85, a * vA * 0.3);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false; this.points.renderOrder = 5;
    scene.add(this.points);
  }
  emit(x, y, z, vx, vy, vz, life, size) {
    const i = this.next; this.next = (i + 1) % NP;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = life; this.max[i] = life; this.size[i] = size;
  }
  burst(x, y, z, n, power, bvx, bvz) {
    for (let k = 0; k < n; k++) {
      const a = rnd() * 6.283, s = rr(0.3, 1) * power;
      this.emit(x + rr(-0.4, 0.4), y + 0.1, z + rr(-0.4, 0.4), Math.cos(a) * s + bvx * 0.5, rr(0.6, 2.6) * power * 0.45, Math.sin(a) * s + bvz * 0.5, rr(0.5, 1.2), rr(0.5, 1.3));
    }
  }
  update(dt, amb, pxHeight, fov) {
    this.mat.uniforms.uAmb.value.copy(amb);
    this.mat.uniforms.uScale.value = pxHeight / (2 * Math.tan((fov * Math.PI) / 360));
    for (let i = 0; i < NP; i++) {
      if (this.life[i] <= 0) { this.data[i * 2] = 0; continue; }
      this.life[i] -= dt;
      const k = Math.exp(-dt * 2.2);
      this.vel[i * 3] *= k; this.vel[i * 3 + 2] *= k; this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * k - 5.5 * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.data[i * 2] = this.life[i] > 0 ? clamp(1 - this.life[i] / this.max[i], 0.001, 1) : 0;
      this.data[i * 2 + 1] = this.size[i];
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.aData.needsUpdate = true;
  }
}

// ---------------- the carved track ----------------
const NT = 520;
export class Track {
  constructor(scene) {
    this.pos = new Float32Array(NT * 2 * 3); this.al = new Float32Array(NT * 2 * 2);
    this.head = 0; this.count = 0; this.lx = 1e9; this.lz = 1e9; this.wasGround = false;
    const idx = [];
    for (let i = 0; i < NT - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('aT', new THREE.BufferAttribute(this.al, 2)); // x = alpha, y = across (-1..1)
    g.setIndex(idx);
    this.serial = new Float32Array(NT);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uHead: { value: 0 } },
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      blending: THREE.MultiplyBlending, premultipliedAlpha: true, side: THREE.DoubleSide,
      vertexShader: `attribute vec2 aT; varying vec2 vT; void main(){ vT = aT; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec2 vT; void main(){ float e = 1.0 - abs(vT.y); float groove = smoothstep(0.0, 0.5, e);
        float rim = smoothstep(0.25, 0.0, e) * 0.0;
        vec3 dark = mix(vec3(1.0), vec3(0.62, 0.69, 0.85), groove * vT.x);
        gl_FragColor = vec4(dark + rim, 1.0); }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 2;
    scene.add(this.mesh);
    this.n = 0;
  }
  reset() { this.al.fill(0); this.n = 0; this.lx = 1e9; this.mesh.geometry.attributes.aT.needsUpdate = true; }
  // slide every segment back by one and write the newest at the end (keeps the strip contiguous)
  push(x, z, sx, sz, w, alpha) {
    this.pos.copyWithin(0, 6); this.al.copyWithin(0, 4);
    const i = NT - 1;
    const lx = x - sx * w, lz = z - sz * w, rx = x + sx * w, rz = z + sz * w;
    this.pos[i * 6] = lx; this.pos[i * 6 + 1] = meshHeight(lx, lz) + 0.03; this.pos[i * 6 + 2] = lz;
    this.pos[i * 6 + 3] = rx; this.pos[i * 6 + 4] = meshHeight(rx, rz) + 0.03; this.pos[i * 6 + 5] = rz;
    this.al[i * 4] = alpha; this.al[i * 4 + 1] = -1; this.al[i * 4 + 2] = alpha; this.al[i * 4 + 3] = 1;
    // fade the oldest stretch
    for (let k = 0; k < 40; k++) { const f = k / 40; this.al[k * 4] = Math.min(this.al[k * 4], f); this.al[k * 4 + 2] = Math.min(this.al[k * 4 + 2], f); }
    this.mesh.geometry.attributes.position.needsUpdate = true; this.mesh.geometry.attributes.aT.needsUpdate = true;
  }
  update(sim, yaw) {
    const dx = sim.x - this.lx, dz = sim.z - this.lz;
    const d2 = dx * dx + dz * dz;
    if (d2 > 2500) { this.reset(); this.lx = sim.x; this.lz = sim.z; this.wasGround = false; return; }
    if (d2 < 0.2) return;
    this.lx = sim.x; this.lz = sim.z;
    const on = sim.ground && sim.wipeT <= 0;
    // side vector of the board
    const sx = Math.cos(yaw), sz = -Math.sin(yaw);
    const w = 0.085 + Math.min(0.5, Math.abs(sim.spray) * 0.32 + sim.brake * 0.5);
    this.push(sim.x, sim.z, sx, sz, w, on && this.wasGround ? 0.8 : 0);
    this.wasGround = on;
  }
}

// ---------------- contact shadow and glow sprites ----------------
function radialTexture(inner, outer, size = 64) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, inner); gr.addColorStop(1, outer);
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class ContactShadow {
  constructor(scene) {
    const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      map: radialTexture('rgba(20,30,70,0.62)', 'rgba(20,30,70,0)'), transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, fog: false,
    }));
    this.mesh.renderOrder = 3; scene.add(this.mesh);
    this.q = new THREE.Quaternion(); this.up = new THREE.Vector3(0, 1, 0); this.n = new THREE.Vector3(); this.tmp = { x: 0, y: 1, z: 0 };
  }
  update(x, y, z, yaw) {
    const h = meshHeight(x, z), air = Math.max(0, y - h);
    // lie on the drawn triangles, not the analytic surface, or part of the quad sinks under the snow
    const e = 1.1; this.n.set(meshHeight(x - e, z) - meshHeight(x + e, z), 2 * e, meshHeight(x, z - e) - meshHeight(x, z + e)).normalize();
    this.q.setFromUnitVectors(this.up, this.n);
    this.mesh.quaternion.copy(this.q); this.mesh.rotateY(yaw);
    this.mesh.position.set(x, (meshHeight(x - e, z) + meshHeight(x + e, z) + meshHeight(x, z - e) + meshHeight(x, z + e) + 2 * h) / 6 + 0.06, z);
    const s = 1 + air * 0.25;
    this.mesh.scale.set(1.3 * s, 1, 2.3 * s);
    this.mesh.material.opacity = clamp(1 - air * 0.12, 0.25, 1);
  }
}

// additive glow billboards and ground pools for lit trail lanterns
export class LanternGlows {
  constructor(scene, lanterns) {
    this.lanterns = lanterns;
    const n = lanterns.length;
    const tex = radialTexture('rgba(255,190,110,1)', 'rgba(255,120,30,0)');
    const quad = new THREE.PlaneGeometry(1, 1);
    this.halo = new THREE.InstancedMesh(quad, new THREE.ShaderMaterial({
      uniforms: { uMap: { value: tex } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float aLit; varying vec2 vUv; varying float vI;
        void main(){ vUv = uv; vec4 c = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float s = length(instanceMatrix[0].xyz); vI = aLit;
          c.xy += position.xy * s; gl_Position = projectionMatrix * c; }`,
      fragmentShader: `uniform sampler2D uMap; varying vec2 vUv; varying float vI; void main(){ vec4 t = texture2D(uMap, vUv); gl_FragColor = vec4(mix(vec3(0.3, 0.52, 1.0) * t.a * t.a, t.rgb * t.a * 0.9, vI), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }), n);
    const poolGeo = new THREE.PlaneGeometry(1, 1); poolGeo.rotateX(-Math.PI / 2);
    this.pool = new THREE.InstancedMesh(poolGeo, new THREE.MeshBasicMaterial({
      map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: true,
    }), n);
    this.halo.frustumCulled = this.pool.frustumCulled = false; this.halo.renderOrder = 6; this.pool.renderOrder = 3;
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.s = new THREE.Vector3();
    this.up = new THREE.Vector3(0, 1, 0); this.nn = new THREE.Vector3(); this.tmp = { x: 0, y: 1, z: 0 };
    this.t = new Float32Array(n); // light-up animation, 0 = dark
    this.lit = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); quad.setAttribute('aLit', this.lit);
    scene.add(this.halo, this.pool);
    this.sync(new Uint8Array(n));
  }
  headPos(L, out) { return L.hx !== undefined ? out.set(L.hx, L.hy, L.hz) : out.set(L.x, L.y + 2.15, L.z); }
  set(i, k) {
    const L = this.lanterns[i];
    this.headPos(L, this.v);
    this.m.compose(this.v, this.q.identity(), this.s.setScalar(Math.max(k, 0.75) * 2.6)); this.halo.setMatrixAt(i, this.m); this.lit.array[i] = Math.min(1, k);
    C.normal(L.x, L.z, this.tmp); this.nn.set(this.tmp.x, this.tmp.y, this.tmp.z);
    this.q.setFromUnitVectors(this.up, this.nn);
    this.m.compose(this.v.set(L.x, meshHeight(L.x, L.z) + 0.08, L.z), this.q, this.s.set(k * 13, 1, k * 13)); this.pool.setMatrixAt(i, this.m);
  }
  sync(mask) {
    for (let i = 0; i < this.lanterns.length; i++) { this.t[i] = mask[i] ? 1 : 0; this.set(i, this.t[i]); }
    this.halo.instanceMatrix.needsUpdate = this.pool.instanceMatrix.needsUpdate = this.lit.needsUpdate = true;
  }
  light(i) { this.t[i] = 0.02; }
  update(dt) {
    let dirty = false;
    for (let i = 0; i < this.t.length; i++) {
      const t = this.t[i];
      if (t > 0 && t < 1) { // overshoot then settle
        const nt = Math.min(1, t + dt * 2.2); this.t[i] = nt;
        this.set(i, nt < 1 ? 1 + 0.6 * Math.sin(nt * Math.PI) * (1 - nt) + (nt - 1) * (1 - nt) : 1); dirty = true;
      }
    }
    if (dirty) this.halo.instanceMatrix.needsUpdate = this.pool.instanceMatrix.needsUpdate = this.lit.needsUpdate = true;
  }
}

// continuous spray from the working edge of the board; call once per rendered frame
let carry = 0;
export function emitSpray(powder, sim, rx, ry, rz, fwd, side, dt) {
  if (!sim.ground || sim.mode === 'ready' || sim.mode === 'done') return;
  const sp = Math.hypot(sim.vx, sim.vz);
  const k = Math.min(1.4, sim.spray) * Math.min(1, sp / 9);
  carry += (k * 230 + Math.min(sp, 20) * 1.0) * dt;
  const e = sim.edge >= 0 ? 1 : -1;
  while (carry >= 1) {
    carry -= 1;
    const al = rr(-0.75, 0.75), out = rr(1.2, 5.2) * (0.25 + k), up = rr(0.5, 3.4) * (0.2 + k), carryV = rr(0.3, 0.6);
    powder.emit(rx + fwd.x * al + side.x * e * 0.14, ry + 0.06, rz + fwd.z * al + side.z * e * 0.14,
      side.x * e * out + sim.vx * carryV + rr(-0.5, 0.5), up + Math.max(0, sim.vy) * 0.3, side.z * e * out + sim.vz * carryV + rr(-0.5, 0.5),
      rr(0.4, 1.05), rr(0.3, 0.95) * (0.6 + 0.5 * k));
  }
}
