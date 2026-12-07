// Ship physics on a fixed timestep. No rendering in here.
import * as THREE from 'three';

export const DT = 1 / 120;
export const TUNE = {
  thrust: 44, vmax: 100, boostThrust: 80, boostVmax: 136,
  brake: 70, gripNormal: 7.5, gripDrift: 2.3,
  yawLow: 1.7, yawHigh: 1.02, yawDriftMul: 1.6, yawResponse: 9,
  hover: 1.3, hoverRange: 5, springK: 150, springC: 17, gravity: 36,
  radius: 1.7, heatDrain: 0.27, heatDrift: 0.11, heatPad: 0.22, heatDraft: 0.09,
  padTime: 1.3, driftMin: 0.55, driftMax: 1.8,
};

const _f = new THREE.Vector3(), _s = new THREE.Vector3(), _d = new THREE.Vector3();

export class Ship {
  constructor(id, isPlayer) {
    this.id = id; this.isPlayer = isPlayer;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.prevPos = new THREE.Vector3(); this.prevYaw = 0;
    this.yaw = 0; this.yawRate = 0;
    this.q = null;
    this.power = 1;            // thrust and top-speed multiplier (rivals differ)
    this.input = { throttle: 0, brake: 0, steer: 0, drift: false, boost: false };
    this.ai = null;
    this.reset();
  }
  reset() {
    this.vel.set(0, 0, 0); this.yawRate = 0;
    this.lap = -1; this.lapTimes = []; this.lapStart = 0; this.half = false;
    this.heat = 0.35; this.drifting = false; this.driftT = 0; this.driftDir = 0;
    this.boosting = false; this.padT = 0; this.kickT = 0;
    this.finished = false; this.finishTime = 0; this.place = 0;
    this.speed = 0; this.vf = 0; this.vs = 0; this.h = TUNE.hover; this.air = false; this.airT = 0;
    this.wallT = 0; this.scrape = 0; this.wrongT = 0; this.drafting = false; this.roll = 0; this.slip = 0;
  }
  progress(track) { return this.lap * track.N + this.q.i + this.q.f; }
}

export function placeOnGrid(ship, track, slot) {
  // Grid slots sit behind the line, two abreast.
  const row = Math.floor(slot / 2), side = slot % 2 === 0 ? -1 : 1;
  const i = track.N - 8 - row * 7 - (side > 0 ? 3 : 0);
  if (!ship.q) ship.q = track.newQuery();
  track.pointAt(i, side * 4.6, TUNE.hover, ship.pos);
  ship.yaw = track.yawAt(i);
  ship.reset();
  ship.prevPos.copy(ship.pos); ship.prevYaw = ship.yaw;
  track.query(ship.pos, track.mod(i), ship.q, true);
  ship.lastI = ship.q.i;
}

// Advance one ship by dt. `ev` collects things the presentation layer reacts to.
export function stepShip(ship, track, pads, time, dt, ev) {
  const inp = ship.input, q = ship.q, T = TUNE;
  ship.prevPos.copy(ship.pos); ship.prevYaw = ship.yaw;
  track.query(ship.pos, q.i, q);
  const U = q.U;

  // heading projected into the road plane
  _f.set(Math.cos(ship.yaw), 0, Math.sin(ship.yaw));
  _f.addScaledVector(U, -_f.dot(U)).normalize();
  _s.crossVectors(_f, U);
  let vf = ship.vel.dot(_f), vs = ship.vel.dot(_s), vn = ship.vel.dot(U);
  const grounded = q.h < T.hoverRange;

  // --- drift state
  const wantDrift = inp.drift && vf > 28 && grounded;
  if (wantDrift && !ship.drifting && Math.abs(inp.steer) > 0.25) {
    ship.drifting = true; ship.driftT = 0; ship.driftDir = Math.sign(inp.steer);
    ev.push({ t: 'driftStart', ship });
  }
  if (ship.drifting) {
    ship.driftT += dt;
    ship.heat = Math.min(1, ship.heat + T.heatDrift * dt);
    if (!wantDrift) {
      ship.drifting = false;
      if (ship.driftT > T.driftMin) {
        const k = Math.min(1, (ship.driftT - T.driftMin) / (T.driftMax - T.driftMin));
        ship.kickT = 0.45 + 0.75 * k;
        ev.push({ t: 'kick', ship, k });
      }
      ship.driftT = 0;
    }
  }

  // --- boost
  const wasBoost = ship.boosting;
  ship.boosting = inp.boost && ship.heat > 0 && (wasBoost || ship.heat > 0.08);
  if (ship.boosting) ship.heat = Math.max(0, ship.heat - T.heatDrain * dt);
  if (ship.boosting && !wasBoost) ev.push({ t: 'boost', ship });
  ship.padT = Math.max(0, ship.padT - dt);
  ship.kickT = Math.max(0, ship.kickT - dt);
  const hot = ship.boosting || ship.padT > 0 || ship.kickT > 0;
  ship.hot = hot;

  // --- thrust and drag
  const A = (hot ? T.boostThrust : T.thrust) * ship.power;
  const vmax = (hot ? T.boostVmax : T.vmax) * ship.power * (ship.drafting ? 1.04 : 1);
  const throttle = ship.finished ? 0.45 : inp.throttle;
  vf += (throttle * A - (A / vmax) * vf) * dt;
  if (inp.brake > 0 && vf > 0) vf = Math.max(0, vf - T.brake * inp.brake * dt);
  if (ship.drifting) vf -= vf * 0.16 * dt;

  // --- sideways grip
  const grip = ship.drifting ? T.gripDrift : T.gripNormal;
  vs *= Math.exp(-grip * dt * (grounded ? 1 : 0.15));

  // --- steering
  const sp = Math.min(1, Math.max(0, vf / 100));
  let rate = (T.yawLow + (T.yawHigh - T.yawLow) * sp) * Math.min(1, Math.abs(vf) / 12);
  if (ship.drifting) rate *= T.yawDriftMul;
  if (!grounded) rate *= 0.45;
  const target = inp.steer * rate;
  ship.yawRate += (target - ship.yawRate) * (1 - Math.exp(-T.yawResponse * dt));
  ship.yaw += ship.yawRate * dt;

  // --- hover spring along the road normal, gravity straight down
  if (grounded) {
    vn += (T.springK * (T.hover - q.h) - T.springC * vn) * dt + T.gravity * U.y * dt;
    if (ship.air) {
      ship.air = false;
      if (ship.airT > 0.35) ev.push({ t: 'land', ship, v: -vn, airT: ship.airT });
    }
    ship.airT = 0;
  } else { ship.air = true; ship.airT += dt; }

  ship.vel.set(0, 0, 0).addScaledVector(_f, vf).addScaledVector(_s, vs).addScaledVector(U, vn);
  ship.vel.y -= T.gravity * dt;
  ship.pos.addScaledVector(ship.vel, dt);

  // --- floor and walls, against the frame under the new position
  track.query(ship.pos, q.i, q);
  if (q.h < 0.35) {
    ship.pos.addScaledVector(q.U, 0.35 - q.h);
    const n = ship.vel.dot(q.U);
    if (n < 0) { ship.vel.addScaledVector(q.U, -n * 1.15); if (n < -6) ev.push({ t: 'bottom', ship, v: -n }); }
    q.h = 0.35;
  }
  const lim = track.halfW - T.radius;
  ship.wallT = Math.max(0, ship.wallT - dt);
  ship.scrape = Math.max(0, ship.scrape - dt * 4);
  if (Math.abs(q.lat) > lim) {
    const sg = Math.sign(q.lat);
    ship.pos.addScaledVector(q.R, -(q.lat - sg * lim));
    const vr = ship.vel.dot(q.R) * sg;
    if (vr > 0) {
      ship.vel.addScaledVector(q.R, -sg * vr * 1.35);
      const loss = Math.min(0.3, vr * 0.011);
      ship.vel.multiplyScalar(1 - loss);
      // turn the nose along the wall a little so the ship is not pinned
      const along = Math.atan2(q.T.z, q.T.x);
      let dy = along - ship.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      if (Math.abs(dy) < 1.2) ship.yaw += dy * Math.min(0.5, vr * 0.03);
      if (vr > 3 && ship.wallT <= 0) { ev.push({ t: 'wall', ship, v: vr, side: sg }); ship.wallT = 0.25; }
    }
    ship.vel.multiplyScalar(1 - 0.5 * dt);
    ship.scrape = 1; ship.scrapeSide = sg;
    q.lat = sg * lim;
  }

  // --- boost strips
  if (q.h < 3) {
    for (const p of pads) {
      let di = q.i - p.i; if (di > track.N / 2) di -= track.N; if (di < -track.N / 2) di += track.N;
      if (di >= -1 && di <= 6 && Math.abs(q.lat - p.lat) < 3.6) {
        if (ship.padT <= 0) ev.push({ t: 'pad', ship });
        ship.padT = T.padTime; ship.heat = Math.min(1, ship.heat + T.heatPad * dt * 3);
      }
    }
  }

  // --- laps
  let di = q.i - ship.lastI;
  if (di < -track.N / 2) {
    ship.lap++;
    if (ship.lap >= 1) { ship.lapTimes.push(time - ship.lapStart); ev.push({ t: 'lap', ship, time: time - ship.lapStart }); }
    ship.lapStart = time;
  } else if (di > track.N / 2) ship.lap--;
  ship.lastI = q.i;

  // --- derived values for presentation
  ship.vf = vf; ship.vs = vs; ship.h = q.h;
  ship.speed = Math.hypot(ship.vel.x, ship.vel.z);
  ship.slip = Math.atan2(vs, Math.max(10, Math.abs(vf)));
  const ty = Math.atan2(q.T.z, q.T.x);
  let he = ship.yaw - ty; he = Math.atan2(Math.sin(he), Math.cos(he));
  ship.headErr = he;
  ship.wrongT = Math.abs(he) > 2.0 && vf > 8 ? ship.wrongT + dt : 0;
}

// Ships push each other apart; nobody is destroyed.
export function collideShips(ships, ev) {
  const min = TUNE.radius * 2.1;
  for (let a = 0; a < ships.length; a++) for (let b = a + 1; b < ships.length; b++) {
    const A = ships[a], B = ships[b];
    _d.subVectors(B.pos, A.pos); _d.y = 0;
    const d = _d.length();
    if (d < min && d > 1e-4) {
      _d.multiplyScalar(1 / d);
      const push = (min - d) * 0.5;
      A.pos.addScaledVector(_d, -push); B.pos.addScaledVector(_d, push);
      const rel = B.vel.dot(_d) - A.vel.dot(_d);
      if (rel < 0) {
        A.vel.addScaledVector(_d, rel * 0.6); B.vel.addScaledVector(_d, -rel * 0.6);
        if (rel < -4 && (A.isPlayer || B.isPlayer)) ev.push({ t: 'bump', ship: A.isPlayer ? A : B, v: -rel });
      }
    }
  }
}

// Slipstream: tucked in behind another ship.
export function updateDraft(ships, track, dt) {
  for (const s of ships) {
    s.drafting = false;
    for (const o of ships) {
      if (o === s) continue;
      let gap = (o.q.i + o.q.f) - (s.q.i + s.q.f);
      if (gap < -track.N / 2) gap += track.N;
      gap *= track.ds;
      if (gap > 4 && gap < 42 && Math.abs(o.q.lat - s.q.lat) < 3.2 && s.vf > 50) { s.drafting = true; break; }
    }
    if (s.drafting) s.heat = Math.min(1, s.heat + TUNE.heatDraft * dt);
  }
}
