// The character in the voice chat's ring (static/drive-stage.js): the real
// ThemeForge part files of the add-on's copy, run in jsdom on a stand-in for
// the shell's core, and every way of not getting a character.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

import { HAS_DOM, STATIC, settle } from './_shell-fake.js';
import { domSkip } from './_require-dom.js';
import { animalFor, createCharacter, loadStage, ANIMAL_PICTURES, CORE_NEEDS } from '../../src/dispatch_voice/static/drive-stage.js';

const require = createRequire(import.meta.url);
const dom = { skip: domSkip(HAS_DOM ? false : 'jsdom is not installed (npm install)') };
const PARTS = join(STATIC, 'ui-theme', 'parts');
const FILES = ['ui-stage.css', 'ui-stage.js', 'ui-rigs.js', 'ui-animals.js', 'ui-lips.js'];

// A failed assertion must not leave a window (and its animation frames) holding the run open.
const windows = [];
test.afterEach(() => { for (const w of windows.splice(0)) w.close(); });

/** A window with what a canvas and a picture need, and a ring button like drive.js builds. */
function page({ picture = true } = {}) {
  const { JSDOM } = require('jsdom');
  const win = new JSDOM('<!doctype html><body><button class="drive-ring"><img class="drive-face" alt="">'
    + '<span class="drive-dot"></span></button></body>', { url: 'https://localhost/', runScripts: 'outside-only', pretendToBeVisual: true }).window;
  windows.push(win);
  const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => ctx), set: (o, k, v) => { o[k] = v; return true; } });
  win.HTMLCanvasElement.prototype.getContext = () => ctx;
  win.Path2D = class { addPath() {} moveTo() {} lineTo() {} rect() {} closePath() {} };
  win.Image = class {
    set src(v) { this.naturalWidth = 256; this.naturalHeight = 256; setTimeout(() => (picture ? this.onload() : this.onerror()), 0); }
  };
  const ring = win.document.querySelector('.drive-ring');
  return { win, ring, face: ring.querySelector('.drive-face') };
}

/** The four helpers of a ThemeForge 2.4 core that the parts use. */
function core() {
  return {
    node: null,   // set by install(): it needs the window
    t: () => '',
    part() {},
    safeUrl: (u) => !/^javascript:/i.test(u),
  };
}
function install(win, over = {}) {
  const c = core();
  c.node = (tag, props = {}, ...kids) => {
    const n = win.document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === false || v == null) continue;
      if (k === 'class') n.className = v; else n.setAttribute(k, v === true ? '' : v);
    }
    n.append(...kids.flat().filter(Boolean));
    return n;
  };
  win.UIComponents = Object.assign(c, over);
  return c;
}

/** A loader that runs the add-on's own files; `broken` maps a file name to what goes wrong. */
function loader(win, asked, broken = {}) {
  return async (tag) => {
    const name = new URL(tag.src || tag.href, win.location.href).pathname.split('/').pop();
    asked.push(name);
    if (broken[name] === '404') throw new Error(`${name} did not load`);
    win.document.head.append(tag);
    if (name.endsWith('.js')) {
      // A script that throws still fires `load` in a browser: only its work is missing.
      if (broken[name] !== 'throws') win.eval(readFileSync(join(PARTS, name), 'utf8'));
    }
  };
}

async function warnings(fn) {
  const said = [];
  const { warn, error } = console;
  console.warn = (...a) => said.push(a.join(' '));
  console.error = (...a) => said.push(a.join(' '));
  try { await fn(); } finally { console.warn = warn; console.error = error; }
  return said;
}

const make = (p, load, extra = {}) => createCharacter({ ring: p.ring, picture: '/static/avatars/a.png', load, identify: async () => null, ...extra });
const stageState = (p) => p.ring.querySelector('.ui-stage').dataset.uiState;

function untouched(p) {
  assert.equal(p.ring.querySelector('.drive-stage'), null, 'no character host left');
  assert.equal(p.ring.querySelector('.drive-face'), p.face, "today's picture");
  assert.equal(p.face.hidden, false);
}

test('the real parts load in order on the shell core, once, and the character takes the picture\'s place', dom, async () => {
  const p = page();
  const asked = [];
  const shell = install(p.win);
  const load = loader(p.win, asked);
  const c = make(p, load);
  assert.equal(p.face.hidden, false, 'the picture stands until the character has drawn');
  assert.equal(await c.ready, true);
  assert.deepEqual(asked, FILES);
  assert.equal(p.win.UIComponents, shell, "the shell's object is the same one, with the part added");
  assert.equal(typeof shell.stage, 'function');
  assert.ok(shell.stage.rigs.frog && shell.stage.rigs.owl);
  assert.equal(p.face.hidden, true);
  assert.equal(p.ring.querySelector('.drive-stage').getAttribute('aria-hidden'), 'true');
  assert.equal(p.ring.lastElementChild.className, 'drive-dot', 'the listening dot stays on top');

  c.state('listening');
  assert.equal(stageState(p), 'listening');
  c.state('thinking');
  assert.equal(stageState(p), 'thinking');
  c.state('auto');
  c.level(0.9);
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(stageState(p), 'talking', "'auto' follows the sound");
  c.stop();
  assert.equal(stageState(p), 'idle', 'talked over');
  c.hear(0.5);
  c.destroy();
  c.level(1);
  c.state('listening');
  assert.equal(p.ring.querySelector('.ui-stage'), null);

  const c2 = make(p, load);
  assert.equal(await c2.ready, true);
  assert.deepEqual(asked, FILES, 'the files are loaded once');
  c2.destroy();
  p.win.close();
});

test('an Animal Friends picture gets its rig', dom, async () => {
  const p = page();
  install(p.win);
  const c = make(p, loader(p.win, []), { identify: async () => 'owl' });
  assert.equal(await c.ready, true);
  assert.equal(p.ring.querySelector('.ui-stage').dataset.uiPixel, 'on', 'the pixel owl, not the flat picture');
  c.destroy();
  p.win.close();
});

const FALLBACKS = [
  ['the shell has no core', {}, (p) => { delete p.win.UIComponents; }],
  ['the core is too old (2.1: no node, part, safeUrl)', {}, (p) => install(p.win, { node: undefined, part: undefined, safeUrl: undefined })],
  ['the stylesheet is a 404', { 'ui-stage.css': '404' }],
  ['the stage script is a 404', { 'ui-stage.js': '404' }],
  ['the stage script throws', { 'ui-stage.js': 'throws' }],
  ['the animals script is a 404', { 'ui-animals.js': '404' }],
  ['the constructor throws', {}, (p) => install(p.win, { node: () => { throw new Error('no'); } })],
  ['the picture does not draw (the stage\'s error event)', {}, null, { picture: false }],
];
for (const [what, broken, prepare, opts] of FALLBACKS) {
  test(`fallback: ${what}: picture and ring stay, one console line`, dom, async () => {
    const p = page(opts);
    install(p.win);
    if (prepare) prepare(p);
    const before = p.win.UIComponents;
    const said = await warnings(async () => {
      const c = make(p, loader(p.win, [], broken));
      assert.equal(await c.ready, false);
      c.state('listening'); c.level(1); c.hear(1); c.stop(); c.destroy();
    });
    untouched(p);
    assert.equal(p.win.UIComponents, before);
    const ours = said.filter((s) => s.startsWith('voice: no character'));
    assert.equal(ours.length, 1, said.join(' | '));
    p.win.close();
  });
}

test('fallback: the stage reports an error after it was up: the picture comes back', dom, async () => {
  const p = page();
  const shell = install(p.win);
  let onError = null;
  let destroyed = 0;
  shell.stage = Object.assign((host) => {
    host.append(p.win.document.createElement('div'));
    return { ready: Promise.resolve(true), on: (type, fn) => { if (type === 'error') onError = fn; }, state() {}, destroy() { destroyed += 1; } };
  }, { rigs: { frog: {}, owl: {} } });
  const c = make(p, async () => assert.fail('a shell that has the parts gets nothing loaded over them'));
  assert.equal(await c.ready, true);
  const said = await warnings(async () => onError({ error: new Error('drawing'), where: 'drawing' }));
  untouched(p);
  assert.equal(destroyed, 1);
  assert.equal(said.length, 1);
  p.win.close();
});

test('closing before the parts have arrived builds nothing; a failed load is tried again', dom, async () => {
  const p = page();
  const shell = install(p.win);
  const c = make(p, loader(p.win, []));
  c.destroy();
  assert.equal(await c.ready, false);
  untouched(p);
  const q = page();
  install(q.win);
  await warnings(async () => assert.equal(await make(q, loader(q.win, [], { 'ui-stage.js': '404' })).ready, false));
  const again = make(q, loader(q.win, []));
  assert.equal(await again.ready, true);
  again.destroy();
  assert.ok(shell);
  p.win.close(); q.win.close();
});

test('a letter bot: nothing is loaded and nothing is said', dom, async () => {
  const p = page();
  install(p.win);
  const said = await warnings(async () => {
    assert.equal(await createCharacter({ ring: p.ring, picture: '', load: async () => assert.fail('loaded') }).ready, false);
  });
  assert.deepEqual(said, []);
  await settle();
  p.win.close();
});

test('animalFor: only the very bytes of a pack picture, from this origin', async () => {
  const bytes = new TextEncoder().encode('a picture');
  const table = { [createHash('sha256').update(bytes).digest('hex')]: 'owl' };
  const win = {
    location: new URL('https://localhost/'),
    crypto: webcrypto,
    fetch: async (url) => (url.includes('gone') ? new Response('', { status: 404 }) : new Response(url.includes('other') ? 'another' : bytes)),
  };
  assert.equal(await animalFor('/static/avatars/x.png?v=1', { win, table }), 'owl');
  assert.equal(await animalFor('/static/avatars/other.png', { win, table }), null);
  assert.equal(await animalFor('/static/avatars/gone.png', { win, table }), null);
  assert.equal(await animalFor('https://elsewhere.example/x.png', { win, table }), null);
  assert.equal(await animalFor('/x.png', { win: { ...win, crypto: {} }, table }), null, 'no crypto.subtle: the picture');
  assert.deepEqual([...new Set(Object.values(ANIMAL_PICTURES))].sort(),
    ['bee', 'frog', 'fruitbat', 'lobster', 'octopus', 'owl', 'penguin', 'tortoise']);
  assert.ok(Object.keys(ANIMAL_PICTURES).every((k) => /^[0-9a-f]{64}$/.test(k)));
  assert.deepEqual([...CORE_NEEDS], ['node', 't', 'part', 'safeUrl']);
});

// ---- the voice node and `lips` (mouth shapes read from the sound) -------------

/** A player node: its context's analyser hears a steady tone. */
function voiceNode(win, { worklets = true } = {}) {
  const context = {
    state: 'running', currentTime: 0, modules: [],
    createAnalyser: () => ({ context, to: [], connect(t) { this.to.push(t); context.analyserOut = t; }, disconnect() {}, getFloatTimeDomainData: (b) => b.fill(0.2) }),
  };
  if (worklets) context.audioWorklet = { addModule: async (u) => context.modules.push(u) };
  win.AudioWorkletNode = class {};
  const node = { context, to: [], connect: (t) => node.to.push(t), disconnect() {} };
  return node;
}

/** A stand-in for HeadAudio's library. */
function headAudio(seen, { model = null, update = null } = {}) {
  return async (url) => {
    seen.library = url;
    return {
      HeadAudio: class {
        constructor(context) { this.context = context; }
        async loadModel(u) { seen.model = u; if (model) throw new Error(model); }
        update() { seen.updates = (seen.updates || 0) + 1; if (update) throw new Error(update); this.onvalue('viseme_aa', 1); }
      },
    };
  };
}

async function talking(p, { voice, lib, broken = {}, asked = [] }) {
  const shell = install(p.win);
  const load = loader(p.win, asked, broken);
  const said = await warnings(async () => {
    await loadStage(p.win.document, { load });
    if (shell.lips && lib) shell.lips.load = lib;
    const c = make(p, load, { voice, identify: async () => 'frog' });
    assert.equal(await c.ready, true);
    c.state('auto');
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(stageState(p), 'talking', 'the mouth follows the sound');
    assert.ok(+p.ring.querySelector('.ui-stage').style.getPropertyValue('--ui-stage-level') > 0.3);
    assert.equal(p.face.hidden, true, 'the character stays');
    c.destroy();
  });
  p.win.close();
  return said;
}

test('lips: the stage listens to the player\'s node and reads mouth shapes with the vendored library', dom, async () => {
  const p = page();
  const voice = voiceNode(p.win);
  const seen = {};
  const said = await talking(p, { voice, lib: headAudio(seen) });
  assert.deepEqual(said, []);
  assert.ok(seen.library.endsWith('/static/headaudio/headaudio.min.mjs'), seen.library);
  assert.ok(voice.context.modules[0].endsWith('/static/headaudio/headworklet.min.mjs'));
  assert.ok(seen.model.endsWith('/static/headaudio/model-en-mixed.bin'));
  assert.ok(seen.updates > 0, 'asked for a mouth shape');
  assert.equal(voice.to.length, 1, 'the stage listens in through one analyser');
  assert.ok(voice.context.analyserOut, 'and the reader is fed from it');
  for (const f of ['headaudio.min.mjs', 'headworklet.min.mjs', 'model-en-mixed.bin', 'LICENSE', 'SOURCE.json']) {
    assert.ok(readFileSync(join(STATIC, 'headaudio', f)).length > 0, f);
  }
});

test('lips: the vendored files are the ones SOURCE.json names', () => {
  const src = JSON.parse(readFileSync(join(STATIC, 'headaudio', 'SOURCE.json'), 'utf8'));
  for (const [name, { sha256 }] of Object.entries(src.files)) {
    assert.equal(createHash('sha256').update(readFileSync(join(STATIC, 'headaudio', name))).digest('hex'), sha256, name);
  }
});

const DEAF = [
  ['no https, so no audio worklets', { worklets: false }, {}, /audio worklets/],
  ['the model answers 404', {}, { model: 'Failed to fetch model: 404 Not Found' }, /404/],
  ['the reader throws', {}, { update: 'broken reader' }, /broken reader/],
];
for (const [what, nodeOpts, libOpts, why] of DEAF) {
  test(`lips fallback: ${what}: the mouth follows loudness, one line`, dom, async () => {
    const p = page();
    const said = await talking(p, { voice: voiceNode(p.win, nodeOpts), lib: headAudio({}, libOpts) });
    assert.equal(said.length, 1, said.join(' | '));
    assert.match(said[0], why);
    assert.match(said[0], /loudness/);
  });
}

test('lips fallback: ui-lips.js is a 404: the character stays and follows loudness, one line', dom, async () => {
  const p = page();
  const said = await talking(p, { voice: voiceNode(p.win), broken: { 'ui-lips.js': '404' } });
  assert.equal(said.length, 1, said.join(' | '));
  assert.match(said[0], /^voice: no mouth shapes/);
});

test('level(): not used while the stage hears the voice, used when it cannot', dom, async () => {
  for (const [voice, fed] of [['node', false], [{}, true], [null, true]]) {
    const p = page();
    install(p.win);
    const load = loader(p.win, []);
    const node = voice === 'node' ? voiceNode(p.win, { worklets: false }) : voice;
    if (voice === 'node') node.context.createAnalyser = () => ({ context: node.context, getFloatTimeDomainData: (b) => b.fill(0) });
    const c = make(p, load, { voice: node });
    assert.equal(await c.ready, true);
    c.state('auto');
    c.level(0.9);
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(stageState(p), fed ? 'talking' : 'idle', JSON.stringify(voice));
    c.destroy();
    p.win.close();
  }
});

test('stop(): the player\'s last moments on the node do not leave the character talking', dom, async () => {
  const p = page();
  install(p.win);
  const voice = voiceNode(p.win, { worklets: false });
  let loud = 0.2;
  voice.context.createAnalyser = () => ({ context: voice.context, getFloatTimeDomainData: (b) => b.fill(loud) });
  await warnings(async () => {
    const c = make(p, loader(p.win, []), { voice });
    assert.equal(await c.ready, true);
    c.state('auto');
    await new Promise((r) => setTimeout(r, 120));
    assert.equal(stageState(p), 'talking');
    c.stop();
    setTimeout(() => { loud = 0; }, 100);
    await new Promise((r) => setTimeout(r, 450));
    assert.equal(stageState(p), 'idle');
    c.destroy();
  });
  p.win.close();
});
