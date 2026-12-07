import * as THREE from 'three';
import { buildTrack } from './track.js';
import { Game } from './game.js';
import { DT } from './sim.js';
import { buildRoad, buildPads, buildStartLine, buildGreybox, buildShipMesh } from './world.js';
import { ChaseCam } from './camera.js';
import { updateHud, flash, hint } from './hud.js';
import { ordinal, fmtTime } from './game.js';

const params = new URLSearchParams(location.search);
const TEST = params.has('test');

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xd9a27a);
scene.fog = new THREE.Fog(0xd9a27a, 120, 1500);
const camera = new THREE.PerspectiveCamera(70, 1, 0.3, 4000);
scene.add(new THREE.HemisphereLight(0xffe2c4, 0x5a3a2a, 1.3));
const sun = new THREE.DirectionalLight(0xffd0a0, 2.4); sun.position.set(-300, 260, -200); scene.add(sun);

const track = buildTrack();
const game = new Game(track);
scene.add(buildRoad(track), buildPads(track, game.pads), buildStartLine(track), buildGreybox(track));

const meshes = new Map();
for (const s of [game.player, ...game.rivals]) { const m = buildShipMesh(s.color); m.visible = false; scene.add(m); meshes.set(s, m); }

const chase = new ChaseCam(camera);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize); resize();

// --- presentation reacting to what the simulation reports
function handleEvents() {
  for (const e of game.events) {
    const mine = e.ship && e.ship.isPlayer;
    switch (e.t) {
      case 'wall': if (mine) chase.kick(Math.min(1, e.v * 0.05)); break;
      case 'bump': chase.kick(0.3); break;
      case 'land': if (mine) chase.kick(Math.min(0.8, e.v * 0.04)); break;
      case 'kick': if (mine) flash(e.k > 0.6 ? 'DRIFT BOOST!' : 'DRIFT BOOST', 0.9); break;
      case 'lap': if (mine && !e.ship.finished && e.ship.lap < game.event.laps) flash(e.ship.lap === game.event.laps - 1 ? 'FINAL LAP  ' + fmtTime(e.time) : 'LAP ' + fmtTime(e.time), 1.8); break;
      case 'finish': if (mine) flash(game.ships.length > 1 ? 'FINISH  ' + ordinal(e.ship.place || 1) : 'FINISH', 2.6); break;
      case 'eventStart': chase.snap = true; break;
      case 'go': if (game.eventIndex === 0) hint('Hold <b>SPACE</b> through a corner to drift. Let go for a kick of speed. <b>SHIFT</b> spends heat.', 7); break;
    }
  }
  game.events.length = 0;
}

const _pos = new THREE.Vector3(), _f = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion();
function lerpAngle(a, b, t) { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * t; }

function render(alpha, dt) {
  for (const [s, mesh] of meshes) {
    const on = game.ships.includes(s);
    mesh.visible = on; if (!on) continue;
    _pos.lerpVectors(s.prevPos, s.pos, alpha);
    const yaw = lerpAngle(s.prevYaw, s.yaw, alpha);
    _u.copy(s.q.U);
    _f.set(Math.cos(yaw), 0, Math.sin(yaw)); _f.addScaledVector(_u, -_f.dot(_u)).normalize();
    _r.crossVectors(_f, _u);
    _m.makeBasis(_f, _u, _r); _q.setFromRotationMatrix(_m);
    const roll = THREE.MathUtils.clamp(s.yawRate * 0.32 + s.slip * 0.5, -0.8, 0.8);
    s.roll += (roll - s.roll) * Math.min(1, dt * 8);
    mesh.quaternion.copy(_q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), s.roll));
    mesh.position.copy(_pos);
    mesh.position.y += Math.sin(game.clock * 2.3 + s.id * 1.7) * 0.06;
    if (s.isPlayer) chase.update(s, _pos, yaw, dt, game.state === 'title' || game.state === 'intro' ? 'orbit' : 'chase');
  }
  renderer.render(scene, camera);
}

// --- main loop: fixed steps, interpolated drawing
let last = performance.now(), acc = 0, frames = 0, fpsT = 0, fps = 0;
function stepOnce() { game.step(); handleEvents(); }
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (!TEST) {
    acc += dt;
    let n = 0;
    while (acc >= DT && n < 12) { stepOnce(); acc -= DT; n++; }
    if (n === 12) acc = 0;
    render(acc / DT, dt);
    updateHud(game, dt);
  }
  frames++; fpsT += dt;
  if (fpsT >= 0.5) { fps = frames / fpsT; frames = 0; fpsT = 0; document.getElementById('fps').textContent = fps.toFixed(0) + ' fps'; }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// --- hooks for the automated playthrough and for looking around while developing
window.__cc = {
  game, track, scene, camera, renderer, chase,
  fps: () => fps,
  // Advance simulated time. Used with ?test, where the page does not run on its own clock.
  step(n = 1, draw = true) { for (let i = 0; i < n; i++) stepOnce(); if (draw) { render(1, n * DT); updateHud(game, n * DT); } return game.steps; },
  // What a driver can see: used by the playthrough to decide which keys to hold.
  sense() {
    const p = game.player, q = p.q;
    const v = Math.max(20, p.vf), li = track.mod(Math.round(q.i + (16 + v * 0.42) / track.ds));
    const lat = track.line[li], P = track.P[li], R = track.R[li];
    let err = Math.atan2(P.z + R.z * lat - p.pos.z, P.x + R.x * lat - p.pos.x) - p.yaw;
    err = Math.atan2(Math.sin(err), Math.cos(err));
    let cmax = 0; const span = Math.round((v * 1.25) / track.ds);
    for (let k = 0; k < span; k += 3) cmax = Math.max(cmax, Math.abs(track.curv[track.mod(q.i + k)]));
    return { state: game.state, paused: game.paused, event: game.eventIndex, time: game.time, stateT: game.stateT, lap: p.lap, place: p.place, speed: p.speed, vf: p.vf, lat: q.lat, err, cmax, curv: q.curv, heat: p.heat, finished: p.finished, i: q.i, steps: game.steps, result: game.result && { passed: game.result.passed, line: game.result.line, total: game.result.total } };
  },
};
