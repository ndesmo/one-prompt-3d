// DOM overlay: numbers during a race, panels between them.
import { fmtTime, ordinal, EVENTS } from './game.js';

const $ = (id) => document.getElementById(id);
const el = { hud: $('hud'), lap: $('lap'), time: $('time'), best: $('best'), pos: $('pos'), speed: $('speed'), heat: $('heat'), msg: $('msg'), sub: $('sub'), count: $('count'), panel: $('panel'), tr: $('tr') };
let msgT = 0, subT = 0, lastPanel = '';

export function flash(text, secs = 1.6) { el.msg.textContent = text; el.msg.classList.add('show'); msgT = secs; }
export function hint(text, secs = 4) { el.sub.innerHTML = text; el.sub.classList.add('show'); subT = secs; }
export function setCount(text) { el.count.textContent = text; }

function panel(key, html) {
  if (lastPanel === key) return;
  lastPanel = key;
  if (!html) { el.panel.classList.add('hidden'); return; }
  el.panel.innerHTML = html; el.panel.classList.remove('hidden');
}

const KEYS = '<p class="keys">W / &uarr; accelerate &nbsp;&middot;&nbsp; A D / &larr; &rarr; steer &nbsp;&middot;&nbsp; SPACE airbrake drift &nbsp;&middot;&nbsp; SHIFT boost &nbsp;&middot;&nbsp; S brake &nbsp;&middot;&nbsp; R restart &nbsp;&middot;&nbsp; P pause &nbsp;&middot;&nbsp; M mute</p>';

export function updateHud(game, dt) {
  const p = game.player, e = game.event;
  if (msgT > 0) { msgT -= dt; if (msgT <= 0) el.msg.classList.remove('show'); }
  if (subT > 0) { subT -= dt; if (subT <= 0) el.sub.classList.remove('show'); }
  const racing = game.state === 'race';
  el.hud.classList.toggle('hidden', !racing);
  if (racing) {
    el.lap.textContent = Math.min(e.laps, Math.max(1, p.lap + 1)) + '/' + e.laps;
    el.time.textContent = fmtTime(Math.max(0, p.finished ? p.finishTime : game.time));
    el.best.textContent = fmtTime(p.lapTimes.length ? Math.min(...p.lapTimes) : null);
    el.tr.classList.toggle('hidden', game.ships.length < 2);
    el.pos.innerHTML = p.place + '<small>/' + game.ships.length + '</small>';
    el.speed.textContent = Math.round(p.speed * 3.6);
    el.heat.style.width = (p.heat * 100).toFixed(1) + '%';
    el.heat.classList.toggle('on', p.boosting);
    if (game.time < 0) setCount(Math.ceil(-game.time) <= 3 ? String(Math.ceil(-game.time)) : '');
    else if (game.time < 0.9) setCount('GO'); else setCount('');
  } else setCount('');

  if (game.paused) panel('pause', '<h2>Paused</h2><p class="go">P / ENTER resume &nbsp;&middot;&nbsp; R restart event</p>' + KEYS);
  else if (game.state === 'title') panel('title', '<h1>CINDER CIRCUIT</h1><p>One evening. One canyon. Three races round the old slag road.</p>' + KEYS + '<p class="go">PRESS ENTER</p>');
  else if (game.state === 'intro') panel('intro' + game.eventIndex, `<p class="keys">EVENT ${game.eventIndex + 1} OF ${EVENTS.length}</p><h2>${e.name}</h2><p>${e.sub}</p>${KEYS}<p class="go">PRESS ENTER</p>`);
  else if (game.state === 'result') {
    const r = game.result;
    let rows = '';
    if (game.ships.length > 1) rows = '<table>' + game.order.map((s, k) => `<tr class="${s.isPlayer ? 'me' : ''}"><td>${k + 1}</td><td>${s.name}</td><td>${s.finished ? fmtTime(s.finishTime) : ''}</td></tr>`).join('') + '</table>';
    const next = r.passed ? (game.eventIndex < EVENTS.length - 1 ? 'ENTER next event' : 'ENTER continue') : 'ENTER try again';
    panel('result' + game.steps0, `<p class="keys">${e.name.toUpperCase()}</p><h2>${r.line}</h2><p>Time ${fmtTime(r.total)} &nbsp;&middot;&nbsp; Best lap ${fmtTime(r.bestLap)}${e.target ? ' &nbsp;&middot;&nbsp; Target ' + fmtTime(e.target) : ''}</p>${rows}<p class="go">${next}${r.passed ? ' &nbsp;&middot;&nbsp; R race it again' : ''}</p>`);
  } else if (game.state === 'ending') {
    const rs = game.results, f = rs[2];
    const title = f && f.place === 1 ? 'Cinder Cup Champion' : 'The Pour is over';
    const lines = rs.map((r) => r ? `<tr><td>${r.event.name}</td><td>${r.line}</td><td>${fmtTime(r.total)}</td><td>best lap ${fmtTime(r.bestLap)}</td></tr>` : '').join('');
    panel('ending', `<h2>${title}</h2><p>${f ? 'You finished ' + ordinal(f.place) + ' of ' + f.field + ' in the final.' : ''}</p><table>${lines}</table><p class="keys">Cinder Circuit &middot; made by an AI in one repository, from one prompt</p><p class="go">ENTER back to the grid</p>`);
  } else panel('', '');
}
