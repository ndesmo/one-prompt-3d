// All sound is synthesised in the browser: wind, board on snow, landings, the lantern
// chimes (which climb a scale with your streak) and a slow pad that brightens with the dawn.

const SCALE = [0, 2, 4, 7, 9]; // major pentatonic
const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);
const CHORDS = [[50, 57, 62, 66], [47, 54, 59, 62], [43, 50, 55, 59], [45, 52, 57, 61]]; // D, Bm, G, A (add colour)

export class GameAudio {
  constructor() { this.ctx = null; this.muted = false; this.t = 0; this.chordI = 0; this.nextChord = 0; }
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain(); this.master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp).connect(ctx.destination);
    // reverb from a generated impulse
    const len = ctx.sampleRate * 2.8, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    let seed = 12345; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = rnd() * Math.pow(1 - i / len, 2.6); }
    this.rev = ctx.createConvolver(); this.rev.buffer = ir;
    const rg = ctx.createGain(); rg.gain.value = 0.5; this.rev.connect(rg).connect(this.master);
    // shared noise
    const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = rnd();
    this.noise = nb;
    const loop = (type, f, q) => {
      const src = ctx.createBufferSource(); src.buffer = nb; src.loop = true;
      const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(fl).connect(g).connect(this.master); src.start();
      return { fl, g };
    };
    this.wind = loop('bandpass', 500, 0.6);
    this.slide = loop('bandpass', 1800, 0.8);
    this.carve = loop('highpass', 3200, 0.5);
    // pad
    this.padG = ctx.createGain(); this.padG.gain.value = 0;
    this.padF = ctx.createBiquadFilter(); this.padF.type = 'lowpass'; this.padF.frequency.value = 500;
    this.padF.connect(this.padG); this.padG.connect(this.master); this.padG.connect(this.rev);
    this.nextChord = ctx.currentTime + 0.1;
  }
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : 0.9; }
  padChord(when, bright) {
    const ctx = this.ctx, ch = CHORDS[this.chordI++ % CHORDS.length], dur = 13;
    ch.forEach((m, k) => {
      for (const det of [-5, 6]) {
        const o = ctx.createOscillator(); o.type = k === 0 ? 'triangle' : 'sawtooth'; o.frequency.value = midi(m); o.detune.value = det + k * 2;
        const g = ctx.createGain(); g.gain.setValueAtTime(0, when);
        g.gain.linearRampToValueAtTime(0.028, when + 4.5); g.gain.setValueAtTime(0.028, when + dur - 5); g.gain.linearRampToValueAtTime(0, when + dur + 2);
        o.connect(g).connect(this.padF); o.start(when); o.stop(when + dur + 2.2);
      }
    });
    this.padF.frequency.linearRampToValueAtTime(380 + bright * 1500, when + 6);
    this.nextChord = when + dur - 2.5;
  }
  bell(m, vol = 0.2, when = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + when, f = midi(m);
    [[1, 1], [2.01, 0.45], [3.02, 0.2], [4.2, 0.1]].forEach(([r, a]) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * r;
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * a, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2 / r);
      o.connect(g); g.connect(this.master); g.connect(this.rev); o.start(t); o.stop(t + 2.4);
    });
  }
  thump(power, bright = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(110 + bright * 60, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.18);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.55 * power, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.35);
    this.burst(0.35 * power, 1400, 0.25);
  }
  burst(vol, freq, dur) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(freq * 0.4, t + dur); f.Q.value = 0.7;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(this.master); s.start(t, (t * 7.3) % 1.5); s.stop(t + dur + 0.05);
  }
  lantern(streak) {
    const step = Math.min(streak - 1, 14), oct = Math.floor(step / 5);
    this.bell(74 + SCALE[step % 5] + oct * 12, 0.17);
  }
  trick(big) { [74, 78, 81, big ? 86 : 83].forEach((m, i) => this.bell(m, 0.12, i * 0.07)); }
  finish() { [62, 66, 69, 74, 78, 81, 86].forEach((m, i) => this.bell(m, 0.16, i * 0.16)); }
  // called every frame with the live state
  update(dt, st) {
    if (!this.ctx) return;
    const ctx = this.ctx, now = ctx.currentTime, k = 0.08;
    const sp = st.speed, live = st.live ? 1 : 0;
    this.wind.g.gain.setTargetAtTime((0.02 + Math.min(1, sp / 30) ** 1.6 * (st.ground ? 0.16 : 0.26)) * (0.4 + 0.6 * live), now, k);
    this.wind.fl.frequency.setTargetAtTime(280 + sp * 34, now, k);
    this.slide.g.gain.setTargetAtTime(st.ground ? Math.min(1, sp / 22) * 0.1 * live : 0, now, 0.03);
    this.slide.fl.frequency.setTargetAtTime(900 + sp * 55, now, k);
    this.carve.g.gain.setTargetAtTime(st.ground ? Math.min(1.2, st.spray) * 0.13 * live : 0, now, 0.04);
    this.padG.gain.setTargetAtTime(st.title ? 0.55 : 0.85, now, 1);
    if (now > this.nextChord) this.padChord(now + 0.05, st.dawn);
  }
}
