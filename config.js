// config.js — the settings model for the whole project.
//
// A "state" object holds every value the shaders need (lights, material, textures,
// effect parameters). Levels 1, 2 and 3 each own one state that their UI edits.
// Level 4 copies a base state every frame and lets the timed show change the copy.
//
// EFFECTS describes the Level 3 fragment shaders: which file, and which parameters
// (name, range, default, and the GLSL uniform it feeds). The UI is generated from it.

export const MODELS = {
  // rotY turns the model so its front faces the default camera and lights.
  // chrome is the starting value of the "Chrome reflection" material slider (0 = off, 1 = mirror).
  airplane: { obj: 'models/airplane.obj',     label: 'WWI airplane',          defaultTexture: 'livery', rotY: 3.6, chrome: 0 },
  fleur:    { obj: 'models/fleur-de-lis.obj', label: 'Chrome fleur-de-lis',   defaultTexture: 'plasma', rotY: 0.6, chrome: 1 },
};

const range = (key, label, min, max, step, value, uniform) => ({ type: 'range', key, label, min, max, step, value, uniform });
const color = (key, label, value, uniform) => ({ type: 'color', key, label, value, uniform });

export const EFFECTS = {
  phong: {
    label: 'Lit texture (Phong / Blinn)',
    frag: 'shaders/phong.frag',
    blurb: '',
    params: [],
  },
  wire: {
    label: 'Neon wireframe',
    frag: 'shaders/fx-wire.frag',
    blurb: 'The smallest barycentric weight is the distance to the nearest triangle edge, so edges can be drawn in the fragment shader.',
    params: [
      color('color', 'Edge color', [0.1, 1.0, 0.85], 'uWireColor'),
      range('width', 'Edge width (pixels)', 0.3, 5, 0.1, 1.4, 'uWireWidth'),
      range('glow', 'Glow', 0, 1.5, 0.05, 0.5, 'uWireGlow'),
      range('fill', 'Surface fill (0 = black)', 0, 1, 0.01, 0.25, 'uWireFill'),
      range('pulse', 'Pulse speed', 0, 12, 0.1, 3, 'uWirePulse'),
    ],
  },
  nearest: {
    label: 'Nearest-vertex mosaic',
    frag: 'shaders/fx-nearest.frag',
    blurb: 'Each fragment takes the color of the triangle corner with the largest barycentric weight; each vertex color comes from its index number.',
    params: [
      range('hue', 'Hue shift', 0, 1, 0.01, 0, 'uNearHue'),
      range('sat', 'Saturation', 0, 1, 0.01, 0.8, 'uNearSat'),
      range('mix', 'Blend in the texture', 0, 1, 0.01, 0, 'uNearMix'),
      range('light', 'Lighting amount', 0, 1, 0.01, 0.85, 'uNearLight'),
    ],
  },
  colorkey: {
    label: 'Black becomes color',
    frag: 'shaders/fx-colorkey.frag',
    blurb: 'Fragments that come out (nearly) black after lighting are replaced with a color you pick. Lower the ambient light to see more of it.',
    params: [
      color('color', 'Replacement color', [1.0, 0.2, 0.7], 'uKeyColor'),
      range('threshold', 'Darkness threshold', 0, 1, 0.01, 0.3, 'uKeyThreshold'),
      range('soft', 'Soft edge', 0.01, 0.6, 0.01, 0.2, 'uKeySoft'),
      range('cycle', 'Hue cycling', 0, 3, 0.05, 0, 'uKeyCycle'),
    ],
  },
  bary: {
    label: 'Barycentric zones',
    frag: 'shaders/fx-bary.frag',
    blurb: 'Edge, middle and corner ranges of each triangle\'s barycentric coordinates get different colors.',
    params: [
      color('edgeColor', 'Edge zone color', [1.0, 0.85, 0.1], 'uZoneEdgeColor'),
      color('centerColor', 'Center zone color', [0.15, 0.4, 1.0], 'uZoneCenterColor'),
      color('cornerColor', 'Corner zone color', [1.0, 0.2, 0.5], 'uZoneCornerColor'),
      range('edge', 'Edge zone width', 0, 0.33, 0.005, 0.05, 'uZoneEdge'),
      range('center', 'Center zone starts at', 0.1, 0.34, 0.005, 0.27, 'uZoneCenter'),
      range('corner', 'Corner zone starts at', 0.5, 1, 0.01, 0.85, 'uZoneCorner'),
      range('strength', 'Zone strength', 0, 1, 0.01, 0.9, 'uZoneStrength'),
    ],
  },
  split: {
    label: 'Split lights (vertex flag)',
    frag: 'shaders/fx-split.frag',
    blurb: 'A per-vertex flag attribute splits the model in two halves. One half is lit by light A, the other by light B, each with its own color and direction.',
    params: [
      color('colorA', 'Light A color', [1.0, 0.25, 0.6], 'uSplitColorA'),
      color('colorB', 'Light B color', [0.2, 0.8, 1.0], 'uSplitColorB'),
      range('azA', 'Light A direction (°)', -180, 180, 1, -50, null),
      range('azB', 'Light B direction (°)', -180, 180, 1, 130, null),
      range('el', 'Light height (°)', -20, 80, 1, 35, null),
      range('soft', 'Softness between halves', 0, 1, 0.01, 0.15, 'uSplitSoft'),
      range('spin', 'Spin the lights (°/s)', -180, 180, 1, 0, null),
      { type: 'select', key: 'groupMode', label: 'Flag assigned by', value: 'height', regroup: true,
        options: [['height', 'Height (stripes up the model)'], ['around', 'Angle around the model'], ['index', 'Vertex index blocks']] },
      { type: 'range', key: 'bands', label: 'Number of stripes', min: 1, max: 12, step: 1, value: 4, uniform: null, regroup: true },
    ],
    // Extra uniforms computed from the parameters (directions from angles).
    derive(p, time) {
      const dir = (az, el) => {
        const a = (az + p.spin * time) * Math.PI / 180, e = el * Math.PI / 180;
        return [Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)];
      };
      return { uSplitDirA: dir(p.azA, p.el), uSplitDirB: dir(p.azB, p.el) };
    },
  },
  toon: {
    label: 'Toon / cel shading',
    frag: 'shaders/fx-toon.frag',
    blurb: 'Lighting is rounded into a few flat steps with floor(), plus a rim light where the surface turns away from the camera.',
    params: [
      range('bands', 'Number of light bands', 2, 8, 1, 4, 'uToonBands'),
      range('rim', 'Rim light', 0, 2, 0.05, 0.8, 'uToonRim'),
      color('rimColor', 'Rim color', [0.5, 0.8, 1.0], 'uToonRimColor'),
    ],
  },
};

/** The effects Level 3 and the show choose between (phong is Levels 1 and 2). */
export const LEVEL3_EFFECTS = ['wire', 'nearest', 'colorkey', 'bary', 'split', 'toon'];

export function defaultEffectParams() {
  const all = {};
  for (const [name, fx] of Object.entries(EFFECTS)) {
    all[name] = {};
    for (const p of fx.params) all[name][p.key] = Array.isArray(p.value) ? [...p.value] : p.value;
  }
  return all;
}

export function defaultState() {
  return {
    texA: 'auto',          // 'auto' = the model's own texture
    texB: 'plasma',
    blend: 0,
    texScale: 1,
    tint: [1, 1, 1],
    orbit: false,          // lights circle the model by themselves
    xform: { scale: 1, rotY: 0 },
    light: {
      ambient: { intensity: 0.22, color: [0.75, 0.8, 1.0] },
      dir: { on: true, intensity: 0.9, color: [1.0, 0.96, 0.9], azimuth: 40, elevation: 45 },
      points: [
        { on: true,  intensity: 1.3, color: [1.0, 0.55, 0.25], pos: [-1.8, 1.2, 1.6] },
        { on: false, intensity: 1.3, color: [0.3, 0.55, 1.0],  pos: [1.8, 0.6, 1.6] },
        { on: false, intensity: 1.3, color: [0.9, 0.3, 1.0],   pos: [0.0, 2.0, -1.6] },
      ],
      spot: { on: false, intensity: 2.2, color: [1, 1, 1], pos: [0, 2.6, 2.2], target: [0, 0, 0], angle: 22, soft: 0.12 },
      falloff: 0.12,
    },
    material: { kd: 1.0, ks: 0.6, shininess: 48, specColor: [1, 1, 1], blinn: true, chrome: 0 },
    fx: { type: 'phong', params: defaultEffectParams() },
  };
}
