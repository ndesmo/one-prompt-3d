// The rider on screen: a rigged model (blender/build_rider.py) posed procedurally from the
// simulation state every frame. Feet stay in the bindings by two-bone IK; the lantern
// swings and the scarf streams. Nothing here affects the simulation.

import * as THREE from 'three';
import { loadGLB } from './models.js';
import { lit } from './atmo.js';
import { clamp } from './noise.js';

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), v5 = new THREE.Vector3();
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();
const e1 = new THREE.Euler();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

// rotate bone so that the direction to `childPos` (world) becomes `dir` (world, unit)
function aim(bone, childPos, dir) {
  bone.getWorldPosition(v1);
  v2.copy(childPos).sub(v1).normalize();
  q1.setFromUnitVectors(v2, dir);
  bone.getWorldQuaternion(q2);
  q1.multiply(q2); // new world orientation
  bone.parent.getWorldQuaternion(q3).invert();
  bone.quaternion.copy(q3.multiply(q1));
  bone.updateWorldMatrix(false, true);
}
function setWorldQuat(bone, wq) {
  bone.parent.getWorldQuaternion(q3).invert();
  bone.quaternion.copy(q3.multiply(wq));
  bone.updateWorldMatrix(false, true);
}

export class RiderView {
  static async load() {
    const gltf = await loadGLB('rider');
    return new RiderView(gltf);
  }
  constructor(gltf) {
    this.group = new THREE.Group(); // position + ground basis, set by the game
    this.tilt = new THREE.Group(); // edging roll and tumbling
    this.group.add(this.tilt); this.tilt.add(gltf.scene);
    this.bones = {};
    this.glass = null;
    gltf.scene.traverse((o) => {
      if (o.isBone) this.bones[o.name.replace(/[^a-zA-Z0-9]/g, '')] = o;
      if (o.isMesh) {
        o.frustumCulled = false; o.castShadow = true; o.receiveShadow = false;
        const m = o.material;
        if (m.name === 'LanternGlass') { o.material = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(4.2, 2.0, 0.6) }); o.castShadow = false; this.glass = o; }
        else {
          m.envMapIntensity = 0;
          if (m.name === 'Lens') { m.metalness = 0.2; m.roughness = 0.25; m.emissive = new THREE.Color(0x802a08); m.emissiveIntensity = 0.6; }
          if (m.name === 'Iron') m.metalness = 0.3;
          // a little self-fill so the red jacket still reads under blue-hour light
          const fill = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  totalEmissiveRadiance += diffuseColor.rgb * 0.16;`); };
          fill.key = 'riderfill';
          lit(m, fill);
        }
      }
    });
    const b = this.bones;
    this.rest = {};
    for (const k in b) this.rest[k] = { p: b[k].position.clone(), q: b[k].quaternion.clone() };
    this.group.updateWorldMatrix(true, true);
    // rest data in root-bone space
    const inv = new THREE.Matrix4().copy(b.root.matrixWorld).invert();
    const inRoot = (bone) => bone.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv);
    const rootQ = b.root.getWorldQuaternion(new THREE.Quaternion()).invert();
    this.leg = ['L', 'R'].map((s) => ({
      thigh: b['thigh' + s], shin: b['shin' + s], foot: b['foot' + s],
      ankle: inRoot(b['foot' + s]),
      l1: inRoot(b['thigh' + s]).distanceTo(inRoot(b['shin' + s])), l2: inRoot(b['shin' + s]).distanceTo(inRoot(b['foot' + s])),
      footQ: rootQ.clone().multiply(b['foot' + s].getWorldQuaternion(new THREE.Quaternion())),
      pole: new THREE.Vector3(-1, 0.1, s === 'L' ? 0.42 : -0.42).normalize(),
    }));
    this.arm = ['L', 'R'].map((s) => ({ u: b['uarm' + s], f: b['farm' + s] }));
    this.lanternQ = rootQ.clone().multiply(b.lantern.getWorldQuaternion(new THREE.Quaternion()));
    this.scarf = [b.scarf1, b.scarf2, b.scarf3];
    this.scarfLen = this.scarf.map((s, i) => (i < 2 ? this.scarf[i + 1].position.length() : 0.13));
    this.scarfDir = this.scarf.map(() => new THREE.Vector3(-0.6, -0.6, 0).normalize());
    this.swing = { x: 0, z: 0, vx: 0, vz: 0 };
    this.pvx = 0; this.pvz = 0; this.t = 0; this.crouch = 0; this.bounce = 0; this.bounceV = 0; this.air = 0; this.grab = 0; this.tumble = 0; this.leanS = 0;
    this.lanternPos = new THREE.Vector3();
  }

  // sim: live state. basis: {fwd, side, nrm} world vectors already applied to this.group by the caller.
  update(sim, dt, time) {
    const b = this.bones, R = this.rest;
    this.t += dt;
    const sp = Math.hypot(sim.vx, sim.vz), lean = sim.lean, wipe = sim.wipeT > 0;
    const k = (r) => 1 - Math.exp(-dt * r);
    this.leanS += (lean - this.leanS) * k(10);
    this.air += ((sim.ground ? 0 : 1) - this.air) * k(sim.ground ? 14 : 7);
    this.grab += ((sim.grab ? 1 : 0) - this.grab) * k(12);
    // landing bounce: a damped spring kicked by impacts
    this.bounceV += (-this.bounce * 160 - this.bounceV * 16) * dt + sim.impact * 30 * dt;
    this.bounce = clamp(this.bounce + this.bounceV * dt, -0.3, 1);
    const idle = sim.mode === 'ready' || sim.mode === 'done';
    const targetCrouch = clamp(sim.crouch * 0.85 + this.air * 0.45 + this.bounce * 0.9 + Math.abs(this.leanS) * 0.22 + (idle ? -0.35 : 0) + this.grab * 0.3, -0.4, 1.15);
    this.crouch += (targetCrouch - this.crouch) * k(16);
    const c = this.crouch, L = this.leanS;

    // whole-figure edging roll and tumbling
    this.tumble = wipe ? this.tumble + sim.wipeSpin * dt : 0;
    const edge = L * 0.52 * Math.min(1, sp / 7) * (1 - this.air * 0.7);
    this.tilt.rotation.set(this.tumble, 0, -edge);
    // tumble about the middle of the body, not the board, so the rider is never rolled under the snow
    const tc = 0.8;
    this.tilt.position.set(0, wipe ? tc * (1 - Math.cos(this.tumble)) + 0.35 * Math.sin(Math.min(1, (1.25 - sim.wipeT) / 1.25) * Math.PI) : 0, wipe ? -tc * Math.sin(this.tumble) : 0);

    for (const n in b) { b[n].position.copy(R[n].p); b[n].quaternion.copy(R[n].q); }
    // Pose in model space: X across (toes are -X), Y up, Z toward the nose.
    b.root.updateWorldMatrix(true, true);
    const rootWQ0 = b.root.parent.getWorldQuaternion(new THREE.Quaternion()); // model space -> world
    const rootWQ0i = rootWQ0.clone().invert();
    const rot = (bone, x, y, z) => { // rotate a bone by model-space Euler angles
      q1.setFromEuler(e1.set(x, y, z, 'YXZ'));
      const d = rootWQ0.clone().multiply(q1).multiply(rootWQ0i);
      setWorldQuat(bone, d.multiply(bone.getWorldQuaternion(q2)).clone());
    };
    // hips: down with crouch, across with lean, small bob
    const bob = Math.sin(this.t * 1.7) * 0.006 + Math.sin(this.t * 13) * 0.004 * Math.min(1, sp / 20) * (sim.ground ? 1 : 0);
    v1.set(-0.04 * c - L * 0.05, -0.2 * c + bob, 0).applyQuaternion(q1.copy(R.root.q).invert());
    b.hips.position.copy(R.hips.p).add(v1);
    b.root.updateWorldMatrix(false, true);
    const twist = -L * 0.3;
    rot(b.hips, 0, twist * 0.4, L * 0.1);
    rot(b.spine, 0, twist * 0.3, 0.26 * c + 0.03);
    rot(b.chest, 0, twist * 0.4 + 0.1, 0.2 * c);
    rot(b.head, 0, -twist * 0.5 + L * 0.2, -0.4 * c);
    // arms: out for balance, up in the air, in when tucked, flailing in a tumble
    const fl = wipe ? Math.sin(this.t * 17) * 0.9 : 0;
    const up = this.air * 0.6 + Math.abs(L) * 0.2 - sim.tuck * 0.35 + 0.06 * Math.sin(this.t * 2.1);
    rot(this.arm[0].u, -up - fl + 0.5 * this.grab, 0, L * 0.3 + sim.tuck * 0.3 + 0.75 * this.grab);
    rot(this.arm[1].u, up - fl * 0.8 + 0.5 * this.grab, 0, -L * 0.3 + sim.tuck * 0.3 - 0.2 * this.grab);
    rot(this.arm[0].f, 0.3 * sim.tuck, 0, 0.5 * sim.tuck + 0.3 * this.grab);
    rot(this.arm[1].f, -0.3 * sim.tuck, 0, 0.5 * sim.tuck);

    // legs: two-bone IK from the moved hips to the bindings
    const rootW = b.root.matrixWorld;
    b.root.getWorldQuaternion(q3); const rootWQ = q3.clone();
    for (const lg of this.leg) {
      const A = v3.copy(lg.ankle).applyMatrix4(rootW);
      const H = lg.thigh.getWorldPosition(v4);
      const dvec = v5.copy(A).sub(H); let d = dvec.length();
      d = Math.min(d, (lg.l1 + lg.l2) * 0.998); dvec.normalize();
      const a = (lg.l1 * lg.l1 - lg.l2 * lg.l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, lg.l1 * lg.l1 - a * a));
      const pole = v1.copy(lg.pole).applyQuaternion(rootWQ);
      pole.addScaledVector(dvec, -pole.dot(dvec)).normalize();
      const knee = new THREE.Vector3().copy(H).addScaledVector(dvec, a).addScaledVector(pole, h);
      aim(lg.thigh, lg.shin.getWorldPosition(v2).clone(), v1.copy(knee).sub(H).normalize().clone());
      aim(lg.shin, lg.foot.getWorldPosition(v2).clone(), v1.copy(A).sub(knee).normalize().clone());
      setWorldQuat(lg.foot, q1.copy(rootWQ).multiply(lg.footQ).clone());
    }

    // lantern: hangs straight down in the world, swinging against the rider's acceleration
    const ax = (sim.vx - this.pvx) / Math.max(dt, 1e-3), az = (sim.vz - this.pvz) / Math.max(dt, 1e-3);
    this.pvx = sim.vx; this.pvz = sim.vz;
    const sw = this.swing;
    sw.vx += (-sw.x * 60 - sw.vx * 5 - clamp(ax, -25, 25) * 0.9) * dt; sw.vz += (-sw.z * 60 - sw.vz * 5 - clamp(az, -25, 25) * 0.9) * dt;
    sw.x = clamp(sw.x + sw.vx * dt, -0.7, 0.7); sw.z = clamp(sw.z + sw.vz * dt, -0.7, 0.7);
    this.group.getWorldQuaternion(q2); // yaw + slope
    e1.setFromQuaternion(q2, 'YXZ'); const yawOnly = new THREE.Quaternion().setFromEuler(e1.set(0, e1.y, 0, 'YXZ'));
    q1.setFromEuler(e1.set(sw.z * 0.5, 0, -sw.x * 0.5, 'XYZ'));
    setWorldQuat(b.lantern, q1.multiply(yawOnly).multiply(this.lanternQ).clone());
    if (this.glass) { b.lantern.getWorldPosition(this.lanternPos); this.lanternPos.y -= 0.16; }

    // scarf: each segment eases toward "downwind" (opposite to travel), with flutter
    const wind = v4.set(-sim.vx, -sim.vy * 0.5, -sim.vz);
    const ws = Math.min(1, wind.length() / 14);
    wind.normalize().multiplyScalar(ws * 1.5); wind.y -= 1 - ws * 0.75;
    for (let i = 0; i < 3; i++) {
      const fl2 = ws * 0.5;
      v5.copy(wind); v5.x += Math.sin(this.t * (9 + i * 2.3) + i * 1.7) * fl2 * (0.4 + i * 0.3); v5.y += Math.cos(this.t * (7.3 + i * 1.9) + i) * fl2 * (0.3 + i * 0.25); v5.z += Math.sin(this.t * (8.1 + i * 2.9) + i * 0.6) * fl2 * (0.4 + i * 0.3);
      v5.normalize();
      this.scarfDir[i].lerp(v5, k(9 - i * 2)).normalize();
      const bone = this.scarf[i];
      const child = i < 2 ? this.scarf[i + 1].getWorldPosition(v2).clone() : bone.localToWorld(v2.set(0, this.scarfLen[i], 0)).clone();
      aim(bone, child, this.scarfDir[i]);
    }
  }
}
