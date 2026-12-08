// ui.js — small helpers that build the control panel (sliders, color pickers, checkboxes,
// dropdowns, buttons) and bind each one to a value in a state object.

const liveSelects = []; // dropdowns whose option list can change (when the user uploads a texture)

function h(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else node.setAttribute(k, v);
  }
  for (const kid of kids) node.append(kid);
  return node;
}
export { h };

const toHex = (c) => '#' + c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('');
const fromHex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255);

/** A collapsible group of controls. Returns the element to put controls in. */
export function group(parent, title, open = false) {
  const body = h('div', { class: 'group-body' });
  const box = h('details', { class: 'group' }, h('summary', { text: title }), body);
  if (open) box.open = true;
  parent.append(box);
  return body;
}

const liveSliders = [];
/** Re-read every slider's value (used when something else changes a setting, like switching model). */
export function refreshSliders() { liveSliders.forEach((sync) => sync()); }

export function addSlider(parent, { label, min, max, step, get, set, unit = '' }) {
  const out = h('span', { class: 'value' });
  const input = h('input', { type: 'range', min, max, step });
  const show = () => { out.textContent = (+get()).toFixed(step < 1 ? 2 : 0) + unit; };
  input.value = get();
  show();
  input.addEventListener('input', () => { set(parseFloat(input.value)); show(); });
  liveSliders.push(() => { input.value = get(); show(); });   // so refreshSliders() can follow outside changes
  parent.append(h('label', { class: 'row' }, h('span', { class: 'name', text: label }), input, out));
}

export function addColor(parent, { label, get, set }) {
  const input = h('input', { type: 'color' });
  input.value = toHex(get());
  input.addEventListener('input', () => set(fromHex(input.value)));
  parent.append(h('label', { class: 'row' }, h('span', { class: 'name', text: label }), input));
}

export function addCheck(parent, { label, get, set }) {
  const input = h('input', { type: 'checkbox' });
  input.checked = !!get();
  input.addEventListener('change', () => set(input.checked));
  parent.append(h('label', { class: 'row check' }, input, h('span', { class: 'name', text: label })));
}

/** options: array of [value, label], or a function returning one (rebuilt by refreshSelects). */
export function addSelect(parent, { label, options, get, set }) {
  const select = h('select');
  const rebuild = () => {
    select.textContent = '';
    for (const [value, text] of (typeof options === 'function' ? options() : options)) {
      select.append(h('option', { value, text }));
    }
    select.value = get();
  };
  rebuild();
  select.addEventListener('change', () => set(select.value));
  if (typeof options === 'function') liveSelects.push(rebuild);
  parent.append(h('label', { class: 'row stack' }, h('span', { class: 'name', text: label }), select));
  return select;
}

export function addButton(parent, { label, onClick, cls = '' }) {
  const b = h('button', { type: 'button', text: label, class: cls });
  b.addEventListener('click', onClick);
  parent.append(b);
  return b;
}

/** A "choose an image file" button. onFile receives the chosen File. */
export function addFile(parent, { label, onFile }) {
  const input = h('input', { type: 'file', accept: 'image/*', hidden: '' });
  input.addEventListener('change', () => { if (input.files[0]) onFile(input.files[0]); input.value = ''; });
  const b = h('button', { type: 'button', text: label });
  b.addEventListener('click', () => input.click());
  parent.append(b, input);
}

export function addNote(parent, text, cls = 'note') {
  const p = h('p', { class: cls, text });
  parent.append(p);
  return p;
}

export function refreshSelects() { liveSelects.forEach((rebuild) => rebuild()); }

/** Build a control from an EFFECTS parameter spec, bound to obj[spec.key]. */
export function addParam(parent, spec, obj, onChange = () => {}) {
  const set = (v) => { obj[spec.key] = v; onChange(spec, v); };
  const get = () => obj[spec.key];
  if (spec.type === 'range') addSlider(parent, { label: spec.label, min: spec.min, max: spec.max, step: spec.step, get, set });
  else if (spec.type === 'color') addColor(parent, { label: spec.label, get, set });
  else if (spec.type === 'select') addSelect(parent, { label: spec.label, options: spec.options, get, set });
}
