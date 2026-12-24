import {
  createElement,
  Box,
  Camera,
  ChevronDown,
  CircleHelp,
  Clapperboard,
  Eye,
  EyeOff,
  FolderOpen,
  Lock,
  LockOpen,
  Moon,
  Pause,
  Play,
  Plus,
  Repeat2,
  Scan,
  ShieldCheck,
  Shirt,
  SlidersHorizontal,
  Smile,
  StepBack,
  StepForward,
  Sun,
  Sunset,
  X,
} from 'lucide';
import { Stage } from './stage.js';
import { preview } from './preview.js';
import { collect, loadModel, loadMotion } from './imports.js';
import { snapshot } from './storage.js';
import { Subject } from './subject.js';

const $ = (id) => document.getElementById(id);
const all = (selector) => Array.from(document.querySelectorAll(selector));
const icons = {
  Box,
  Camera,
  ChevronDown,
  CircleHelp,
  Clapperboard,
  Eye,
  EyeOff,
  FolderOpen,
  LockOpen,
  Moon,
  Play,
  Plus,
  Repeat2,
  Scan,
  ShieldCheck,
  Shirt,
  SlidersHorizontal,
  Smile,
  StepBack,
  StepForward,
  Sun,
  Sunset,
  X,
};
const panes = {
  model: 'Characters',
  motion: 'Motion',
  face: 'Expressions',
  outfit: 'Outfit',
  lights: 'Lighting',
  scene: 'Scene',
  help: 'Controls',
};
// Keep raw local files for quick switching. Only the current rig uses GPU resources.
const characters = {
  mint: { name: 'Mint', release: 'jlThXlKZdLwM' },
  nitsa: { name: 'Nitsa', release: '5ovELNiyg7Dy' },
};
const savedKeys = new Set();
const requested = () => Object.hasOwn(characters, location.hash.slice(1)) ? location.hash.slice(1) : null;
let active = requested() || 'mint';
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const colors = ['#e6eceb', '#e8e7ed', '#f2dfcf', '#d4e4f5', '#24313b', '#10151c'];
let stage,
  subject,
  pane,
  playing = false,
  repeat = true,
  scrubbing = false,
  resume = false;
let library = { models: [], motions: [] },
  modelIndex = 0,
  busy = false,
  mode = 'model',
  timer,
  last = 0,
  frame = 'full';

function status(message, sticky = false) {
  clearTimeout(timer);
  $('message').textContent = message;
  $('message').hidden = !message;
  if (!sticky) timer = setTimeout(() => ($('message').hidden = true), 4800);
}
function icon(id, graphic, text) {
  const btn = $(id);
  btn.replaceChildren(createElement(graphic));
  btn.title = text;
  btn.setAttribute('aria-label', text);
}
function element(type, text) {
  const node = document.createElement(type);
  node.textContent = text;
  return node;
}
function selected(selector, match) {
  for (const b of all(selector)) {
    const active = match(b);
    b.classList.toggle('selected', active);
    b.setAttribute('aria-pressed', String(active));
  }
}
function choice(parent, text, active, handler) {
  const b = element('button', text);
  b.classList.toggle('selected', active);
  b.setAttribute('aria-pressed', String(active));
  b.onclick = handler;
  $(parent).append(b);
}
function progress(input) {
  input.style.setProperty(
    '--position',
    ((input.valueAsNumber - Number(input.min)) / (input.max - input.min)) * 100 + '%',
  );
}
function slider(parent, name, min, max, step, value, action, unit = '') {
  const label = element('label', ''),
    line = element('div', name),
    output = element('output', ''),
    input = document.createElement('input');
  input.type = 'range';
  input.setAttribute('aria-label', name);
  Object.assign(input, { min, max, step, value });
  line.append(output);
  label.className = 'slider';
  label.append(line, input);
  $(parent).append(label);
  const refresh = () => {
    progress(input);
    output.value = input.value + unit;
  };
  input.oninput = () => {
    refresh();
    action(input.valueAsNumber);
    stage.dirty = true;
  };
  refresh();
}
function resize() {
  const rect = pane ? $('inspector').getBoundingClientRect() : null;
  stage.resize(rect, document.querySelector('.chrome').hidden);
}
function toggle(next) {
  pane = next === pane ? null : next;
  for (const btn of all('[data-pane]'))
    btn.setAttribute('aria-expanded', String(btn.dataset.pane === pane));
  for (const node of all('#content > div')) node.hidden = node.id !== (pane === 'help' ? 'helpPage' : pane);
  $('inspector').hidden = !pane;
  if (pane) {
    $('title').textContent = panes[pane];
    $('content').scrollTop = 0;
  }
  resize();
}
function hideUI() {
  if (pane) toggle(null);
  const hidden = (document.querySelector('.chrome').hidden = !document.querySelector('.chrome').hidden);
  $('show').hidden = !hidden;
  resize();
}
function setTheme(hex) {
  $('color').value = hex;
  const [r, g, b] = hex
    .slice(1)
    .match(/../g)
    .map((s) => parseInt(s, 16));
  const dark = r * 0.2126 + g * 0.7152 + b * 0.0722 < 145;
  document.documentElement.classList.toggle('dark', dark);
  document.querySelector('meta[name=theme-color]').content = hex;
  icon('theme', dark ? Sun : Moon, dark ? 'Light theme' : 'Dark theme');
  stage.setBackground(hex);
  selected('#swatches button', (btn) => btn.dataset.color === hex);
}
function frameCamera(mode) {
  frame = mode;
  stage.frame(mode);
  selected('#framing button', (b) => b.dataset.frame === mode);
}
function lock() {
  const locked = stage.orbit.enabled;
  stage.orbit.enabled = !locked;
  $('stage').classList.toggle('locked', locked);
  $('lock').setAttribute('aria-pressed', String(locked));
  icon('lock', locked ? Lock : LockOpen, locked ? 'Unlock camera' : 'Lock camera');
}
function format(seconds) {
  const tenth = Math.floor(seconds * 10 + 0.0001);
  return (
    Math.floor(tenth / 600) +
    ':' +
    String(Math.floor(tenth / 10) % 60).padStart(2, '0') +
    '.' +
    (tenth % 10)
  );
}
function updateTime() {
  const { time, duration } = subject;
  if (!scrubbing) $('time').value = String(time);
  progress($('time'));
  const stamp = format(time) + ' / ' + format(duration);
  if ($('clock').value !== stamp) $('clock').value = stamp;
}
function seek(time) {
  subject.sample(time);
  updateTime();
  stage.dirty = true;
}
function play(value) {
  playing = Boolean(value && subject.duration);
  if (playing && subject.time >= subject.duration) seek(0);
  icon('play', playing ? Pause : Play, playing ? 'Pause' : 'Play');
  last = performance.now();
}
function step(by) {
  play(false);
  seek(subject.time + by / 30);
}
function filterList(id, list) {
  const field = $(id);
  const items = [...$(list).children];
  field.hidden = items.length <= 8;
  field.oninput = () => {
    const query = field.value.trim().toLowerCase();
    for (const item of items) item.hidden = !item.textContent.toLowerCase().includes(query);
  };
  field.oninput();
}
function chooseClip(index, autoplay = true) {
  subject.select(index);
  const active = subject.clips[index];
  $('clipName').textContent = active?.name || (active ? 'Clip ' + (index + 1) : 'Rest pose');
  $('time').max = subject.duration || 1;
  for (const id of ['back', 'play', 'time', 'forward', 'speed', 'loop']) $(id).disabled = !active;
  $('clips').replaceChildren();
  subject.clips.forEach((clip, i) =>
    choice('clips', clip.name || 'Clip ' + (i + 1), i === index, () => chooseClip(i)),
  );
  filterList('clipFilter', 'clips');
  $('motionHint').textContent = subject.preview
    ? 'These clips animate the studio bot.'
    : (active ? '' : 'No motion clips found. ') +
      (subject.mmd ? 'Add a matching VMD file.' : 'Add a GLB with matching rig and node names.');
  $('addMotion').hidden = !!subject.preview;
  play(autoplay);
  updateTime();
  stage.dirty = true;
}
function wardrobe() {
  $('wardrobe').replaceChildren();
  $('layers').replaceChildren();
  if (library.models.length > 1)
    library.models.forEach((entry, i) => {
      choice('wardrobe', entry.name, i === modelIndex, () => switchModel(i));
    });
  for (const name of subject.outfits.keys())
    choice('wardrobe', name, name === subject.outfit, () => {
      subject.wear(name);
      stage.dirty = true;
      wardrobe();
    });
  for (const obj of subject.accessories) {
    const label = element('label', obj.name.replace(/^Accessory[_ -]/i, ''));
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.checked = obj.visible;
    check.onchange = () => {
      obj.visible = check.checked;
      stage.dirty = true;
    };
    label.append(check);
    $('layers').append(label);
  }
  $('outfitHint').textContent = subject.preview
    ? 'Preview jackets for the studio bot.'
    : 'Add another ' + characters[active].name + ' model to switch outfits. Clothing morphs appear under Expressions.';
  $('addOutfit').hidden = !!subject.preview;
}
function expressions() {
  $('morphs').replaceChildren();
  $('noFace').hidden = !!subject.morphs.size;
  $('clearFace').hidden = !subject.morphs.size;
  for (const [name, control] of subject.morphs) {
    slider(
      'morphs',
      name,
      0,
      100,
      1,
      (control.weight ?? control.targets[0].base) * 100,
      (value) => {
        control.weight = value / 100;
        subject.sample(subject.time);
      },
      '%',
    );
  }
  filterList('faceFilter', 'morphs');
}
function stats() {
  $('stats').hidden = !!subject.preview;
  $('stats').replaceChildren();
  for (const [name, count] of Object.entries({
    Vertices: subject.vertices,
    Bones: subject.bones,
    'Face shapes': subject.morphs.size,
    Animations: subject.clips.length,
  })) {
    $('stats').append(element('dt', name), element('dd', count.toLocaleString()));
  }
}
function mount(source, collection, index, key = active, keepPanel = false) {
  const next = new Subject(source);
  try {
    stage.measure(next);
  } catch (e) {
    next.dispose();
    throw e;
  }
  if (subject) {
    stage.unmount();
    subject.dispose();
  }
  active = key;
  subject = next;
  characters[key].session = next.preview ? null : { library: collection, modelIndex: index };
  refreshCharacter();
  library = collection;
  modelIndex = index;
  $('clipFilter').value = $('faceFilter').value = '';
  stage.mount(subject);
  stage.shade($('shading').value);
  $('bones').disabled = !subject.bones;
  stage.skeleton.visible = $('bones').checked && !!subject.bones;
  $('identity').textContent = subject.name;
  $('modelNote').textContent = subject.preview
    ? 'The bot previews the controls. Open an authorized ' + characters[active].name + ' model to replace it.'
    : 'Local file · ' + subject.name;
  $('unload').hidden = $('localSave').hidden = !!subject.preview;
  $('variants').hidden = library.models.length < 2;
  $('files').replaceChildren(...library.models.map((m, i) => new Option(m.name, i)));
  $('files').selectedIndex = index;
  $('clearFace').onclick = () => {
    for (const control of subject.morphs.values()) control.weight = null;
    seek(subject.time);
    expressions();
  };
  chooseClip(0, !reduced);
  wardrobe();
  expressions();
  stats();
  if (keepPanel && pane !== 'model') toggle('model');
  if (!keepPanel && pane) toggle(null);
  resize();
  frameCamera('full');
  const warnings = [];
  if (subject.missing)
    warnings.push(subject.missing + ' missing textures. Try a ZIP with the original folders.');
  if (subject.skipped) warnings.push(subject.skipped + ' incompatible motions skipped.');
  status(warnings.join(' '));
}
async function task(work, message = 'Opening local files…') {
  if (busy) return;
  busy = true;
  status(message, true);
  try {
    await work();
  } catch (error) {
    status(error.message || 'Could not open this file.');
    $('files').selectedIndex = modelIndex;
  } finally {
    busy = false;
  }
}
function switchModel(index) {
  if (index === modelIndex) return;
  task(async () => mount(await loadModel(library.models[index], library.motions), library, index));
}
async function openFiles(files, kind) {
  if (!files.length) return;
  await task(async () => {
    const added = await collect(files, kind === 'motion');
    if (!added.models.length) {
      if (subject.preview) throw Error('Open a model before adding motion.');
      const current = subject,
        clips = [];
      for (const entry of added.motions) clips.push(...(await loadMotion(entry, current)));
      const first = current.clips.length;
      current.clips.push(...clips);
      library.motions.push(...added.motions);
      chooseClip(first);
      stats();
      status('');
      return;
    }
    const append = kind === 'outfit' && !subject.preview;
    const next = append
      ? { models: [...library.models, ...added.models], motions: [...library.motions, ...added.motions] }
      : added;
    mount(await loadModel(added.models[0], next.motions), next, append ? library.models.length : 0);
  });
}
function refreshCharacter() {
  const { name, release } = characters[active];
  $('character').textContent = name;
  $('drop').textContent = 'Open local ' + name + ' files';
  $('release').href = 'https://www.aplaybox.com/details/model/' + release;
  $('release').textContent = name + ' MMD release and terms ↗';
  $('forget').hidden = !savedKeys.has(active);
  $('save').textContent = savedKeys.has(active) ? 'Replace saved ' + name + ' files' : 'Remember on this device';
  selected('[data-character]', (b) => b.dataset.character === active);
  for (const button of all('[data-character]')) {
    const key = button.dataset.character;
    button.toggleAttribute('data-loaded', !!characters[key].session || savedKeys.has(key));
  }
}

async function switchCharacter(key, initial = false) {
  if (!initial && active === key) return;
  await task(async () => {
    let files = characters[key].session;
    if (!files && savedKeys.has(key)) files = await snapshot('get', key);
    if (files) {
      const { library: collection, modelIndex: index } = files;
      const source = await loadModel(collection.models[index], collection.motions);
      mount(source, collection, index, key, !initial);
    } else if (!initial || key !== active) {
      mount(preview(), { models: [], motions: [] }, 0, key, true);
    } else {
      status('');
      if (requested() && !pane) toggle('model');
    }
    if (!initial) history.replaceState(null, '', '#' + key);
    $('content').scrollTop = 0;
  });
}

async function initializeCharacters() {
  try {
    for (const key of await snapshot('getAllKeys')) savedKeys.add(key);
  } catch {
    $('save').disabled = true;
  }
  refreshCharacter();
  if (subject.preview && !busy) {
    const fallback = !savedKeys.has('mint') && savedKeys.has('nitsa') ? 'nitsa' : 'mint';
    await switchCharacter(requested() || fallback, true);
  }
}
function picker(kind) {
  mode = kind;
  $('input').accept =
    kind === 'motion'
      ? subject.mmd
        ? '.vmd,.zip'
        : '.glb,.zip'
      : '.glb,.pmx,.pmd,.vmd,.zip,.png,.jpg,.jpeg,.bmp,.webp,.tga,.spa,.sph';
  $('input').click();
}
function draw(now) {
  const dt = Math.max(0, Math.min((now - last) / 1000, 0.25));
  last = now;
  if (playing && !scrubbing) {
    let time = subject.time + dt * Number($('speed').value);
    if (time >= subject.duration) {
      if (repeat) time %= subject.duration;
      else play(false);
    }
    seek(time);
  }
  if (stage.orbit.enabled) stage.orbit.update();
  if (stage.dirty) stage.render();
  requestAnimationFrame(draw);
}
function keyboard(event) {
  const k = event.key.toLowerCase();
  if (event.ctrlKey || event.altKey || event.metaKey) return;
  if (
    document.querySelector('.chrome').hidden &&
    !['escape', 'h', 'p', ' ', 'r', 'l', '+', '=', '-'].includes(k) &&
    !k.startsWith('arrow')
  )
    return;
  if (k === 'escape') {
    if (document.querySelector('.chrome').hidden) hideUI();
    else toggle(null);
    $('stage').focus();
    return;
  }
  if (
    event.target.matches('select,input') ||
    (event.target.matches('button,a') && [' ', 'enter'].includes(k))
  )
    return;
  const keys = {
    h: hideUI,
    r: () => frameCamera('full'),
    l: lock,
    p: () => $('shot').click(),
    '?': () => toggle('help'),
    ' ': () => play(!playing),
    ',': () => step(-1),
    '.': () => step(1),
    s: () => {
      play(false);
      seek(0);
    },
    '[': () => ($('speed').selectedIndex = Math.max(0, $('speed').selectedIndex - 1)),
    ']': () => ($('speed').selectedIndex = Math.min($('speed').length - 1, $('speed').selectedIndex + 1)),
    1: () => toggle('model'),
    2: () => toggle('motion'),
    3: () => toggle('scene'),
    4: () => toggle('face'),
  };
  const orbit = stage.orbit;
  const arrows = { arrowleft: [1, 0], arrowright: [-1, 0], arrowup: [0, 1], arrowdown: [0, -1] };
  if (Object.hasOwn(keys, k)) keys[k]();
  else if (orbit.enabled && Object.hasOwn(arrows, k)) {
    const [x, y] = arrows[k];
    if (event.shiftKey) orbit.pan(20 * x, 20 * y);
    else {
      orbit.rotateLeft(0.09 * x);
      orbit.rotateUp(0.09 * y);
    }
  } else if (orbit.enabled && ['+', '=', '-'].includes(k)) orbit.dollyIn(k === '-' ? 1.12 : 0.89);
  else return;
  event.preventDefault();
}
function bind() {
  for (const node of all('[data-icon]')) {
    node.prepend(createElement(icons[node.dataset.icon]));
    if (node.hasAttribute('aria-label')) node.title = node.getAttribute('aria-label');
  }
  for (const btn of all('[data-pane]')) btn.onclick = () => toggle(btn.dataset.pane);
  for (const btn of all('[data-frame]')) btn.onclick = () => frameCamera(btn.dataset.frame);
  for (const btn of all('[data-rig]'))
    btn.onclick = () => {
      stage.light.rig = btn.dataset.rig;
      stage.illuminate();
      selected('[data-rig]', (b) => b === btn);
    };
  selected('[data-rig]', (b) => b.dataset.rig === 'Day');
  for (const [prop, label, max] of [
    ['angle', 'Direction', 360],
    ['key', 'Key light', 5],
    ['fill', 'Fill light', 4],
    ['rim', 'Rim light', 6],
  ]) {
    slider(
      'lightSliders',
      label,
      0,
      max,
      prop === 'angle' ? 1 : 0.01,
      stage.light[prop],
      (value) => {
        stage.light[prop] = value;
        stage.illuminate();
      },
      prop === 'angle' ? '°' : '',
    );
  }
  slider(
    'fov',
    'Field of view',
    15,
    75,
    1,
    30,
    (value) => {
      stage.camera.fov = value;
      stage.camera.updateProjectionMatrix();
    },
    '°',
  );
  for (const hex of colors) {
    const b = element('button', '');
    b.style.backgroundColor = hex;
    b.setAttribute('aria-label', 'Background ' + hex);
    b.dataset.color = hex;
    b.onclick = () => setTheme(hex);
    $('swatches').append(b);
  }
  setTheme(colors[0]);
  $('theme').onclick = () =>
    setTheme(document.documentElement.classList.contains('dark') ? colors[0] : colors[4]);
  $('color').oninput = () => setTheme($('color').value);
  $('close').onclick = () => toggle(null);
  $('hide').onclick = $('show').onclick = hideUI;
  $('shot').onclick = () => stage.screenshot($('alpha').checked, active);
  $('reset').onclick = () => frameCamera('full');
  $('lock').onclick = lock;
  $('shadow').onchange = () => stage.setShadow($('shadow').checked);
  $('rings').onchange = () => {
    stage.rings.visible = $('rings').checked;
    stage.dirty = true;
  };
  $('bones').onchange = () => {
    stage.skeleton.visible = $('bones').checked;
    stage.dirty = true;
  };
  $('shading').onchange = () => stage.shade($('shading').value);
  $('play').onclick = () => play(!playing);
  $('back').onclick = () => step(-1);
  $('forward').onclick = () => step(1);
  $('loop').onclick = () => {
    $('loop').setAttribute('aria-pressed', String((repeat = !repeat)));
  };
  $('time').onpointerdown = () => {
    resume = playing;
    scrubbing = true;
    play(false);
  };
  $('time').oninput = () => seek($('time').valueAsNumber);
  const release = () => {
    if (!scrubbing) return;
    scrubbing = false;
    play(resume);
  };
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  for (const button of all('[data-character]')) {
    button.onclick = () => switchCharacter(button.dataset.character);
  }
  window.addEventListener('hashchange', () => switchCharacter(requested() || 'mint'));
  $('choose').onclick = () => picker('model');
  $('pickFolder').hidden = !('webkitdirectory' in $('directory'));
  $('pickFolder').onclick = () => $('directory').click();
  $('directory').onchange = () => {
    openFiles([...$('directory').files], 'model');
    $('directory').value = '';
  };
  $('addMotion').onclick = () => picker('motion');
  $('addOutfit').onclick = () => picker('outfit');
  $('input').onchange = () => {
    openFiles([...$('input').files], mode);
    $('input').value = '';
  };
  $('files').onchange = () => switchModel($('files').selectedIndex);
  $('save').onclick = () =>
    task(async () => {
      await snapshot('put', active, { library, modelIndex });
      savedKeys.add(active);
      refreshCharacter();
      status('Saved ' + characters[active].name + ' in this browser.');
    }, 'Saving in this browser…');
  $('forget').onclick = () =>
    task(async () => {
      await snapshot('delete', active);
      savedKeys.delete(active);
      refreshCharacter();
      status('Removed the saved copy of ' + characters[active].name + '.');
    }, 'Removing saved files…');
  $('unload').onclick = () => {
    if (!busy) mount(preview(), { models: [], motions: [] }, 0);
  };
  window.ondragover = (e) => {
    e.preventDefault();
    $('drop').hidden = false;
  };
  window.ondragleave = (e) => {
    if (!e.relatedTarget) $('drop').hidden = true;
  };
  window.ondrop = (e) => {
    e.preventDefault();
    $('drop').hidden = true;
    openFiles([...e.dataTransfer.files], 'model');
  };
  window.addEventListener('keydown', keyboard);
  window.addEventListener('resize', resize);
  new ResizeObserver(resize).observe($('inspector'));
  $('stage').addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    status('Graphics paused. Waiting for WebGL to recover…', true);
  });
  $('stage').addEventListener('webglcontextrestored', () => {
    status('Graphics restored.');
    stage.dirty = true;
  });
}
try {
  stage = new Stage($('stage'));
  bind();
  mount(preview(), library, 0);
  initializeCharacters();
  requestAnimationFrame(draw);
} catch (error) {
  console.error(error);
  document.querySelector('.chrome').hidden = true;
  status('The 3D stage could not start. Enable WebGL 2 and reload this page.', true);
}
