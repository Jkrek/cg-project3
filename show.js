// show.js — Level 4: the timed light + color + texture show.
//
// A beat clock (120 BPM) drives everything. Each frame we COPY the base state, let the
// current scene rewrite lights / textures / effect parameters on the copy according to
// the beat, then add the interactive extras (mouse light, click flash). main.js draws
// the copy. Scenes reuse the Level 3 fragment shaders by switching `fx.type`.

import { EFFECTS, LEVEL3_EFFECTS } from './config.js';

export const BPM = 120;
export const BEATS_PER_SCENE = 16;           // 4 bars = 8 seconds

// ---- small helpers -----------------------------------------------------------
const fract = (x) => x - Math.floor(x);
const hash = (x) => fract(Math.sin(x * 12.9898) * 43758.5453);

function hsv(h, s, v) {
  h = fract(h);
  const f = (n) => { const k = (n + h * 6) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return [f(5), f(3), f(1)];
}

function setDir(st, on, color, intensity) {
  Object.assign(st.light.dir, { on, color, intensity });
}
function setPoint(st, i, on, color, intensity, pos) {
  Object.assign(st.light.points[i], { on, color, intensity });
  if (pos) st.light.points[i].pos = pos;
}
function allPointsOff(st) { for (let i = 0; i < 3; i++) st.light.points[i].on = false; }
function orbitPos(angle, radius, height) { return [radius * Math.cos(angle), height, radius * Math.sin(angle)]; }

// ---- the scenes --------------------------------------------------------------
// Each scene: name, music layers, and apply(state, c) where c is the beat context:
//   c.t seconds, c.beat total beats, c.bar bar number, c.kick / c.snare envelopes (1 -> 0),
//   c.hue global hue offset (a mouse click shifts it)

export const SCENES = [
  {
    name: 'Overture', layers: ['kick', 'bass'],
    apply(st, c) {
      st.fx.type = 'phong';
      st.light.ambient.intensity = 0.12;
      setDir(st, true, hsv(c.hue + 0.6, 0.3, 1), 0.25);
      for (let i = 0; i < 3; i++) {
        setPoint(st, i, true, hsv(c.hue + i / 3 + c.t * 0.03, 0.85, 1), 1.1 + 1.6 * c.kick,
          orbitPos(c.t * 0.7 + i * 2.094, 2.2, 0.4 + 0.9 * Math.sin(c.t * 0.5 + i)));
      }
      st.texB = 'stripes';
      st.blend = 0.5 + 0.5 * Math.sin(c.t * 0.9);
      st.material.ks = 0.9; st.material.shininess = 70;
      st.xform.scale = 1 + 0.05 * c.kick;
    },
  },
  {
    name: 'Neon grid', layers: ['kick', 'bass', 'hat'],
    apply(st, c) {
      st.fx.type = 'wire';
      const p = st.fx.params.wire;
      p.color = hsv(c.hue + c.beat * 0.06, 0.9, 1);
      p.width = 1.0 + 2.4 * c.kick;
      p.glow = 0.5 + 1.0 * c.kick;
      p.fill = c.bar % 4 === 3 ? 0.85 : 0.12;      // the last bar reveals the surface
      p.pulse = 6;
      st.light.ambient.intensity = 0.1;
      setDir(st, true, [0.6, 0.7, 1], 0.5);
      allPointsOff(st);
      setPoint(st, 0, true, hsv(c.hue + 0.5, 0.8, 1), 1.2, [0, 2.2, 1.5]);
      st.xform.rotY = c.t * 0.25;
    },
  },
  {
    name: 'Mosaic', layers: ['kick', 'bass', 'hat', 'arp'],
    apply(st, c) {
      st.fx.type = 'nearest';
      const p = st.fx.params.nearest;
      p.hue = fract(Math.floor(c.beat) * 0.137 + c.hue);   // new colors on every beat
      p.sat = 0.85;
      p.mix = c.bar % 4 === 3 ? 0.65 : 0;
      p.light = 0.8;
      st.light.ambient.intensity = 0.35;
      setDir(st, true, [1, 1, 1], 0.5);
      allPointsOff(st);
      setPoint(st, 0, true, [1, 1, 1], 1.2, orbitPos(c.t * 0.9, 2.2, 1.0));
      setPoint(st, 1, true, [1, 1, 1], 1.0, orbitPos(c.t * 0.9 + Math.PI, 2.2, -0.5));
      st.texB = 'plasma';
      st.xform.scale = 1 + 0.07 * c.kick;
    },
  },
  {
    name: 'Prism zones', layers: ['kick', 'bass', 'hat', 'clap'],
    apply(st, c) {
      st.fx.type = 'bary';
      const p = st.fx.params.bary;
      p.edgeColor = hsv(c.hue + c.beat * 0.1, 0.9, 1);
      p.centerColor = hsv(c.hue + 0.5 + c.beat * 0.1, 0.8, 1);
      p.cornerColor = hsv(c.hue + 0.25 + c.beat * 0.1, 0.9, 1);
      p.edge = 0.03 + 0.09 * c.kick;
      p.corner = 0.9 - 0.3 * c.snare;
      p.strength = 1;
      st.light.ambient.intensity = 0.4;
      setDir(st, true, [1, 1, 1], 0.9);
      allPointsOff(st);
      setPoint(st, 0, true, [1, 0.8, 0.6], 1.0, orbitPos(c.t * 0.6, 2.4, 1.2));
      st.xform.rotY = -c.t * 0.3;
    },
  },
  {
    name: 'Split-light duel', layers: ['kick', 'bass', 'hat', 'clap', 'arp'],
    apply(st, c) {
      st.fx.type = 'split';
      const p = st.fx.params.split;
      const swap = c.bar % 2 === 1;
      p.colorA = swap ? [0.2, 0.8, 1.0] : [1.0, 0.25, 0.6];
      p.colorB = swap ? [1.0, 0.25, 0.6] : [0.2, 0.8, 1.0];
      p.azA = c.t * 90; p.azB = c.t * 90 + 180; p.spin = 0;
      p.el = 30 + 25 * Math.sin(c.t);
      p.soft = 0.1 + 0.3 * c.kick;
      st.light.ambient.intensity = 0.08;
      st.xform.scale = 1 + 0.04 * c.kick;
    },
  },
  {
    name: 'Toon disco', layers: ['kick', 'bass', 'hat', 'clap', 'arp'],
    apply(st, c) {
      st.fx.type = 'toon';
      const p = st.fx.params.toon;
      p.bands = 3 + (c.bar % 3);
      p.rim = 0.8 + 1.2 * c.kick;
      p.rimColor = hsv(c.hue + c.beat * 0.1, 0.8, 1);
      st.light.ambient.intensity = 0.18 + 0.6 * c.snare;       // strobe on the snare
      setDir(st, true, hsv(c.hue + Math.floor(c.beat) * 0.12, 0.7, 1), 0.9);
      allPointsOff(st);
      setPoint(st, 0, true, [1, 1, 1], 1.0, orbitPos(c.t * 1.2, 2.2, 1.0));
      st.texA = c.bar % 2 === 1 ? 'stripes' : 'auto';
      st.xform.rotY = c.t * 0.5;
    },
  },
  {
    name: 'Void bloom', layers: ['bass', 'arp', 'pad'],
    apply(st, c) {
      st.fx.type = 'colorkey';
      const p = st.fx.params.colorkey;
      p.color = hsv(c.hue + 0.9, 0.9, 1);
      p.threshold = 0.12 + 0.1 * Math.sin(c.t * 1.3) + 0.1 * c.kick;
      p.soft = 0.25;
      p.cycle = 0.6;
      st.light.ambient.intensity = 0.03;
      setDir(st, false, [1, 1, 1], 0);
      allPointsOff(st);
      Object.assign(st.light.spot, { on: true, intensity: 2.6, color: [1, 1, 1],
        pos: orbitPos(c.t * 0.8, 2.6, 1.4 + Math.sin(c.t * 0.5)), target: [0, 0, 0], angle: 18 + 6 * c.kick });
    },
  },
  {
    name: 'Finale', layers: ['kick', 'bass', 'hat', 'clap', 'arp', 'crash'],
    apply(st, c) {
      // A different random effect with random parameters on every beat.
      const b = Math.floor(c.beat);
      const r = (k) => hash(b * 7.13 + k * 3.7);
      const type = LEVEL3_EFFECTS[Math.floor(r(1) * LEVEL3_EFFECTS.length)];
      st.fx.type = type;
      for (const spec of EFFECTS[type].params) {
        if (spec.regroup) continue;
        const v = hash(b * 3.31 + spec.key.length * 1.7 + spec.key.charCodeAt(0));
        const p = st.fx.params[type];
        if (spec.type === 'color') p[spec.key] = hsv(v, 0.9, 1);
        else if (spec.type === 'range') p[spec.key] = spec.min + v * (spec.max - spec.min);
      }
      if (type === 'split') st.fx.params.split.spin = 120;
      st.light.ambient.intensity = 0.2 + 0.5 * c.kick * (c.bar % 4 === 3 ? 1 : 0);
      setDir(st, true, hsv(r(5), 0.5, 1), 0.7);
      for (let i = 0; i < 3; i++) {
        setPoint(st, i, true, hsv(r(6 + i), 0.9, 1), 1.2 + 1.5 * c.kick, orbitPos(c.t * 1.6 + i * 2.094, 2.2, Math.sin(c.t + i)));
      }
      st.texB = ['stripes', 'checker', 'plasma', 'dots', 'grid'][Math.floor(r(9) * 5)];
      st.blend = r(10);
      st.xform.rotY = c.t * 0.8;
      st.xform.scale = 1 + 0.09 * c.kick;
    },
  },
];

// ---- the show controller -----------------------------------------------------

export class Show {
  constructor(baseState) {
    this.base = baseState;
    this.t0 = performance.now();
    this.scene = 0;
    this.sceneStartBeat = 0;
    this.auto = true;
    this.hueOffset = 0;
    this.flash = 0;
    this.lastFrame = performance.now();
  }

  /** Beat 0 happens `delayMs` from now (lets the audio engine line up with the visuals). */
  restart(delayMs = 0) {
    this.t0 = performance.now() + delayMs;
    this.scene = 0;
    this.sceneStartBeat = 0;
  }

  get time() { return Math.max(0, (performance.now() - this.t0) / 1000); }
  get beat() { return this.time * BPM / 60; }

  jump(index) {
    this.scene = ((index % SCENES.length) + SCENES.length) % SCENES.length;
    this.sceneStartBeat = this.beat;
  }
  next() { this.jump(this.scene + 1); }

  /** Click or key press: a burst of white light and a jump in the color wheel. */
  burst() { this.flash = 1; this.hueOffset = fract(this.hueOffset + 0.17); }

  /**
   * Build the state for this frame.
   * @param input {mouseX, mouseY} in -1..1, or null when the pointer is outside; cameraAzimuth in radians
   */
  frame(input) {
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    this.flash *= Math.exp(-5 * dt);

    const t = this.time;
    const beat = this.beat;
    if (this.auto && beat >= this.sceneStartBeat + BEATS_PER_SCENE) {
      this.scene = (this.scene + 1) % SCENES.length;
      this.sceneStartBeat += BEATS_PER_SCENE;
    }

    const phase = fract(beat);
    const beatInBar = beat % 4;
    const c = {
      t, beat,
      bar: Math.floor(beat / 4),
      kick: Math.exp(-phase * 6),
      snare: (beatInBar >= 1 && beatInBar < 2) || (beatInBar >= 3) ? Math.exp(-phase * 8) : 0,
      hue: this.hueOffset,
    };

    const st = structuredClone(this.base);
    SCENES[this.scene].apply(st, c);

    // interactive extras
    if (input && input.mouseX !== null) {
      const az = input.cameraAzimuth;
      const right = [Math.cos(az), 0, -Math.sin(az)];
      const toward = [Math.sin(az), 0, Math.cos(az)];
      const pos = [0, 1, 2].map((k) => right[k] * input.mouseX * 2.4 + toward[k] * 1.4 + (k === 1 ? input.mouseY * 1.8 : 0));
      setPoint(st, 2, true, hsv(t * 0.2, 0.7, 1), 1.8, pos);
    }
    st.light.ambient.intensity += 0.9 * this.flash;
    st.light.ambient.color = [1, 1, 1].map((w, i) => st.light.ambient.color[i] + (w - st.light.ambient.color[i]) * this.flash);

    return {
      state: st,
      time: t,
      hud: { name: SCENES[this.scene].name, index: this.scene, beatInBar: Math.floor(beatInBar) },
    };
  }

  layers() { return SCENES[this.scene].layers; }
}
