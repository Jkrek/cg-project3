// audio.js — a tiny synthesizer built with the Web Audio API.
// No audio files: every drum hit and note is generated live in the browser, so the
// music is exactly in sync with the beat clock that drives the light show (show.js).
//
// The beat grid: 120 BPM, 16th-note steps. 4 bars of 16 steps make one 16-beat scene.

const A_MINOR_CHORDS = [
  { root: 55.0,   arp: [0, 3, 7, 12] },  // Am
  { root: 43.65,  arp: [0, 4, 7, 12] },  // F
  { root: 65.41,  arp: [0, 4, 7, 12] },  // C
  { root: 49.0,   arp: [0, 4, 7, 11] },  // G
];
const semis = (root, n) => root * Math.pow(2, n / 12);

export class Music {
  /**
   * @param {number} bpm
   * @param {() => string[]} layersFor  returns the active layers for the current scene:
   *        any of 'kick','bass','hat','clap','arp','pad','crash'
   */
  constructor(bpm, layersFor) {
    this.bpm = bpm;
    this.layersFor = layersFor;
    this.ctx = null;
    this.timer = null;
  }

  get playing() { return this.ctx !== null; }

  /** Starts the music. Returns how many ms from now beat 0 will sound (so visuals can line up). */
  start() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return 0;
    this.ctx = new AudioCtx();
    const ctx = this.ctx;

    this.master = ctx.createGain();
    this.master.gain.value = 0.7;
    const comp = ctx.createDynamicsCompressor();
    this.master.connect(comp);
    comp.connect(ctx.destination);

    // one second of white noise, reused for snares and hats
    const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.noise = buf;

    const lead = 0.12;
    this.step = 0;
    this.nextTime = ctx.currentTime + lead;
    this.timer = setInterval(() => this._schedule(), 25);
    return lead * 1000;
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
    if (this.ctx) this.ctx.close();
    this.ctx = null;
  }

  _schedule() {
    const stepSeconds = 60 / this.bpm / 4;
    while (this.nextTime < this.ctx.currentTime + 0.2) {
      this._playStep(this.step, this.nextTime);
      this.nextTime += stepSeconds;
      this.step++;
    }
  }

  _playStep(step, t) {
    const layers = this.layersFor();
    const s = step % 16;                 // step inside the bar
    const bar = Math.floor(step / 16);
    const chord = A_MINOR_CHORDS[bar % 4];

    if (layers.includes('kick') && s % 4 === 0) this._kick(t);
    if (layers.includes('clap') && (s === 4 || s === 12)) this._clap(t);
    if (layers.includes('hat') && s % 2 === 0) this._hat(t, s % 4 === 2 ? 0.16 : 0.06);
    if (layers.includes('bass') && (s % 4 === 2 || s === 0 || s === 7 || s === 11)) {
      this._bass(t, s % 4 === 2 ? chord.root : chord.root * 2, 0.22);
    }
    if (layers.includes('arp')) {
      const n = chord.arp[s % 4];
      this._pluck(t, semis(chord.root * 8, n + (s >= 8 ? 12 : 0)), 0.14);
    }
    if (layers.includes('pad') && s === 0) this._pad(t, chord, 60 / this.bpm * 4);
    if (layers.includes('crash') && s === 0 && bar % 4 === 0) this._crash(t);
  }

  _env(gainNode, t, peak, attack, decay) {
    const g = gainNode.gain;
    g.setValueAtTime(0.0001, t);
    g.exponentialRampToValueAtTime(peak, t + attack);
    g.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  _kick(t) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(160, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    this._env(g, t, 1.0, 0.004, 0.28);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + 0.35);
  }

  _noiseHit(t, type, freq, peak, decay) {
    const src = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    src.buffer = this.noise;
    f.type = type; f.frequency.value = freq;
    this._env(g, t, peak, 0.002, decay);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t, Math.random() * 0.5); src.stop(t + decay + 0.05);
  }

  _clap(t) { this._noiseHit(t, 'bandpass', 1800, 0.5, 0.16); }
  _hat(t, v) { this._noiseHit(t, 'highpass', 7500, v, 0.05); }
  _crash(t) { this._noiseHit(t, 'highpass', 5000, 0.35, 1.2); }

  _bass(t, freq, dur) {
    const o = this.ctx.createOscillator(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    o.type = 'sawtooth'; o.frequency.value = freq;
    f.type = 'lowpass';
    f.frequency.setValueAtTime(900, t);
    f.frequency.exponentialRampToValueAtTime(180, t + dur);
    this._env(g, t, 0.45, 0.01, dur);
    o.connect(f); f.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  _pluck(t, freq, dur) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'square'; o.frequency.value = freq;
    this._env(g, t, 0.07, 0.004, dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  _pad(t, chord, dur) {
    for (const n of [0, 7, 12, 16]) {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'triangle'; o.frequency.value = semis(chord.root * 4, n);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.06, t + dur * 0.4);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(this.master);
      o.start(t); o.stop(t + dur + 0.05);
    }
  }
}
