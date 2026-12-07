// Race rules and the evening's three events. Advances only through step(), one DT at a time.
import { DT, Ship, placeOnGrid, stepShip, collideShips, updateDraft } from './sim.js';
import { makeAi, aiControl } from './ai.js';
import { makeRng } from './rng.js';
import { padsFor } from './track.js';
import { held, pressed, readPlayer, resetSteer } from './input.js';

export const EVENTS = [
  { id: 'sighting', name: 'Sighting Laps', sub: 'Golden hour. The track is yours. Two laps inside 2:30 to qualify.', laps: 2, rivals: 0, target: 150 },
  { id: 'heat', name: 'The Heat', sub: 'Dusk. Five rivals, three laps. Finish in the top three.', laps: 3, rivals: 5, need: 3, power: [0.9, 0.915, 0.93, 0.945, 0.96] },
  { id: 'pour', name: 'The Pour', sub: 'Night. The foundry is pouring. Three laps for the Cinder Cup.', laps: 3, rivals: 5, need: 6, power: [0.93, 0.945, 0.96, 0.975, 0.99] },
];
export const RIVALS = [
  { name: 'Brask', color: 0x3fa7ff }, { name: 'Odalys', color: 0xd94dff }, { name: 'Tumm', color: 0x54e08a },
  { name: 'Verity Kohl', color: 0xf2e24a }, { name: 'The Smelter', color: 0xff4a4a },
];
export const COUNTDOWN = 3.6;

export class Game {
  constructor(track, seed = 20261207) {
    this.track = track; this.pads = padsFor(track); this.seed = seed;
    this.player = new Ship(0, true); this.player.name = 'You'; this.player.color = 0xff8a2a;
    this.rivals = RIVALS.map((r, k) => { const s = new Ship(k + 1, false); s.name = r.name; s.color = r.color; return s; });
    this.ships = [this.player];
    this.state = 'title'; this.paused = false; this.muted = false;
    this.eventIndex = 0; this.time = 0; this.clock = 0; this.steps = 0; this.stateT = 0;
    this.events = []; this.order = [this.player]; this.result = null; this.results = [];
    this.best = { lap: null };
    this.setupEvent(0, true);
  }
  get event() { return EVENTS[this.eventIndex]; }

  setupEvent(index, forTitle = false) {
    const ev = EVENTS[index]; this.eventIndex = index;
    const rng = makeRng(this.seed + index * 7919);
    this.ships = [this.player];
    for (let k = 0; k < ev.rivals; k++) {
      const s = this.rivals[k];
      s.power = ev.power[k];
      s.ai = makeAi(rng, 0.9 + 0.025 * k, rng.range(-3, 3));
      this.ships.push(s);
    }
    // player starts at the back of the grid
    const n = this.ships.length;
    this.ships.forEach((s) => {
      const slot = s.isPlayer ? n - 1 : n - 2 - (s.id - 1);
      placeOnGrid(s, this.track, slot);
    });
    this.player.power = 1;
    resetSteer();
    this.time = -COUNTDOWN; this.stateT = 0; this.result = null; this.finishT = 0;
    this.order = this.ships.slice(); this.lastBeep = 4;
    if (!forTitle) { this.state = 'intro'; this.events.push({ t: 'eventStart', event: ev }); }
  }

  // Menu keys. These arrive as real key presses through input.js.
  handlePresses() {
    while (pressed.length) {
      const k = pressed.shift();
      if (k === 'mute') { this.muted = !this.muted; this.events.push({ t: 'mute', on: this.muted }); continue; }
      if (this.paused) { if (k === 'pause' || k === 'ok') this.paused = false; else if (k === 'restart') { this.paused = false; this.setupEvent(this.eventIndex); } continue; }
      if (this.state === 'title' && k === 'ok') { this.setupEvent(0); }
      else if (this.state === 'intro' && k === 'ok' && this.stateT > 0.4) { this.state = 'race'; this.stateT = 0; this.events.push({ t: 'countdown' }); }
      else if (this.state === 'race') {
        if (k === 'pause') this.paused = true;
        else if (k === 'restart') this.setupEvent(this.eventIndex);
      } else if (this.state === 'result' && this.stateT > 0.8) {
        if (k === 'ok') {
          if (!this.result.passed) this.setupEvent(this.eventIndex);
          else if (this.eventIndex < EVENTS.length - 1) this.setupEvent(this.eventIndex + 1);
          else { this.state = 'ending'; this.stateT = 0; this.events.push({ t: 'ending' }); }
        } else if (k === 'restart') this.setupEvent(this.eventIndex);
      } else if (this.state === 'ending' && k === 'ok' && this.stateT > 6) {
        this.results = []; this.state = 'title'; this.setupEvent(0, true); this.events.push({ t: 'title' });
      }
    }
  }

  step() {
    this.handlePresses();
    this.steps++;
    if (this.paused) return;
    const dt = DT, track = this.track, ev = this.events;
    this.stateT += dt; this.clock += dt;

    if (this.state === 'title' || this.state === 'intro') {
      // ships hover on the grid
      for (const s of this.ships) { s.input.throttle = 0; s.input.steer = 0; s.input.brake = 1; s.input.drift = false; s.input.boost = false; stepShip(s, track, this.pads, 0, dt, []); }
      return;
    }

    const racing = this.state === 'race' || this.state === 'result' || this.state === 'ending';
    if (!racing) return;
    this.time += dt;
    const live = this.time >= 0;
    if (!live) {
      const b = Math.ceil(-this.time);
      if (b !== this.lastBeep && b <= 3) { this.lastBeep = b; ev.push({ t: 'beep', n: b }); }
    } else if (this.lastBeep !== 0) { this.lastBeep = 0; ev.push({ t: 'go' }); }

    for (const s of this.ships) {
      const inp = s.input;
      if (s.isPlayer && !s.finished && this.state === 'race') readPlayer(inp, dt);
      else if (s.isPlayer) this.autopilot(s);
      else {
        aiControl(s, track, this.time);
        // a light elastic band keeps the pack near the player
        let gap = s.progress(track) - this.player.progress(track);
        const band = Math.max(-1, Math.min(1, gap / 120));
        s.band = 1 - 0.035 * band;
      }
      if (!live) { inp.throttle = 0; inp.brake = 1; inp.boost = false; inp.drift = false; inp.steer = 0; }
      const p0 = s.power;
      if (!s.isPlayer) s.power = p0 * (s.band || 1);
      stepShip(s, track, this.pads, this.time, dt, ev);
      s.power = p0;
      if (!s.finished && s.lap >= this.event.laps) {
        s.finished = true; s.finishTime = this.time;
        ev.push({ t: 'finish', ship: s });
      }
    }
    collideShips(this.ships, ev);
    updateDraft(this.ships, track, dt);

    // running order
    this.order = this.ships.slice().sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      return b.progress(track) - a.progress(track);
    });
    this.order.forEach((s, k) => { s.place = k + 1; });

    if (this.state === 'race' && this.player.finished) {
      this.finishT += dt;
      if (this.finishT > 3.2) this.finishEvent();
    }
  }

  // After the flag the player's ship drives itself round.
  autopilot(s) {
    if (!s.ai) s.ai = makeAi(makeRng(1), 0.8, 0);
    aiControl(s, this.track, this.time);
    s.input.boost = false;
    if (this.state === 'ending') s.input.throttle = s.vf < 46 ? 0.8 : 0; else s.input.throttle = s.vf < 60 ? 1 : 0;
  }

  finishEvent() {
    const e = this.event, p = this.player;
    const total = p.finishTime, bestLap = Math.min(...p.lapTimes);
    let passed, line;
    if (e.id === 'sighting') { passed = total <= e.target; line = passed ? 'Qualified' : 'Too slow to qualify'; }
    else { passed = p.place <= e.need; line = ordinal(p.place) + ' place'; }
    this.result = { event: e, passed, line, place: p.place, total, bestLap, laps: p.lapTimes.slice(), field: this.ships.length };
    if (passed) this.results[this.eventIndex] = this.result;
    this.state = 'result'; this.stateT = 0;
    this.events.push({ t: 'result', result: this.result });
  }
}

export function ordinal(n) { return n + (['th', 'st', 'nd', 'rd'][n % 10 > 3 || (n % 100 > 10 && n % 100 < 14) ? 0 : n % 10]); }
export function fmtTime(t) {
  if (t == null || !isFinite(t)) return '-:--.--';
  const m = Math.floor(t / 60), s = t - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2);
}
export { held };
