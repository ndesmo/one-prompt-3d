// The simulation: rider physics, scoring, lanterns, the dawn clock. Fixed timestep, no
// rendering, no Math.random. Everything the screen shows is read from this state.

import * as C from './course.js';
import { clamp } from './noise.js';

export const DT = 1 / 120;
const G = 11.5;
const n = { x: 0, y: 1, z: 0 };
const wrap = (a) => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };

export function newSim(opts = {}) {
  const z = opts.z ?? C.START_Z;
  const x = C.lineX(z);
  const s = {
    tick: 0, clock: opts.clock ?? (z > 100 ? Math.max(0, z / 16.4 + C.DAWN_START - 12) : 0),
    mode: opts.mode ?? 'ready', // ready | run | finish | done
    x, y: C.height(x, z), z, vx: 0, vy: 0, vz: 0, yaw: C.centreYaw(z),
    px: x, py: 0, pz: z, pyaw: 0, // previous tick, for render interpolation
    ground: true, lean: 0, crouch: 0, charge: 0, tuck: 0, brake: 0,
    airT: 0, spin: 0, grabT: 0, grab: false, popped: false,
    wipeT: 0, wipeSpin: 0, oobT: 0,
    edge: 0, spray: 0, impact: 0, // feedback values for visuals and sound
    nx: 0, ny: 1, nz: 0,
    score: 0, streak: 0, mult: 1, lit: 0, nextLantern: 0, bestTrick: 0, wipes: 0,
    leg: C.legAt(z), legTimes: [], events: [], // events are drained by the presentation layer
    litMask: new Uint8Array(C.lanterns.length),
  };
  s.py = s.y; s.pyaw = s.yaw;
  C.normal(s.x, s.z, n); s.nx = n.x; s.ny = n.y; s.nz = n.z; // stand on the slope from the first frame
  while (s.nextLantern < C.lanterns.length && C.lanterns[s.nextLantern].z < z) s.nextLantern++;
  if (opts.speed) { s.vx = Math.sin(s.yaw) * opts.speed; s.vz = Math.cos(s.yaw) * opts.speed; s.mode = 'run'; }
  return s;
}

function wipe(s, why) {
  if (s.wipeT > 0) return;
  s.wipeT = 1.25; s.wipes++; s.streak = 0; s.mult = 1; s.charge = 0; s.grab = false;
  s.wipeSpin = (s.tick % 2 ? 1 : -1) * 10.05; // two full turns over the 1.25 s
  s.events.push({ type: 'wipe', why });
}

function respawn(s) {
  s.x = C.lineX(s.z); s.y = C.height(s.x, s.z) + 0.02; s.yaw = C.centreYaw(s.z);
  s.vx = Math.sin(s.yaw) * 7; s.vz = Math.cos(s.yaw) * 7; s.vy = 0;
  s.ground = true; s.wipeT = 0; s.streak = 0; s.mult = 1; s.oobT = 0; s.airT = 0;
  s.events.push({ type: 'respawn' });
}

// inp: { steer: -1..1 (+1 = screen right), tuck, brake, jump, grab }
export function step(s, inp) {
  const dt = DT;
  s.tick++;
  s.px = s.x; s.py = s.y; s.pz = s.z; s.pyaw = s.yaw;
  if (s.mode === 'ready' || s.mode === 'done') return;
  s.clock += dt;
  s.impact *= 0.9;

  const finished = s.mode === 'finish';
  const ctrl = s.wipeT <= 0 && !finished;
  let steer = ctrl ? inp.steer : 0;
  if (finished) { // ride in to the brazier on your own
    const want = Math.atan2(C.BRAZIER.x - 2.2 - s.x, Math.max(4, C.BRAZIER.z - 4 - s.z));
    steer = clamp(wrap(s.yaw - want) * 3, -1, 1);
  }
  const tuck = ctrl && inp.tuck && !inp.brake;
  const brake = finished || (ctrl && inp.brake);
  s.tuck += ((tuck ? 1 : 0) - s.tuck) * 0.08;
  s.brake += ((brake ? 1 : 0) - s.brake) * 0.12;

  let released = false;
  if (ctrl && inp.jump) s.charge = Math.min(s.charge + dt, 0.45);
  else if (s.charge > 0) { released = ctrl; if (!ctrl) s.charge = 0; }
  s.crouch += ((s.charge > 0 ? 1 : s.tuck * 0.7) - s.crouch) * 0.15;

  let sp = Math.hypot(s.vx, s.vy, s.vz);

  if (s.ground) {
    C.normal(s.x, s.z, n);
    s.nx = n.x; s.ny = n.y; s.nz = n.z;
    s.lean += (steer - s.lean) * (1 - Math.exp(-dt * 9));
    let tr = 2.5 / (1 + (sp / 27) * (sp / 27));
    if (sp < 4) tr *= 0.45 + 0.55 * (sp / 4);
    tr *= 1 - 0.5 * s.tuck;
    // turning up the hill fades out, so holding a turn ends in a traverse, not a loop
    const gl = Math.hypot(n.x, n.z);
    if (gl > 0.04) {
      const c = (Math.sin(s.yaw) * n.x + Math.cos(s.yaw) * n.z) / gl;
      const dc = -(Math.cos(s.yaw) * n.x - Math.sin(s.yaw) * n.z) * s.lean;
      if (dc < 0 && c < 0.15) tr *= clamp((c + 0.5) / 0.65, 0, 1);
    }
    { // and nobody carves back up the route: a turn dies out as the board comes square across it
      const off0 = wrap(s.yaw - C.centreYaw(s.z));
      if (-s.lean * off0 > 0 && Math.abs(off0) > 1.0) tr *= clamp((1.45 - Math.abs(off0)) / 0.45, 0, 1);
    }
    s.yaw -= s.lean * tr * dt;
    // nearly stopped and pointing across or up the hill: the board swings back down the route
    if (ctrl && !brake && sp < 6) {
      const off = wrap(s.yaw - C.centreYaw(s.z));
      s.yaw -= clamp(off, -1, 1) * (1 - sp / 6) * (steer === 0 ? 3 : 1.6) * dt;
    }

    // board forward f and side sd in the ground plane
    let fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), fy = -(fx * n.x + fz * n.z) / n.y;
    const fl = Math.hypot(fx, fy, fz); fx /= fl; fy /= fl; fz /= fl;
    const sx = n.y * fz - n.z * fy, sy = n.z * fx - n.x * fz, sz = n.x * fy - n.y * fx;

    s.vy -= G * dt;
    let vn = s.vx * n.x + s.vy * n.y + s.vz * n.z;
    if (vn < 0) { s.vx -= n.x * vn; s.vy -= n.y * vn; s.vz -= n.z * vn; vn = 0; }
    let vf = s.vx * fx + s.vy * fy + s.vz * fz;
    let vs = s.vx * sx + s.vy * sy + s.vz * sz;
    if (vf < -1) { s.yaw = wrap(s.yaw + Math.PI); vf = -vf; vs = -vs; fx = -fx; fy = -fy; fz = -fz; }

    // edge grip: sideways speed is bled off, most of it carried into the carve
    const wiping = s.wipeT > 0;
    const grip = wiping ? 1.5 : brake ? 3.2 : 7.5;
    const keep = wiping || brake ? 0 : 0.82;
    const vs2 = vs * Math.exp(-grip * dt);
    const dv = Math.abs(vs) - Math.abs(vs2);
    vf = Math.sign(vf || 1) * Math.sqrt(Math.max(0, vf * vf + keep * (vs * vs - vs2 * vs2)));
    vs = vs2;
    s.edge = clamp(vs * 0.5 + s.lean * Math.min(1, sp / 8), -1, 1);
    s.spray = clamp((dv / dt) * 0.09 + Math.abs(s.lean) * sp * 0.012 + s.brake * sp * 0.05, 0, 1.5);

    // friction, drag, braking
    const drag = 0.0036 - 0.0015 * s.tuck;
    let dec = 0.04 * G * n.y + drag * vf * vf + (finished ? clamp((vf * vf) / (2 * Math.max(0.5, C.BRAZIER.z - 7 - s.z)), 1.5, 18) : s.brake * 10) + (wiping ? 7 : 0);
    vf = vf > 0 ? Math.max(0, vf - dec * dt) : Math.min(0, vf + dec * dt);
    if ((ctrl && !brake && vf < 4.5) || (finished && vf < 7 && s.z < C.BRAZIER.z - 12)) vf += 5 * dt; // a skate push so nobody stalls

    s.vx = fx * vf + sx * vs + n.x * vn; s.vy = fy * vf + sy * vs + n.y * vn; s.vz = fz * vf + sz * vs + n.z * vn;

    if (released) {
      const pop = 3.4 + 4.4 * (s.charge / 0.45);
      s.vy += pop * 0.65; s.vx += n.x * pop * 0.35; s.vy += n.y * pop * 0.35; s.vz += n.z * pop * 0.35;
      s.charge = 0; s.popped = true;
      s.events.push({ type: 'pop', power: pop });
    }
    s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
    const h = C.height(s.x, s.z);
    if (s.y <= h + 0.03 && !s.popped) s.y = h;
    else { s.ground = false; s.airT = 0; s.spin = 0; s.grabT = 0; }
    s.popped = false;
  } else {
    // air
    s.airT += dt;
    s.vy -= G * dt;
    s.lean += (steer * 0.6 - s.lean) * (1 - Math.exp(-dt * 6));
    if (s.wipeT <= 0) {
      const rate = (s.airT < 0.14 ? 1.2 : 5.6) * steer;
      s.yaw = wrap(s.yaw - rate * dt);
      if (s.airT >= 0.14) s.spin += rate * dt;
    }
    s.grab = ctrl && inp.grab && s.airT > 0.2;
    if (s.grab) s.grabT += dt;
    if (released) s.charge = 0;
    s.spray = 0;
    s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
    const h = C.height(s.x, s.z);
    if (s.y <= h) {
      s.y = h; s.ground = true; s.grab = false;
      C.normal(s.x, s.z, n);
      const vn = -(s.vx * n.x + s.vy * n.y + s.vz * n.z);
      s.impact = Math.max(s.impact, clamp(vn / 12, 0, 1.5));
      if (s.airT > 0.3) land(s, vn);
    }
  }

  // wipe-out timer
  if (s.wipeT > 0) {
    s.wipeT -= dt;
    if (s.wipeT <= 0) {
      s.wipeT = 0;
      // get up facing the lantern line, clear of whatever was hit
      s.yaw = Math.atan2(clamp(C.lineX(s.z + 30) - s.x, -34, 34), 30);
      const hv = Math.max(5, Math.min(9, Math.hypot(s.vx, s.vz)));
      s.vx = Math.sin(s.yaw) * hv; s.vz = Math.cos(s.yaw) * hv;
    }
  }

  // obstacles
  if (s.wipeT <= 0 || true) {
    const b = Math.floor(s.z / C.BUCKET);
    for (let bb = b - 1; bb <= b + 1; bb++) {
      const list = C.obstacles(bb);
      for (let i = 0; i < list.length; i++) {
        const o = list[i];
        const dz = s.z - o.z;
        if (dz > 4 || dz < -4) continue;
        const dx = s.x - o.x, rr = o.r + 0.32;
        const d2 = dx * dx + dz * dz;
        if (d2 > rr * rr || s.y > o.y + o.h) continue;
        const d = Math.sqrt(d2) || 0.01, ux = dx / d, uz = dz / d;
        s.x = o.x + ux * rr; s.z = o.z + uz * rr;
        const vd = s.vx * ux + s.vz * uz;
        if (vd < 0) {
          const hard = -vd > 3.5;
          s.vx -= ux * vd * 1.3; s.vz -= uz * vd * 1.3;
          if (hard) { s.vx *= 0.45; s.vz *= 0.45; s.impact = 1; wipe(s, o.type); }
          else if (s.wipeT <= 0 && s.ground) { // a soft touch turns the board along the obstacle, downhill, so nobody is pinned against it
            let tx = -uz, tz = ux; if (tz < 0) { tx = -tx; tz = -tz; }
            s.yaw += wrap(Math.atan2(tx, tz + 0.35) - s.yaw) * 0.2;
          }
        }
      }
    }
  }

  // lanterns
  while (s.nextLantern < C.lanterns.length && s.z >= C.lanterns[s.nextLantern].z) {
    const L = C.lanterns[s.nextLantern];
    if (Math.abs(s.x - L.x) < 11 && s.wipeT <= 0) {
      s.litMask[L.i] = 1; s.lit++; s.streak++;
      s.mult = 1 + Math.min(s.streak, 10) * 0.2;
      s.score += Math.round(25 * s.mult);
      s.events.push({ type: 'lantern', i: L.i, streak: s.streak });
    } else if (s.streak > 0) { s.streak = 0; s.mult = 1; s.events.push({ type: 'miss', i: L.i }); }
    s.nextLantern++;
  }

  // legs, bounds, finish
  const leg = C.legAt(s.z);
  if (leg !== s.leg && s.mode === 'run') { s.leg = leg; s.legTimes.push(s.clock); s.events.push({ type: 'leg', leg }); }
  const d = s.x - C.cx(s.z);
  const out = Math.abs(d) > C.halfW(s.z) + 26 || s.z < -6 || s.y < C.height(s.x, s.z) - 3;
  s.oobT = out ? s.oobT + dt : 0;
  if (s.oobT > 0.4) { s.wipes++; respawn(s); }
  if (s.mode === 'run' && s.z >= C.FINISH_Z) {
    s.mode = 'finish'; s.finishClock = s.clock; s.beatDawn = C.sunZ(s.clock) < C.FINISH_Z;
    s.events.push({ type: 'finish', beatDawn: s.beatDawn });
  }
  if (finished && (sp < 0.4 || s.z > C.BRAZIER.z - 5) && s.ground && s.z > C.FINISH_Z + 20) { s.mode = 'done'; s.vx = s.vy = s.vz = 0; s.events.push({ type: 'done' }); }
  if (finished && s.z > C.END_Z - 6) { s.vx *= 0.9; s.vz *= 0.9; }
}

function land(s, vn) {
  const hv = Math.hypot(s.vx, s.vz);
  const va = Math.atan2(s.vx, s.vz);
  let diff = wrap(s.yaw - va);
  let ok = true, sw = false;
  if (Math.abs(diff) > Math.PI - 0.8) { s.yaw = wrap(s.yaw + Math.PI); diff = wrap(s.yaw - va); sw = true; }
  else if (Math.abs(diff) > 0.8 && hv > 5) ok = false;
  if (s.wipeT > 0) return;
  if (!ok) { wipe(s, 'landing'); return; }
  s.yaw = wrap(s.yaw - diff * 0.7);
  const spins = Math.round(Math.abs(s.spin) / Math.PI) * 180;
  let pts = 0, name = '';
  if (spins >= 180) { pts += spins * 1.4; name = String(spins); }
  if (s.grabT > 0.25) { pts += 40 + s.grabT * 200; name = name ? name + ' Grab' : 'Grab'; }
  if (s.airT > 0.9) { pts += (s.airT - 0.9) * 160; if (!name) name = 'Big Air'; }
  if (pts > 0 && s.tick > 360) {
    pts = Math.round(pts * s.mult);
    s.score += pts; s.bestTrick = Math.max(s.bestTrick, pts);
    s.events.push({ type: 'trick', name, pts, sw });
  }
  s.events.push({ type: 'land', vn, air: s.airT });
}

export function start(s) { if (s.mode === 'ready') { s.mode = 'run'; s.events.push({ type: 'go' }); } }
