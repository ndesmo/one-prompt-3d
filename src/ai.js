// Rival drivers. They use the same ship and the same inputs as the player.
import { TUNE } from './sim.js';

export function makeAi(rng, skill, laneBias) {
  return { skill, lane: laneBias, wobble: rng.range(0, 6.28), boostHold: false, rng };
}

export function aiControl(ship, track, time) {
  const ai = ship.ai, q = ship.q, inp = ship.input;
  const v = Math.max(20, ship.vf);
  const lookM = 16 + v * 0.42;
  const li = q.i + q.f + lookM / track.ds;
  const idx = track.mod(Math.round(li));
  const lane = track.line[idx] + ai.lane + Math.sin(time * 0.37 + ai.wobble) * 1.2;
  const lim = track.halfW - 3.5;
  const lat = Math.max(-lim, Math.min(lim, lane));
  const P = track.P[idx], R = track.R[idx];
  const tx = P.x + R.x * lat - ship.pos.x, tz = P.z + R.z * lat - ship.pos.z;
  let err = Math.atan2(tz, tx) - ship.yaw;
  err = Math.atan2(Math.sin(err), Math.cos(err));
  inp.steer = Math.max(-1, Math.min(1, err * 2.6));

  // the tightest curvature in the next second and a bit
  let cmax = 0;
  const span = Math.round((v * 1.25) / track.ds);
  for (let k = 0; k < span; k += 3) cmax = Math.max(cmax, Math.abs(track.curv[track.mod(q.i + k)]));
  const aLat = 92 * ai.skill;
  const vt = cmax > 1e-4 ? Math.sqrt(aLat / cmax) : 999;
  inp.throttle = ship.vf < vt ? 1 : 0.2;
  inp.brake = ship.vf > vt * 1.2 ? 0.7 : 0;
  inp.drift = ship.vf > vt * 0.97 && Math.abs(inp.steer) > 0.55 && Math.abs(q.curv) > 0.006;
  if (ship.heat > 0.55 && cmax < 0.0025) ai.boostHold = true;
  if (ship.heat < 0.05 || cmax > 0.006) ai.boostHold = false;
  inp.boost = ai.boostHold;
}
