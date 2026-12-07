import * as THREE from 'three';
import * as C from './course.js';
import { newSim, step, start, DT } from './sim.js';
import { Terrain, buildBackdrop } from './terrain.js';
import { clamp, lerp, smooth, fbm } from './noise.js';
import { Atmosphere, lit, U } from './atmo.js';
import { makeSnowMaterial, snowMask } from './snow.js';
import { Powder, Track, ContactShadow, LanternGlows, emitSpray } from './fx.js';
import { GameAudio } from './audio.js';
import * as HUD from './hud.js';
import { loadAll } from './models.js';
import { Forest } from './forest.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const Q = new URLSearchParams(location.search);
const qn = (k, d) => (Q.has(k) ? parseFloat(Q.get(k)) : d);
const TEST = Q.has('test'); // the sim only advances through __lr.step()

// ---------- renderer and scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
document.getElementById('app').appendChild(renderer.domElement);
const scene = new THREE.Scene();
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.3, 30000);
const atmo = new Atmosphere(scene, renderer);
const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.22, 0.6, 1.5);
composer.addPass(bloom);
composer.addPass(new OutputPass());
composer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
composer.setSize(innerWidth, innerHeight);
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
});

// ---------- terrain and objects ----------
const models = await loadAll(['spruce_a', 'spruce_a_lod1', 'spruce_b', 'spruce_b_lod1', 'rock_a', 'rock_b', 'rock_c', 'lantern_post', 'shrine']);
const forest = new Forest(scene, models, [{ hi: 'spruce_a', lo: 'spruce_a_lod1', height: 12 }, { hi: 'spruce_b', lo: 'spruce_b_lod1', height: 9 }]);
const treeGeo = new THREE.ConeGeometry(1, 1, 7); treeGeo.translate(0, 0.5, 0);
const treeMat = lit(new THREE.MeshLambertMaterial({ color: 0x2c4a3a }));
const rockGeo = new THREE.IcosahedronGeometry(1, 0);
const rockMat = lit(new THREE.MeshLambertMaterial({ color: 0x6b6f78, flatShading: true }));
const M4 = new THREE.Matrix4(), QT = new THREE.Quaternion(), V3 = new THREE.Vector3(), S3 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

const snowMat = makeSnowMaterial();
const terrain = new Terrain(scene, snowMat, {
  colorFn: snowMask(C, fbm, smooth),
  onChunk(b, grp) {
    const list = C.obstacles(b);
    const trees = list.filter((o) => o.type === 'tree'), rocks = list.filter((o) => o.type === 'rock');
    const mk = (arr, geo, mat, fn) => {
      if (!arr.length) return;
      const im = new THREE.InstancedMesh(geo, mat, arr.length);
      arr.forEach((o, i) => { fn(o); im.setMatrixAt(i, M4); });
      im.frustumCulled = false; grp.add(im);
    };
    if (forest.ok) forest.addChunk(b, trees, grp);
    else mk(trees, treeGeo, treeMat, (o) => M4.compose(V3.set(o.x, o.y - 0.3, o.z), QT.setFromAxisAngle(UP, o.rot), S3.set(o.h * 0.2, o.h, o.h * 0.2)));
    const rk = ['rock_a', 'rock_b', 'rock_c'].map((n) => models[n]);
    if (rk.every(Boolean)) rk.forEach((m, vi) => { const arr = rocks.filter((o) => o.v % 3 === vi); if (!arr.length) return;
      for (const part of m) { const im = new THREE.InstancedMesh(part.geo, part.mat, arr.length);
        arr.forEach((o, i) => im.setMatrixAt(i, M4.compose(V3.set(o.x, o.y - o.r * 0.22, o.z), QT.setFromAxisAngle(UP, o.rot), S3.set(o.r * 1.15, o.r * 1.15, o.r * 1.15))));
        im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); grp.add(im); } });
    else mk(rocks, rockGeo, rockMat, (o) => M4.compose(V3.set(o.x, o.y + o.r * 0.1, o.z), QT.setFromAxisAngle(UP, o.rot), S3.set(o.r, o.r, o.r)));
    return null;
  },
  onDrop(b) { forest.dropChunk(b); },
});

scene.add(buildBackdrop(snowMat));

// lantern posts
const LAMP_OFF = new THREE.Color(0x141c2c), LAMP_ON = new THREE.Color().setRGB(3.2, 1.5, 0.45);
let lamps;
{
  const n = C.lanterns.length, parts = models.lantern_post;
  const place = (im) => { C.lanterns.forEach((L, i) => im.setMatrixAt(i, M4.compose(V3.set(L.x, L.y - 0.12, L.z), QT.setFromAxisAngle(UP, L.side > 0 ? Math.PI : 0), S3.set(1.15, 1.15, 1.15)))); im.frustumCulled = false; scene.add(im); };
  if (parts) {
    for (const p of parts) {
      const glass = p.mat.name === 'LanternGlass';
      const im = new THREE.InstancedMesh(p.geo, glass ? new THREE.MeshBasicMaterial({ color: 0xffffff }) : p.mat, n);
      place(im);
      if (glass) {
        lamps = im; p.geo.computeBoundingBox(); const c = p.geo.boundingBox.getCenter(new THREE.Vector3());
        C.lanterns.forEach((L) => { L.hx = L.x + (L.side > 0 ? -1 : 1) * c.x * 1.15; L.hy = L.y - 0.12 + c.y * 1.15; L.hz = L.z + (L.side > 0 ? -1 : 1) * c.z * 1.15; });
      } else im.castShadow = true;
    }
  } else {
    const postGeo = new THREE.BoxGeometry(0.14, 2.4, 0.14); postGeo.translate(0, 1.2, 0);
    const lampGeo = new THREE.BoxGeometry(0.42, 0.5, 0.42); lampGeo.translate(0, 2.5, 0);
    place(new THREE.InstancedMesh(postGeo, lit(new THREE.MeshLambertMaterial({ color: 0x3a2c22 })), n));
    lamps = new THREE.InstancedMesh(lampGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), n); place(lamps);
  }
  C.lanterns.forEach((L, i) => lamps.setColorAt(i, LAMP_OFF));
}

// finish marker
const gate = new THREE.Mesh(new THREE.BoxGeometry(22, 0.6, 0.6), new THREE.MeshBasicMaterial({ color: 0xffb040 }));
gate.position.set(C.cx(C.FINISH_Z), C.height(C.cx(C.FINISH_Z), C.FINISH_Z) + 6, C.FINISH_Z);
scene.add(gate);

// rider (grey-box)
const rider = new THREE.Group();
const lean = new THREE.Group(); rider.add(lean);
const board = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 1.55), lit(new THREE.MeshLambertMaterial({ color: 0xd8452e })));
board.position.y = 0.03; lean.add(board);
const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.8, 4, 10), lit(new THREE.MeshLambertMaterial({ color: 0x2a4d7a })));
body.position.y = 0.95; lean.add(body);
const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), lit(new THREE.MeshLambertMaterial({ color: 0xe8e2d8 })));
head.position.y = 1.72; lean.add(head);
const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.16), new THREE.MeshBasicMaterial({ color: 0xffb040 }));
lamp.position.set(0, 1.1, -0.34); lean.add(lamp);
const glow = new THREE.PointLight(0xff9a3c, 16, 24, 1.7); glow.position.copy(lamp.position); lean.add(glow);
scene.add(rider);

const powder = new Powder(scene), track = new Track(scene), cshadow = new ContactShadow(scene), glows = new LanternGlows(scene, C.lanterns);
const ambCol = new THREE.Color();
const audio = new GameAudio();

// ---------- input ----------
const keys = new Set();
const inp = { steer: 0, tuck: false, brake: false, jump: false, grab: false };
const KEYMAP = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', Space: 'j', ShiftLeft: 'g', ShiftRight: 'g', KeyE: 'g' };
function readInput() {
  inp.steer = (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0);
  inp.tuck = keys.has('u'); inp.brake = keys.has('d'); inp.jump = keys.has('j'); inp.grab = keys.has('g');
}
addEventListener('keydown', (e) => {
  const k = KEYMAP[e.code];
  if (k) { keys.add(k); e.preventDefault(); }
  if (!e.repeat && e.isTrusted !== false) audio.start();
  if (e.code === 'KeyM') audio.setMuted(!audio.muted);
  if (e.code === 'Enter' || e.code === 'Space') { if (sim.mode === 'ready') start(sim); else if (sim.mode === 'done') restart(); }
  if (e.code === 'KeyR' && sim.mode === 'run') restart(true);
});
addEventListener('keyup', (e) => { const k = KEYMAP[e.code]; if (k) keys.delete(k); });
addEventListener('blur', () => keys.clear());

// ---------- game state ----------
function simOpts() {
  const o = {};
  if (Q.has('leg')) o.z = C.LEGS[clamp(qn('leg', 1) - 1, 0, 3)].z + 20;
  if (Q.has('z')) o.z = qn('z', 0);
  if (Q.has('t')) o.clock = qn('t', 0);
  if (o.z !== undefined) o.speed = qn('v', 14);
  return o;
}
let sim = newSim(simOpts());
function restart(keepOpts) { sim = newSim(keepOpts ? simOpts() : {}); camPos.set(0, 0, 0); camInit = false; lampsDirty(); glows.sync(sim.litMask); track.reset(); HUD.setScreen(sim.mode === 'ready' ? 'title' : ''); }
function lampsDirty() { C.lanterns.forEach((L, i) => lamps.setColorAt(i, sim.litMask[i] ? LAMP_ON : LAMP_OFF)); lamps.instanceColor.needsUpdate = true; }

// ---------- events from the simulation ----------
function drain() {
  for (const e of sim.events) {
    if (e.type === 'lantern') { lamps.setColorAt(e.i, LAMP_ON); lamps.instanceColor.needsUpdate = true; glows.light(e.i); audio.lantern(e.streak); }
    else if (e.type === 'pop') audio.burst(0.18, 2400, 0.16);
    else if (e.type === 'finish') audio.finish();
    else if (e.type === 'land') { audio.thump(Math.min(1, 0.25 + e.vn / 9)); powder.burst(sim.x, sim.y, sim.z, Math.min(90, 12 + e.vn * 9), 1.2 + e.vn * 0.25, sim.vx, sim.vz); }
    else if (e.type === 'trick') { HUD.toast(e.name, e.pts); audio.trick(e.pts > 500); }
    else if (e.type === 'wipe') { HUD.toast('Wipe-out', 0, 1); audio.thump(1, 1); audio.burst(0.4, 700, 0.6); powder.burst(sim.x, sim.y, sim.z, 110, 4.5, sim.vx, sim.vz); }
    else if (e.type === 'respawn') HUD.flash();
    else if (e.type === 'leg') HUD.legCard(e.leg);
    else if (e.type === 'go') { HUD.setScreen(''); HUD.legCard(0); }
    else if (e.type === 'done') HUD.showEnd(sim);
  }
  sim.events.length = 0;
}

// ---------- camera ----------
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
let camInit = false, camYaw = 0, shake = 0;
function updateCamera(dt, rx, ry, rz) {
  const sp = Math.hypot(sim.vx, sim.vz);
  const tyaw = sp > 2 ? Math.atan2(sim.vx, sim.vz) : sim.yaw;
  let dy = tyaw - camYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  if (!camInit) { camYaw = tyaw; dy = 0; }
  camYaw += dy * (1 - Math.exp(-dt * 3.2));
  const dist = 6.4 + sp * 0.07, up = 2.5 - sim.tuck * 0.5;
  const tx = rx - Math.sin(camYaw) * dist, tz = rz - Math.cos(camYaw) * dist;
  let ty = ry + up + 1.0;
  ty = Math.max(ty, C.height(tx, tz) + 1.3);
  if (!camInit) { camPos.set(tx, ty, tz); camInit = true; }
  const k = 1 - Math.exp(-dt * 9);
  camPos.x += (tx - camPos.x) * k; camPos.z += (tz - camPos.z) * k; camPos.y += (ty - camPos.y) * (1 - Math.exp(-dt * 6));
  camPos.y = Math.max(camPos.y, C.height(camPos.x, camPos.z) + 0.9);
  shake = Math.max(shake * Math.exp(-dt * 7), sim.impact * 0.25);
  camera.position.copy(camPos);
  camera.position.y += Math.sin(performance.now() * 0.05) * shake;
  camLook.set(rx + Math.sin(camYaw) * 7, ry + 1.2, rz + Math.cos(camYaw) * 7);
  camera.lookAt(camLook);
  camera.rotateZ(-sim.lean * 0.05 * Math.min(1, sp / 10));
  const fov = 60 + clamp(sp - 8, 0, 26) * 0.75;
  if (Math.abs(fov - camera.fov) > 0.05) { camera.fov += (fov - camera.fov) * 0.08; camera.updateProjectionMatrix(); }
}

// ---------- frame ----------
const nrm = new THREE.Vector3(0, 1, 0), fwd = new THREE.Vector3(), side = new THREE.Vector3(), BM = new THREE.Matrix4();
let acc = 0, last = performance.now(), fps = 60, tumble = 0;
function render(alpha, dt, now) {
  const rx = lerp(sim.px, sim.x, alpha), ry = lerp(sim.py, sim.y, alpha), rz = lerp(sim.pz, sim.z, alpha);
  let dyaw = sim.yaw - sim.pyaw; dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
  const yaw = sim.pyaw + dyaw * alpha;
  // orient the rider to the ground when riding, upright in the air
  const tn = sim.ground ? V3.set(sim.nx, sim.ny, sim.nz) : V3.set(0, 1, 0);
  nrm.lerp(tn, 1 - Math.exp(-dt * 12)).normalize();
  fwd.set(Math.sin(yaw), 0, Math.cos(yaw)); fwd.addScaledVector(nrm, -fwd.dot(nrm)).normalize();
  side.crossVectors(nrm, fwd);
  BM.makeBasis(side, nrm, fwd); rider.quaternion.setFromRotationMatrix(BM);
  rider.position.set(rx, ry, rz);
  tumble = sim.wipeT > 0 ? tumble + sim.wipeSpin * dt : 0;
  lean.rotation.set(tumble, 0, -sim.lean * 0.5);
  body.scale.y = 1 - sim.crouch * 0.3; body.position.y = 0.95 - sim.crouch * 0.22; head.position.y = 1.72 - sim.crouch * 0.45;
  updateCamera(dt, rx, ry, rz);
  camera.updateMatrixWorld();
  glow.getWorldPosition(U.uLanternPos.value);
  atmo.update(Q.has('tod') ? qn('tod', 0) : sim.clock, now / 1000, camera, rider.position);
  terrain.update(sim.z, 1);
  forest.update(rx, rz, C.BUCKET);
  emitSpray(powder, sim, rx, ry, rz, fwd, side, dt);
  ambCol.copy(atmo.hemi.color).multiplyScalar(atmo.hemi.intensity * 0.3);
  powder.update(dt, ambCol, renderer.domElement.height, camera.fov);
  track.update(sim, yaw); cshadow.update(rx, ry, rz, yaw); glows.update(dt);
  composer.render();
  audio.update(dt, { speed: Math.hypot(sim.vx, sim.vy, sim.vz), ground: sim.ground, spray: sim.spray, live: sim.mode === 'run' || sim.mode === 'finish', title: sim.mode === 'ready', dawn: atmo.p });

  HUD.frame(sim, dt);
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  fps = lerp(fps, 1 / Math.max(dt, 1e-4), 0.05);
  if (!TEST) {
    acc += dt;
    let nSteps = 0;
    while (acc >= DT && nSteps++ < 16) { readInput(); step(sim, inp); acc -= DT; }
    if (acc > DT) acc = 0;
  }
  drain();
  render(TEST ? 1 : acc / DT, dt, now);
}

// ---------- test hooks ----------
window.__lr = {
  get sim() { return sim; },
  fps: () => fps,
  step(nTicks) { for (let i = 0; i < nTicks; i++) { readInput(); step(sim, inp); } return this.state(); },
  state() {
    return {
      mode: sim.mode, x: sim.x, y: sim.y, z: sim.z, yaw: sim.yaw, speed: Math.hypot(sim.vx, sim.vy, sim.vz), vx: sim.vx, vz: sim.vz,
      ground: sim.ground, wipeT: sim.wipeT, clock: sim.clock, leg: sim.leg, score: sim.score, lit: sim.lit, wipes: sim.wipes,
      beatDawn: sim.beatDawn, finishClock: sim.finishClock, sunZ: C.sunZ(sim.clock), tick: sim.tick,
    };
  },
  lineX: (z) => C.lineX(z),
  info: () => ({ finishZ: C.FINISH_Z, lanterns: C.lanterns.length, renderer: renderer.info.render, mem: renderer.info.memory }),
};

terrain.update(sim.z, 40);
HUD.setScreen(sim.mode === 'ready' ? 'title' : '');
requestAnimationFrame(frame);
