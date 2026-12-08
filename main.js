// main.js — Project 3: Graphics-BLINK.
//
// Startup loads the shaders, models and textures, builds the four level panels, and
// runs the render loop. Each level has its own settings "state" (config.js); every frame
// render() picks the state to draw, then drawWith() sends it to the active fragment shader.

import { parseOBJ } from './obj-loader.js';
import {
  loadText, loadImage, showError, getWebGL2Context, resizeCanvasToDisplaySize,
  createProgram, createAttributeBuffer, createTexture, OrbitCamera,
} from './helpers.js';
import { MODELS, EFFECTS, LEVEL3_EFFECTS, defaultState } from './config.js';
import { makeProceduralTextures } from './textures.js';
import { Show, SCENES, BPM } from './show.js';
import { Music } from './audio.js';
import {
  h, group, addSlider, addColor, addCheck, addSelect, addButton, addFile, addNote, addParam, refreshSelects, refreshSliders,
} from './ui.js';

const { mat3, mat4, vec3 } = glMatrix;

// Attribute locations: must match layout(location = N) in shaders/basic.vert.
const ATTRIB = { position: 0, normal: 1, texCoord: 2, bary: 3, ids: 4, group: 5 };

const BACKGROUND_COLOR = [0.05, 0.05, 0.07, 1.0];
const FIELD_OF_VIEW = (45 * Math.PI) / 180;
const TIME_WRAP_SECONDS = 1000;
const FRAGMENT_HEADER = '#version 300 es\nprecision highp float;\n';

// -----------------------------------------------------------------------------
// Shared state
// -----------------------------------------------------------------------------
let gl, canvas, camera;
let programs = {};                 // effect name -> compiled program
let currentProgram = null;
const uniformCache = new Map();    // program -> { uniformName: location }
let model = null;                  // { vao, buffers, count, groupBuffer, cpu }
let currentModelName = 'airplane';
let latestLoadId = 0;

const TEXTURES = {};               // name -> { label, source, glTexture }

let level = 1;
const states = { 1: defaultState(), 2: defaultState(), 3: defaultState(), 4: defaultState() };
states[3].fx.type = 'wire';

let show;                          // Level 4 controller
let music = null;
let pointer = { x: null, y: null, down: false, moved: 0, startX: 0, startY: 0 };

main().catch(showError);

async function main() {
  canvas = document.getElementById('canvas');
  gl = getWebGL2Context(canvas);
  gl.enable(gl.DEPTH_TEST);

  // Step 1: load the shared vertex shader, the common GLSL, and every fragment shader.
  const names = Object.keys(EFFECTS);
  const [vertexSource, commonSource, ...bodies] = await Promise.all([
    loadText('shaders/basic.vert'),
    loadText('shaders/common.glsl'),
    ...names.map((n) => loadText(EFFECTS[n].frag)),
  ]);
  // All programs are compiled once, now. Switching effects later is just gl.useProgram().
  names.forEach((name, i) => {
    programs[name] = createProgram(gl, vertexSource, FRAGMENT_HEADER + commonSource + '\n' + bodies[i]);
  });

  // Step 2: textures (two images from files + procedural canvases).
  for (const [name, t] of Object.entries(makeProceduralTextures())) registerTexture(name, t.label, t.source);

  camera = new OrbitCamera(canvas);
  show = new Show(states[4]);

  await loadModel('airplane');
  buildUI();
  attachCanvasEvents();
  attachKeys();

  window.blink = { camera, states, show, setLevel };   // handy for debugging in the console
  requestAnimationFrame(render);
}

// -----------------------------------------------------------------------------
// Textures
// -----------------------------------------------------------------------------
function registerTexture(name, label, source) {
  if (TEXTURES[name] && TEXTURES[name].glTexture) gl.deleteTexture(TEXTURES[name].glTexture);
  TEXTURES[name] = { label, source, glTexture: null };
}

/** The GL texture for a name; 'auto' means the model's own texture. Created on first use. */
function glTextureFor(name) {
  if (name === 'auto') name = MODELS[currentModelName].defaultTexture;
  const t = TEXTURES[name] || TEXTURES.plasma;
  if (!t.glTexture) t.glTexture = createTexture(gl, t.source);
  return t.glTexture;
}

const textureOptionsA = () => [['auto', "The model's own texture"], ...Object.entries(TEXTURES).map(([k, v]) => [k, v.label])];
const textureOptionsB = () => Object.entries(TEXTURES).map(([k, v]) => [k, v.label]);

function uploadTextureFile(file) {
  const url = URL.createObjectURL(file);
  loadImage(url).then((img) => {
    registerTexture('upload', `Your image: ${file.name}`, img);
    states[level].texA = 'upload';
    refreshSelects();
  }).catch(showError);
}

// -----------------------------------------------------------------------------
// Models
// -----------------------------------------------------------------------------
async function loadModel(name) {
  const loadId = ++latestLoadId;
  setStatus(`Loading ${name}…`);
  const mesh = parseOBJ(await loadText(MODELS[name].obj));
  if (loadId !== latestLoadId) return;
  const newModel = uploadModel(mesh);
  if (model) deleteModel(model);
  model = newModel;
  currentModelName = name;
  for (const s of Object.values(states)) s.material.chrome = MODELS[name].chrome || 0;   // each model starts with its own look
  refreshSliders();
  regroup();
  camera.reset();
  setStatus(`${(mesh.indices.length / 3).toLocaleString()} triangles · ${(mesh.positions.length / 3).toLocaleString()} vertices`);
}

/**
 * Level 3 effects need data that depends on the TRIANGLE (which corner is this vertex, which
 * three vertices make up the triangle), so vertices cannot be shared between triangles.
 * We "unshare" the indexed mesh: every triangle gets its own 3 vertices, with extra attributes.
 */
function uploadModel(mesh) {
  const triangles = mesh.indices.length / 3;
  const n = triangles * 3;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  const bary = new Float32Array(n * 3), ids = new Float32Array(n * 3);
  const orig = new Uint32Array(n);          // the original vertex index of each new vertex

  for (let t = 0; t < triangles; t++) {
    const corners = [mesh.indices[3 * t], mesh.indices[3 * t + 1], mesh.indices[3 * t + 2]];
    for (let k = 0; k < 3; k++) {
      const v = corners[k], i = 3 * t + k;
      pos.set(mesh.positions.subarray(3 * v, 3 * v + 3), 3 * i);
      nor.set(mesh.normals.subarray(3 * v, 3 * v + 3), 3 * i);
      uv.set(mesh.uvs.subarray(2 * v, 2 * v + 2), 2 * i);
      bary[3 * i + k] = 1;                  // (1,0,0), (0,1,0) or (0,0,1)
      ids.set(corners, 3 * i);              // all three corner ids, same on every vertex of the triangle
      orig[i] = v;
    }
  }

  let minY = Infinity, maxY = -Infinity;
  for (let i = 1; i < pos.length; i += 3) { minY = Math.min(minY, pos[i]); maxY = Math.max(maxY, pos[i]); }

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const groupBuffer = createAttributeBuffer(gl, ATTRIB.group, new Float32Array(n), 1);
  const buffers = [
    createAttributeBuffer(gl, ATTRIB.position, pos, 3),
    createAttributeBuffer(gl, ATTRIB.normal, nor, 3),
    createAttributeBuffer(gl, ATTRIB.texCoord, uv, 2),
    createAttributeBuffer(gl, ATTRIB.bary, bary, 3),
    createAttributeBuffer(gl, ATTRIB.ids, ids, 3),
    groupBuffer,
  ];
  gl.bindVertexArray(null);

  return { vao, buffers, groupBuffer, count: n, cpu: { pos, orig, minY, maxY, vertexCount: mesh.positions.length / 3 } };
}

function deleteModel(m) {
  gl.deleteVertexArray(m.vao);
  m.buffers.forEach((b) => gl.deleteBuffer(b));
}

/**
 * The per-vertex flag used by the split-light effect. It is computed on the CPU from the
 * Level 3 settings and uploaded to the aGroup buffer (only this one buffer is replaced).
 */
function regroup() {
  if (!model) return;
  const { groupMode, bands } = states[3].fx.params.split;
  const { pos, orig, minY, maxY, vertexCount } = model.cpu;
  const groups = new Float32Array(model.count);
  for (let i = 0; i < model.count; i++) {
    let t;
    if (groupMode === 'height') t = (pos[3 * i + 1] - minY) / (maxY - minY || 1);
    else if (groupMode === 'around') t = (Math.atan2(pos[3 * i], pos[3 * i + 2]) + Math.PI) / (2 * Math.PI);
    else t = orig[i] / vertexCount;
    groups[i] = Math.min(bands - 1, Math.floor(t * bands)) % 2;
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, model.groupBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, groups, gl.STATIC_DRAW);
}

function setStatus(text) {
  const el = document.getElementById('status');
  if (el) el.textContent = text;
}

// -----------------------------------------------------------------------------
// The UI: one panel per level
// -----------------------------------------------------------------------------
function buildUI() {
  // --- shared controls ---
  const modelBox = document.getElementById('model-controls');
  addSelect(modelBox, {
    label: 'Model',
    options: Object.entries(MODELS).map(([k, m]) => [k, m.label]),
    get: () => currentModelName,
    set: (v) => loadModel(v).catch(showError),
  });
  addButton(modelBox, { label: 'Reset view', onClick: () => camera.reset() });

  // --- tabs ---
  document.querySelectorAll('#tabs button').forEach((b) => {
    b.addEventListener('click', () => setLevel(parseInt(b.dataset.level, 10)));
  });

  buildLevel1(document.getElementById('panel-1'));
  buildLevel2(document.getElementById('panel-2'));
  buildLevel3(document.getElementById('panel-3'));
  buildLevel4(document.getElementById('panel-4'));
  setLevel(1);
}

function setLevel(n) {
  if (level === 4 && n !== 4 && music && music.playing) toggleMusic();
  level = n;
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', +b.dataset.level === n));
  for (let i = 1; i <= 4; i++) document.getElementById(`panel-${i}`).hidden = i !== n;
  document.getElementById('hud').hidden = n !== 4;
}

function textureGroup(parent, st, { withB = true, open = true } = {}) {
  const g = group(parent, 'Texture', open);
  addSelect(g, { label: 'Texture A', options: textureOptionsA, get: () => st.texA, set: (v) => { st.texA = v; } });
  addFile(g, { label: 'Use your own image…', onFile: uploadTextureFile });
  if (withB) {
    addSelect(g, { label: 'Texture B', options: textureOptionsB, get: () => st.texB, set: (v) => { st.texB = v; } });
    addSlider(g, { label: 'Blend A → B', min: 0, max: 1, step: 0.01, get: () => st.blend, set: (v) => { st.blend = v; } });
  }
  return g;
}

// ---- Level 1: lights, texture and material model ----
function buildLevel1(panel) {
  const st = states[1];
  addNote(panel, 'Level 1 · Light, texture and material. Blinn/Phong lighting is computed per pixel in the fragment shader: ambient + diffuse + specular from a directional light, point lights and a spotlight.');
  const g = group(panel, 'Lights', true);
  addCheck(g, { label: 'Directional light (sun)', get: () => st.light.dir.on, set: (v) => { st.light.dir.on = v; } });
  addCheck(g, { label: 'Point light (warm)', get: () => st.light.points[0].on, set: (v) => { st.light.points[0].on = v; } });
  addCheck(g, { label: 'Spotlight', get: () => st.light.spot.on, set: (v) => { st.light.spot.on = v; } });
  addCheck(g, { label: 'Make the point light circle the model', get: () => st.orbit, set: (v) => { st.orbit = v; } });
  const m = group(panel, 'Material', true);
  addSelect(m, {
    label: 'Specular model',
    options: [['blinn', 'Blinn (half vector)'], ['phong', 'Phong (reflection vector)']],
    get: () => (st.material.blinn ? 'blinn' : 'phong'),
    set: (v) => { st.material.blinn = v === 'blinn'; },
  });
  addSlider(m, { label: 'Shininess', min: 2, max: 200, step: 1, get: () => st.material.shininess, set: (v) => { st.material.shininess = v; } });
  addSlider(m, { label: 'Chrome reflection', min: 0, max: 1, step: 0.01, get: () => st.material.chrome, set: (v) => { st.material.chrome = v; } });
  textureGroup(panel, st, { withB: false });
}

// ---- Level 2: full UI for lights, material, textures ----
function buildLevel2(panel) {
  const st = states[2];
  const L = st.light;
  addNote(panel, 'Level 2 · Every light, material and texture setting is adjustable.');
  textureGroup(panel, st);
  addSlider(panel.lastChild.querySelector('.group-body'), { label: 'Texture repeat', min: 0.5, max: 6, step: 0.1, get: () => st.texScale, set: (v) => { st.texScale = v; } });
  addColor(panel.lastChild.querySelector('.group-body'), { label: 'Tint', get: () => st.tint, set: (v) => { st.tint = v; } });

  const mat = group(panel, 'Material');
  addSlider(mat, { label: 'Diffuse (matte)', min: 0, max: 1.5, step: 0.01, get: () => st.material.kd, set: (v) => { st.material.kd = v; } });
  addSlider(mat, { label: 'Specular (shiny)', min: 0, max: 2, step: 0.01, get: () => st.material.ks, set: (v) => { st.material.ks = v; } });
  addSlider(mat, { label: 'Shininess', min: 2, max: 200, step: 1, get: () => st.material.shininess, set: (v) => { st.material.shininess = v; } });
  addSlider(mat, { label: 'Chrome reflection', min: 0, max: 1, step: 0.01, get: () => st.material.chrome, set: (v) => { st.material.chrome = v; } });
  addColor(mat, { label: 'Highlight / chrome tint', get: () => st.material.specColor, set: (v) => { st.material.specColor = v; } });
  addSelect(mat, {
    label: 'Specular model', options: [['blinn', 'Blinn (half vector)'], ['phong', 'Phong (reflection vector)']],
    get: () => (st.material.blinn ? 'blinn' : 'phong'), set: (v) => { st.material.blinn = v === 'blinn'; },
  });

  const amb = group(panel, 'Ambient light');
  addSlider(amb, { label: 'Intensity', min: 0, max: 1, step: 0.01, get: () => L.ambient.intensity, set: (v) => { L.ambient.intensity = v; } });
  addColor(amb, { label: 'Color', get: () => L.ambient.color, set: (v) => { L.ambient.color = v; } });

  const dir = group(panel, 'Directional light');
  addCheck(dir, { label: 'On', get: () => L.dir.on, set: (v) => { L.dir.on = v; } });
  addSlider(dir, { label: 'Intensity', min: 0, max: 2, step: 0.01, get: () => L.dir.intensity, set: (v) => { L.dir.intensity = v; } });
  addColor(dir, { label: 'Color', get: () => L.dir.color, set: (v) => { L.dir.color = v; } });
  addSlider(dir, { label: 'Direction (°)', min: -180, max: 180, step: 1, get: () => L.dir.azimuth, set: (v) => { L.dir.azimuth = v; } });
  addSlider(dir, { label: 'Height (°)', min: -10, max: 90, step: 1, get: () => L.dir.elevation, set: (v) => { L.dir.elevation = v; } });

  L.points.forEach((p, i) => {
    const g = group(panel, `Point light ${i + 1}`);
    addCheck(g, { label: 'On', get: () => p.on, set: (v) => { p.on = v; } });
    addSlider(g, { label: 'Intensity', min: 0, max: 3, step: 0.05, get: () => p.intensity, set: (v) => { p.intensity = v; } });
    addColor(g, { label: 'Color', get: () => p.color, set: (v) => { p.color = v; } });
    ['x', 'y', 'z'].forEach((axis, k) => {
      addSlider(g, { label: `Position ${axis}`, min: -3.5, max: 3.5, step: 0.05, get: () => p.pos[k], set: (v) => { p.pos[k] = v; } });
    });
  });

  const spot = group(panel, 'Spotlight');
  addCheck(spot, { label: 'On', get: () => L.spot.on, set: (v) => { L.spot.on = v; } });
  addSlider(spot, { label: 'Intensity', min: 0, max: 5, step: 0.05, get: () => L.spot.intensity, set: (v) => { L.spot.intensity = v; } });
  addColor(spot, { label: 'Color', get: () => L.spot.color, set: (v) => { L.spot.color = v; } });
  ['x', 'y', 'z'].forEach((axis, k) => {
    addSlider(spot, { label: `Position ${axis}`, min: -3.5, max: 3.5, step: 0.05, get: () => L.spot.pos[k], set: (v) => { L.spot.pos[k] = v; } });
  });
  addSlider(spot, { label: 'Cone angle (°)', min: 5, max: 60, step: 1, get: () => L.spot.angle, set: (v) => { L.spot.angle = v; } });
  addSlider(spot, { label: 'Soft edge', min: 0.01, max: 0.4, step: 0.01, get: () => L.spot.soft, set: (v) => { L.spot.soft = v; } });

  const misc = group(panel, 'Scene');
  addSlider(misc, { label: 'Light falloff', min: 0, max: 1, step: 0.01, get: () => L.falloff, set: (v) => { L.falloff = v; } });
  addCheck(misc, { label: 'Make the point lights circle the model', get: () => st.orbit, set: (v) => { st.orbit = v; } });
}

// ---- Level 3: unusual fragment-shader effects, swapped with useProgram ----
function buildLevel3(panel) {
  const st = states[3];
  addNote(panel, 'Level 3 · Make it interesting. Each effect is its own fragment shader; choosing one swaps the program with gl.useProgram().');
  const fxBox = group(panel, 'Effect', true);
  const blurb = addNote(fxBox, '', 'note small');
  const paramsBox = h('div');

  const showParams = () => {
    const type = st.fx.type;
    blurb.textContent = EFFECTS[type].blurb;
    paramsBox.textContent = '';
    for (const spec of EFFECTS[type].params) {
      addParam(paramsBox, spec, st.fx.params[type], (s) => { if (s.regroup) regroup(); });
    }
  };
  addSelect(fxBox, {
    label: 'Choose an effect',
    options: LEVEL3_EFFECTS.map((k) => [k, EFFECTS[k].label]),
    get: () => st.fx.type,
    set: (v) => { st.fx.type = v; showParams(); },
  });
  fxBox.append(paramsBox);
  showParams();

  textureGroup(panel, st);
  const g = group(panel, 'Lights', false);
  addSlider(g, { label: 'Ambient', min: 0, max: 1, step: 0.01, get: () => st.light.ambient.intensity, set: (v) => { st.light.ambient.intensity = v; } });
  addSlider(g, { label: 'Sun intensity', min: 0, max: 2, step: 0.01, get: () => st.light.dir.intensity, set: (v) => { st.light.dir.intensity = v; } });
  addCheck(g, { label: 'Make the point light circle the model', get: () => st.orbit, set: (v) => { st.orbit = v; } });
  addCheck(g, { label: 'Spotlight', get: () => st.light.spot.on, set: (v) => { st.light.spot.on = v; } });
}

// ---- Level 4: the timed, interactive show ----
let soundButton, autoCheck;
function buildLevel4(panel) {
  addNote(panel, 'Level 4 · The light party. A beat clock at 120 BPM drives lights, colors, textures and effects across eight scenes.');
  const g = group(panel, 'Show', true);
  soundButton = addButton(g, { label: '▶ Start with music', cls: 'primary', onClick: toggleMusic });
  addCheck(g, { label: 'Move to the next scene automatically', get: () => show.auto, set: (v) => { show.auto = v; } });
  const sceneBox = h('div', { class: 'scene-grid' });
  SCENES.forEach((s, i) => {
    const b = h('button', { type: 'button', text: `${i + 1}. ${s.name}`, 'data-scene': i });
    b.addEventListener('click', () => show.jump(i));
    sceneBox.append(b);
  });
  g.append(sceneBox);
  addButton(g, { label: 'Fullscreen', onClick: () => document.getElementById('stage').requestFullscreen?.() });
  const how = group(panel, 'Interact', true);
  addNote(how, 'Move the mouse: a rainbow light follows it.\nClick the model: flash + shift every color.\nDrag: orbit · Shift/right-drag: pan · Wheel: zoom.\nKeys 1–8: jump to a scene · N: next · A: auto on/off · Space: music.', 'note small pre');
}

function toggleMusic() {
  if (!music) music = new Music(BPM, () => show.layers());
  if (music.playing) {
    music.stop();
    soundButton.textContent = '▶ Start with music';
  } else {
    const delay = music.start();
    show.restart(delay);
    soundButton.textContent = '■ Stop the music';
  }
}

// -----------------------------------------------------------------------------
// Input
// -----------------------------------------------------------------------------
function attachCanvasEvents() {
  canvas.addEventListener('pointerdown', (e) => {
    pointer.down = true; pointer.moved = 0; pointer.startX = e.clientX; pointer.startY = e.clientY;
  });
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    pointer.y = 1 - ((e.clientY - r.top) / r.height) * 2;
    if (pointer.down) pointer.moved = Math.max(pointer.moved, Math.hypot(e.clientX - pointer.startX, e.clientY - pointer.startY));
  });
  canvas.addEventListener('pointerup', () => {
    if (pointer.down && pointer.moved < 5 && level === 4) show.burst();   // a click, not a drag
    pointer.down = false;
  });
  canvas.addEventListener('pointerleave', () => { pointer.x = null; pointer.y = null; });
}

function attachKeys() {
  window.addEventListener('keydown', (e) => {
    if (level !== 4 || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    if (e.key >= '1' && e.key <= String(SCENES.length)) show.jump(parseInt(e.key, 10) - 1);
    else if (e.key === 'n' || e.key === 'N') show.next();
    else if (e.key === 'a' || e.key === 'A') { show.auto = !show.auto; }
    else if (e.key === ' ') { e.preventDefault(); toggleMusic(); }
    else return;
  });
}

// -----------------------------------------------------------------------------
// Drawing
// -----------------------------------------------------------------------------
let lastTimeMs = 0;
let hudScene = -1, hudBeat = -1;

function render(timeMs) {
  const dt = Math.min(0.1, (timeMs - lastTimeMs) / 1000);
  lastTimeMs = timeMs;

  resizeCanvasToDisplaySize(canvas);
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.clearColor(...BACKGROUND_COLOR);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  let st, time;
  if (level === 4) {
    if (!pointer.down) camera.azimuth += dt * 0.2;         // the camera drifts around the model
    const frame = show.frame({ mouseX: pointer.x, mouseY: pointer.y, cameraAzimuth: camera.azimuth });
    st = frame.state;
    time = frame.time % TIME_WRAP_SECONDS;
    updateHud(frame.hud);
  } else {
    time = (timeMs / 1000) % TIME_WRAP_SECONDS;
    st = states[level];
    if (st.orbit) st = withOrbitingLights(st, time);
  }

  if (model) drawWith(st, time);
  document.querySelectorAll('.scene-grid button').forEach((b) => b.classList.toggle('active', level === 4 && +b.dataset.scene === hudScene));
  requestAnimationFrame(render);
}

/** A copy of the state whose enabled point lights circle the model. */
function withOrbitingLights(st, time) {
  const copy = structuredClone(st);
  copy.light.points.forEach((p, i) => {
    const radius = Math.hypot(p.pos[0], p.pos[2]) || 2;
    const angle = Math.atan2(p.pos[2], p.pos[0]) + time * 0.8 + i;
    p.pos = [radius * Math.cos(angle), p.pos[1], radius * Math.sin(angle)];
  });
  return copy;
}

function updateHud(hud) {
  if (hud.index === hudScene && hud.beatInBar === hudBeat) return;
  hudScene = hud.index; hudBeat = hud.beatInBar;
  document.getElementById('hud-scene').textContent = `${hud.index + 1}. ${hud.name}`;
  document.querySelectorAll('#hud-beats span').forEach((s, i) => s.classList.toggle('on', i === hud.beatInBar));
}

function uniformLocation(name) {
  let map = uniformCache.get(currentProgram);
  if (!map) { map = {}; uniformCache.set(currentProgram, map); }
  if (!(name in map)) map[name] = gl.getUniformLocation(currentProgram, name);
  return map[name];
}
const set1f = (n, v) => gl.uniform1f(uniformLocation(n), v);
const set3f = (n, v) => gl.uniform3fv(uniformLocation(n), v);
const scaled = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

function drawWith(st, time) {
  currentProgram = programs[st.fx.type] || programs.phong;
  gl.useProgram(currentProgram);

  // --- matrices ---
  const modelMatrix = mat4.create();
  mat4.rotateY(modelMatrix, modelMatrix, st.xform.rotY + (MODELS[currentModelName].rotY || 0));   // some models need turning to face the camera
  mat4.scale(modelMatrix, modelMatrix, [st.xform.scale, st.xform.scale, st.xform.scale]);
  const aspect = canvas.width / canvas.height;
  gl.uniformMatrix4fv(uniformLocation('uModel'), false, modelMatrix);
  gl.uniformMatrix4fv(uniformLocation('uView'), false, camera.getViewMatrix());
  gl.uniformMatrix4fv(uniformLocation('uProjection'), false, mat4.perspective(mat4.create(), FIELD_OF_VIEW, aspect, 0.05, 100));
  gl.uniformMatrix3fv(uniformLocation('uNormalMatrix'), false, mat3.normalFromMat4(mat3.create(), modelMatrix));
  set1f('uTime', time);
  set3f('uCameraPos', camera.getPosition());

  // --- textures: A on unit 0, B on unit 1 ---
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, glTextureFor(st.texA));
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, glTextureFor(st.texB));
  gl.uniform1i(uniformLocation('uTexA'), 0);
  gl.uniform1i(uniformLocation('uTexB'), 1);
  set1f('uTexBlend', st.blend);
  set1f('uTexScale', st.texScale);
  set3f('uTint', st.tint);

  // --- lights ---
  const L = st.light;
  set3f('uAmbient', scaled(L.ambient.color, L.ambient.intensity));
  const az = (L.dir.azimuth * Math.PI) / 180, el = (L.dir.elevation * Math.PI) / 180;
  set3f('uDirDir', [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)]);
  set3f('uDirColor', L.dir.on ? scaled(L.dir.color, L.dir.intensity) : [0, 0, 0]);
  const pointPos = new Float32Array(9), pointColor = new Float32Array(9);
  L.points.forEach((p, i) => {
    pointPos.set(p.pos, 3 * i);
    pointColor.set(p.on ? scaled(p.color, p.intensity) : [0, 0, 0], 3 * i);
  });
  set3f('uPointPos', pointPos);
  set3f('uPointColor', pointColor);
  set1f('uFalloff', L.falloff);
  const s = L.spot;
  const spotDir = vec3.normalize(vec3.create(), vec3.subtract(vec3.create(), s.target, s.pos));
  set3f('uSpotPos', s.pos);
  set3f('uSpotDir', spotDir);
  set3f('uSpotColor', s.on ? scaled(s.color, s.intensity) : [0, 0, 0]);
  set1f('uSpotCos', Math.cos((s.angle * Math.PI) / 180));
  set1f('uSpotSoft', s.soft);

  // --- material ---
  const m = st.material;
  set1f('uKd', m.kd);
  set1f('uKs', m.ks);
  set1f('uShininess', m.shininess);
  set3f('uSpecColor', m.specColor);
  set1f('uChrome', m.chrome);
  gl.uniform1i(uniformLocation('uBlinn'), m.blinn ? 1 : 0);

  // --- the active effect's own parameters ---
  const fx = EFFECTS[st.fx.type];
  const params = st.fx.params[st.fx.type];
  for (const spec of fx.params) {
    if (!spec.uniform) continue;
    if (spec.type === 'color') set3f(spec.uniform, params[spec.key]);
    else set1f(spec.uniform, params[spec.key]);
  }
  if (fx.derive) {
    for (const [name, value] of Object.entries(fx.derive(params, time))) set3f(name, value);
  }

  // --- draw ---
  gl.bindVertexArray(model.vao);
  gl.drawArrays(gl.TRIANGLES, 0, model.count);
  gl.bindVertexArray(null);
}
