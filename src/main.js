import * as THREE from 'three';
import * as C from './course.js';
import { newSim, step, start, DT } from './sim.js';
import { Terrain, buildBackdrop, meshHeight } from './terrain.js';
import { clamp, lerp, smooth, fbm } from './noise.js';
import { Atmosphere, lit, U } from './atmo.js';
import { makeSnowMaterial, snowMask } from './snow.js';
import { Powder, Track, ContactShadow, LanternGlows, emitSpray } from './fx.js';
import { GameAudio } from './audio.js';
import * as HUD from './hud.js';
import { RiderView } from './riderview.js';
import { Village } from './village.js';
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
const models = await loadAll(['spruce_a', 'spruce_a_lod1', 'spruce_b', 'spruce_b_lod1', 'rock_a', 'rock_b', 'rock_c', 'lantern_post', 'shrine', 'chalet', 'brazier']);
const forest = new Forest(scene, models, [{ hi: 'spruce_a', lo: 'spruce_a_lod1', height: 12 }, { hi: 'spruce_b', lo: 'spruce_b_lod1', height: 9 }]);
const treeGeo = new THREE.ConeGeometry(1, 1, 7); treeGeo.translate(0, 0.5, 0);
const treeMat = lit(new THREE.MeshLambertMaterial({ color: 0x2c4a3a }));
const rockGeo = new THREE.IcosahedronGeometry(1, 0);
const rockMat = lit(new THREE.MeshLambertMaterial({ color: 0x6b6f78, flatShading: true }));
const iceMat = lit(new THREE.MeshStandardMaterial({ color: 0x86c4e8, roughness: 0.16, metalness: 0, emissive: 0x0d3550, emissiveIntensity: 0.6, flatShading: true }));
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
    if (rk.every(Boolean)) rk.forEach((m, vi) => {
      // on the glacier the same shapes are blue ice blocks, taller and glassier
      for (const icy of [false, true]) {
        const arr = rocks.filter((o) => o.v % 3 === vi && (o.z > 2380 && o.z < 4420) === icy);
        if (!arr.length) continue;
        for (const part of m) {
          const im = new THREE.InstancedMesh(part.geo, icy ? (part.mat.name === 'Snow' ? part.mat : iceMat) : part.mat, arr.length);
          arr.forEach((o, i) => im.setMatrixAt(i, M4.compose(V3.set(o.x, o.y - o.r * 0.22, o.z), QT.setFromAxisAngle(UP, o.rot), S3.set(o.r * 1.15, o.r * (icy ? 1.9 : 1.15), o.r * 1.15))));
          im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); grp.add(im);
        }
      }
    });
    else mk(rocks, rockGeo, rockMat, (o) => M4.compose(V3.set(o.x, o.y + o.r * 0.1, o.z), QT.setFromAxisAngle(UP, o.rot), S3.set(o.r, o.r, o.r)));
    return null;
  },
  onDrop(b) { forest.dropChunk(b); },
});

scene.add(buildBackdrop(snowMat));

// lantern posts
const LAMP_OFF = new THREE.Color().setRGB(0.3, 0.5, 0.95), LAMP_ON = new THREE.Color().setRGB(3.2, 1.5, 0.45);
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

// a pair of flagged wands marks the lip of every kicker
{
  const n = C.kickers.length * 2;
  const poleGeo = new THREE.CylinderGeometry(0.025, 0.035, 2.3, 5); poleGeo.translate(0, 1.15, 0);
  const flagGeo = new THREE.BufferGeometry();
  flagGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 2.28, 0, 0, 1.72, 0, 0, 2.0, -0.85], 3));
  flagGeo.setAttribute('normal', new THREE.Float32BufferAttribute([1, 0, 0, 1, 0, 0, 1, 0, 0], 3));
  const poles = new THREE.InstancedMesh(poleGeo, lit(new THREE.MeshLambertMaterial({ color: 0x20242e })), n);
  const flags = new THREE.InstancedMesh(flagGeo, lit(new THREE.MeshLambertMaterial({ color: 0xe8401c, emissive: 0xe8401c, emissiveIntensity: 0.3, side: THREE.DoubleSide })), n);
  C.kickers.forEach((k, i) => {
    for (const e of [-1, 1]) {
      const z = k.z + k.len - 0.5, x = C.cx(z) + k.d + e * (k.wid * 0.5 + 0.9);
      M4.compose(V3.set(x, C.height(x, z) - 0.15, z), QT.setFromAxisAngle(UP, e * 0.12), S3.set(1.5, 1.5, 1.5));
      poles.setMatrixAt(i * 2 + (e > 0 ? 1 : 0), M4); flags.setMatrixAt(i * 2 + (e > 0 ? 1 : 0), M4);
    }
  });
  poles.frustumCulled = flags.frustumCulled = false; scene.add(poles, flags);
}

const village = new Village(scene, models);
let endT = -1; // seconds since the fire was lit, -1 before

// finish marker (removed: the village is the finish)
/*
const gate = new THREE.Mesh(new THREE.BoxGeometry(22, 0.6, 0.6), new THREE.MeshBasicMaterial({ color: 0xffb040 }));
gate.position.set(C.cx(C.FINISH_Z), C.height(C.cx(C.FINISH_Z), C.FINISH_Z) + 6, C.FINISH_Z);
scene.add(gate);*/

// rider
const riderView = await RiderView.load();
const rider = riderView.group;
const glow = new THREE.PointLight(0xff9a3c, 11, 26, 1.6);
scene.add(rider, glow);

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
  if (e.code === 'Enter' || e.code === 'Space') { if (sim.mode === 'ready') start(sim); else if (sim.mode === 'done' && endT > 5.5) restart(); }
  if (e.code === 'KeyR' && sim.mode === 'run') restart(true);
});
addEventListener('keyup', (e) => { const k = KEYMAP[e.code]; if (k) keys.delete(k); });
addEventListener('blur', () => keys.clear());
// touch: four on-screen buttons; a tap anywhere starts or restarts
for (const [id, k] of [['tL', 'l'], ['tR', 'r'], ['tB', 'd'], ['tJ', 'j']]) {
  const b = document.getElementById(id);
  b.addEventListener('pointerdown', (e) => { keys.add(k); b.setPointerCapture(e.pointerId); e.preventDefault(); });
  const up = () => keys.delete(k);
  b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
}
addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'touch') return;
  audio.start();
  if (sim.mode === 'ready') start(sim); else if (sim.mode === 'done' && endT > 5.5) restart();
});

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
function restart(keepOpts) { sim = newSim(keepOpts ? simOpts() : {}); camPos.set(0, 0, 0); camInit = false; lampsDirty(); glows.sync(sim.litMask); track.reset(); village.reset(); endT = -1; hintN = 0; HUD.setScreen(sim.mode === 'ready' ? 'title' : ''); }
function lampsDirty() { C.lanterns.forEach((L, i) => lamps.setColorAt(i, sim.litMask[i] ? LAMP_ON : LAMP_OFF)); lamps.instanceColor.needsUpdate = true; }

// ---------- events from the simulation ----------
function drain() {
  for (const e of sim.events) {
    if (e.type === 'lantern') { lamps.setColorAt(e.i, LAMP_ON); lamps.instanceColor.needsUpdate = true; glows.light(e.i); audio.lantern(e.streak); }
    else if (e.type === 'pop') audio.burst(0.18, 2400, 0.16);
    else if (e.type === 'finish') audio.trick(true);
    else if (e.type === 'land') { audio.thump(Math.min(1, 0.25 + e.vn / 9)); powder.burst(sim.x, sim.y, sim.z, Math.min(90, 12 + e.vn * 9), 1.2 + e.vn * 0.25, sim.vx, sim.vz); }
    else if (e.type === 'trick') { HUD.toast(e.name, e.pts); audio.trick(e.pts > 500); }
    else if (e.type === 'wipe') { HUD.toast('Wipe-out', 0, 1); audio.thump(1, 1); audio.burst(0.4, 700, 0.6); powder.burst(sim.x, sim.y, sim.z, 110, 4.5, sim.vx, sim.vz); }
    else if (e.type === 'respawn') HUD.flash();
    else if (e.type === 'leg') HUD.legCard(e.leg);
    else if (e.type === 'go') { HUD.setScreen(''); HUD.legCard(0); }
    else if (e.type === 'done') { endT = 0; village.ignite(); audio.finish(); audio.burst(0.5, 500, 1.6); }
  }
  sim.events.length = 0;
}

// one-off hints for a first run
let hintN = 0;
function hints() {
  if (sim.mode !== 'run') return;
  if (hintN === 0 && sim.clock > 4.2 && sim.z < 400) { hintN = 1; if (sim.lit === 0) HUD.hint('Ride close to the lanterns to light them'); }
  else if (hintN === 1 && sim.z > 196 && sim.z < 400) { hintN = 2; HUD.hint('Jump ahead: hold Space, let go on the lip'); }
}

// ---------- camera ----------
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
let camInit = false, camYaw = 0, shake = 0;
function updateCamera(dt, rx, ry, rz) {
  if (endT >= 0) { // the ending: a slow orbit of the square
    const a = 2.5 + endT * 0.11, r = 13 + Math.min(endT, 14) * 0.9;
    const tx = C.BRAZIER.x + Math.sin(a) * r, tz = C.BRAZIER.z + Math.cos(a) * r, ty = C.BRAZIER.y + 3.2 + Math.min(endT, 14) * 0.38;
    const k = 1 - Math.exp(-dt * 1.6);
    camPos.x += (tx - camPos.x) * k; camPos.y += (ty - camPos.y) * k; camPos.z += (tz - camPos.z) * k;
    camera.position.copy(camPos);
    camLook.lerp(V3.set(C.BRAZIER.x, C.BRAZIER.y + 2.2, C.BRAZIER.z), k); camera.lookAt(camLook);
    return;
  }
  const sp = Math.hypot(sim.vx, sim.vz);
  // the camera faces down the route and only leans toward where the rider is heading, so it
  // never swings round to stare at the slope when the rider turns across or up the hill
  const cyaw = C.centreYaw(sim.z);
  let dv = (sp > 2 ? Math.atan2(sim.vx, sim.vz) : sim.yaw) - cyaw; dv = Math.atan2(Math.sin(dv), Math.cos(dv));
  const tyaw = cyaw + clamp(dv, -0.8, 0.8) * 0.8;
  let dy = tyaw - camYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  if (!camInit) { camYaw = tyaw; dy = 0; }
  camYaw += dy * (1 - Math.exp(-dt * 3.2));
  const CK = qn('camk', 1);
  const ready = sim.mode === 'ready';
  const dist = (ready ? 5.2 : 3.7 + sp * 0.055) * CK, up = (1.7 - sim.tuck * 0.3) * (0.5 + 0.5 * CK);
  const co = qn('camo', 0.3) + (ready ? 0.32 + 0.12 * Math.sin(performance.now() * 0.00025) : 0);
  const tx = rx - Math.sin(camYaw + co) * dist, tz = rz - Math.cos(camYaw + co) * dist;
  let ty = ry + up + 0.8;
  ty = Math.max(ty, C.height(tx, tz) + 1.3);
  if (!camInit) { camPos.set(tx, ty, tz); camInit = true; }
  const k = 1 - Math.exp(-dt * 9);
  camPos.x += (tx - camPos.x) * k; camPos.z += (tz - camPos.z) * k; camPos.y += (ty - camPos.y) * (1 - Math.exp(-dt * 6));
  camPos.y = Math.max(camPos.y, C.height(camPos.x, camPos.z) + 0.9);
  shake = Math.max(shake * Math.exp(-dt * 7), sim.impact * 0.25);
  camera.position.copy(camPos);
  camera.position.y += Math.sin(performance.now() * 0.05) * shake;
  const la = camYaw + (ready ? co * 0.35 : 0), ld = (ready ? 7 : 6.5) * CK;
  camLook.set(rx + Math.sin(la) * ld, ry + 1.15, rz + Math.cos(la) * ld);
  camera.lookAt(camLook);
  camera.rotateZ(-sim.lean * 0.05 * Math.min(1, sp / 10));
  const fov = 60 + clamp(sp - 8, 0, 26) * 0.75;
  if (Math.abs(fov - camera.fov) > 0.05) { camera.fov += (fov - camera.fov) * 0.08; camera.updateProjectionMatrix(); }
}

// ---------- frame ----------
const nrm = new THREE.Vector3(0, 1, 0), fwd = new THREE.Vector3(), side = new THREE.Vector3(), BM = new THREE.Matrix4();
let acc = 0, last = performance.now(), fps = 60, tumble = 0;
function render(alpha, dt, now) {
  const rx = lerp(sim.px, sim.x, alpha), rz = lerp(sim.pz, sim.z, alpha);
  // draw the board on the rendered mesh, which differs from the analytic surface by a few centimetres
  const ry = lerp(sim.py, sim.y, alpha) + (sim.ground ? meshHeight(rx, rz) - C.height(rx, rz) + 0.035 : 0);
  let dyaw = sim.yaw - sim.pyaw; dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
  const yaw = sim.pyaw + dyaw * alpha;
  // orient the rider to the ground when riding, upright in the air
  const tn = sim.ground ? V3.set(sim.nx, sim.ny, sim.nz) : V3.set(0, 1, 0);
  nrm.lerp(tn, 1 - Math.exp(-dt * 12)).normalize();
  const yawV = yaw - sim.brake * 0.9 * (sim.ground ? 1 : 0); // braking swings the board across the hill
  fwd.set(Math.sin(yawV), 0, Math.cos(yawV)); fwd.addScaledVector(nrm, -fwd.dot(nrm)).normalize();
  side.crossVectors(nrm, fwd);
  BM.makeBasis(side, nrm, fwd); rider.quaternion.setFromRotationMatrix(BM);
  rider.position.set(rx, ry, rz);
  rider.updateWorldMatrix(true, false);
  riderView.update(sim, dt, now / 1000);
  glow.position.copy(riderView.lanternPos);
  { // hold the light a little out from the body, or it burns the jacket out at this range
    const ox = glow.position.x - rx, oz = glow.position.z - rz, ol = Math.hypot(ox, oz) || 1;
    glow.position.x += (ox / ol) * 0.55; glow.position.z += (oz / ol) * 0.55;
  } glow.position.y = Math.max(glow.position.y - 0.25, C.height(glow.position.x, glow.position.z) + 1.0); // never so close to the snow that it burns out
  updateCamera(dt, rx, ry, rz);
  camera.updateMatrixWorld();
  U.uLanternPos.value.copy(glow.position); glow.intensity = 11 - 5 * clamp(atmo.p || 0, 0, 1); // the flame matters less as the day comes up
  atmo.update(Q.has('tod') ? qn('tod', 0) : sim.clock, now / 1000, camera, rider.position);
  terrain.update(sim.z, 1);
  forest.update(rx, rz, C.BUCKET, camera.position);
  hints();
  emitSpray(powder, sim, rx, ry, rz, fwd, side, dt);
  ambCol.copy(atmo.hemi.color).multiplyScalar(atmo.hemi.intensity * 0.3);
  powder.update(dt, ambCol, renderer.domElement.height, camera.fov);
  track.update(sim, yaw); cshadow.update(rx, ry, rz, yawV); glows.update(dt);
  composer.render();
  audio.update(dt, { speed: Math.hypot(sim.vx, sim.vy, sim.vz), ground: sim.ground, spray: sim.spray, live: sim.mode === 'run' || sim.mode === 'finish', title: sim.mode === 'ready', dawn: atmo.p });

  HUD.frame(sim, dt);
  village.update(dt);
  if (endT >= 0) { const was = endT; endT += dt; if (was < 5.5 && endT >= 5.5) HUD.showEnd(sim); }
}
let testFrame = 0;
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
  // under test, draw only one frame in 30 so stepping is not held up by rendering
  if (TEST && sim.mode === 'run' && (testFrame++ % 30)) return;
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
      aheadX: C.lineX(sim.z + 14 + Math.hypot(sim.vx, sim.vz) * 0.8), // where the lantern line is, for the test bot
    };
  },
  lineX: (z) => C.lineX(z), scene, camera, THREE,
  info: () => ({ finishZ: C.FINISH_Z, lanterns: C.lanterns.length, renderer: renderer.info.render, mem: renderer.info.memory }),
};

terrain.update(sim.z, 40);
HUD.setScreen(sim.mode === 'ready' ? 'title' : '');
requestAnimationFrame(frame);
