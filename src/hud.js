// DOM heads-up display, title and ending cards.
import * as C from './course.js';
import { clamp } from './noise.js';

const $ = (id) => document.getElementById(id);
const el = { speed: $('speed'), score: $('score'), leg: $('leg'), me: $('dawnme'), sun: $('dawnsun'), gap: $('gap'), toast: $('toast'), clock: $('clock'), mult: $('mult'), lanterns: $('lanterns'), legcard: $('legcard'), fade: $('fade') };
const ROMAN = ['I', 'II', 'III', 'IV'];
export const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
let toastT = 0, legT = 0, last = {};
const set = (k, node, v) => { if (last[k] !== v) { last[k] = v; node.textContent = v; } };

export function setScreen(name) { document.body.className = name || ''; }
export function toast(name, pts, t = 1.7) {
  el.toast.children[0].textContent = name; el.toast.children[1].textContent = pts ? `+${pts}` : '';
  el.toast.classList.add('on'); toastT = t;
}
export function hint(text, t = 3.2) {
  el.toast.children[0].textContent = ''; el.toast.children[1].textContent = text;
  el.toast.classList.add('on'); toastT = t;
}
export function legCard(i) {
  const L = C.LEGS[i];
  el.legcard.children[0].textContent = `Part ${ROMAN[i]} of IV`; el.legcard.children[1].textContent = L.name; el.legcard.children[2].textContent = L.line;
  el.legcard.classList.add('on'); legT = 3.4;
}
export function flash() { el.fade.style.transition = 'none'; el.fade.style.opacity = 1; requestAnimationFrame(() => { el.fade.style.transition = 'opacity .5s'; el.fade.style.opacity = 0; }); }

export function frame(sim, dt) {
  const sp = Math.hypot(sim.vx, sim.vy, sim.vz);
  set('sp', el.speed, Math.round(sp * 3.6));
  set('sc', el.score, sim.score.toLocaleString('en'));
  set('mu', el.mult, sim.mult > 1 ? `x${sim.mult.toFixed(1)} ` : '');
  set('la', el.lanterns, `${sim.lit} lit`);
  set('lg', el.leg, C.LEGS[sim.leg].name);
  set('ck', el.clock, fmt(sim.clock));
  el.me.style.left = `${clamp(sim.z / C.FINISH_Z, 0, 1) * 100}%`;
  el.sun.style.width = `${clamp(C.sunZ(sim.clock) / C.FINISH_Z, 0, 1) * 100}%`;
  const gap = (sim.z - C.sunZ(sim.clock)) / C.DAWN_SPEED;
  const g = Math.round(Math.abs(gap));
  if (last.gap !== g || last.gs !== gap > 0) {
    last.gap = g; last.gs = gap > 0;
    el.gap.innerHTML = gap > 0 ? `<b>${g} s</b> ahead of the dawn` : `the dawn is <b>${g} s</b> ahead`;
    el.gap.className = gap > 0 ? '' : 'behind';
  }
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) el.toast.classList.remove('on'); }
  if (legT > 0) { legT -= dt; if (legT <= 0) el.legcard.classList.remove('on'); }
}

export function showEnd(sim) {
  const beat = sim.beatDawn, margin = Math.abs(Math.round((C.FINISH_Z - C.sunZ(sim.finishClock)) / C.DAWN_SPEED));
  $('endline').textContent = beat ? 'The flame reached the village before the sun.' : 'The sun reached the village first.';
  const pct = sim.lit / C.lanterns.length;
  $('stats').innerHTML = [['Time', fmt(sim.finishClock)], [beat ? 'Ahead of dawn' : 'Behind dawn', `${margin} s`], ['Lanterns', `${sim.lit}/${C.lanterns.length}`], ['Style', sim.score.toLocaleString('en')], ['Falls', sim.wipes]]
    .map(([k, v]) => `<div>${k}<b>${v}</b></div>`).join('');
  let medal = 'The fire is lit all the same. Ride again and beat the dawn.';
  if (beat) medal = pct > 0.9 && sim.wipes === 0 ? 'A perfect carrying: every hearth in the valley will remember it.' : pct > 0.7 ? 'A fine carrying. The whole trail is glowing behind you.' : 'The fire is lit. Next year, light more of the trail on the way down.';
  $('medal').textContent = medal;
  setScreen('end');
}
