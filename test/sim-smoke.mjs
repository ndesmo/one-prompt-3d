// Fast headless check of the simulation alone (no browser): a simple bot rides the line.
import * as C from '../src/course.js';
import { newSim, step, start, DT } from '../src/sim.js';
const t0 = Date.now();
const s = newSim({}); start(s);
const inp = { steer: 0, tuck: false, brake: false, jump: false, grab: false };
let maxSp = 0, air = 0, lastLeg = 0;
while (s.mode !== 'done' && s.clock < 1200) {
  const sp = Math.hypot(s.vx, s.vz); maxSp = Math.max(maxSp, sp);
  const la = 14 + sp * 0.8, tx = C.lineX(s.z + la);
  const want = Math.atan2(tx - s.x, la);
  let err = want - s.yaw; err = Math.atan2(Math.sin(err), Math.cos(err));
  inp.steer = s.ground ? (err > 0.03 ? -1 : err < -0.03 ? 1 : 0) : 0;
  inp.brake = sp > 27; inp.tuck = sp < 14;
  step(s, inp);
  if (!s.ground) air++;
  for (const e of s.events) if (e.type !== 'lantern' && e.type !== 'land' ) console.log(s.clock.toFixed(1), Math.round(s.z), e.type, e.why || e.name || e.leg || '');
  s.events.length = 0;
}
console.log({ mode: s.mode, clock: s.clock.toFixed(1), finish: s.finishClock, z: Math.round(s.z), lit: s.lit, of: C.lanterns.length, wipes: s.wipes, maxSp: maxSp.toFixed(1), airPct: (air / s.tick * 100).toFixed(1), beatDawn: s.beatDawn, y0: C.baseY(0).toFixed(0), y1: C.baseY(9000).toFixed(0), ms: Date.now() - t0 });
