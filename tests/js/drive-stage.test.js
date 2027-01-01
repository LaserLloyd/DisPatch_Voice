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
import { inRound,
  animalFor, createCharacter, loadStage, watchHearing, ANIMAL_PICTURES, CORE_NEEDS, FLUSH_MS, HEARING_BEHIND_S, HEARING_LATE_S,
} from '../../src/dispatch_voice/static/drive-stage.js';

const require = createRequire(import.meta.url);
const dom = { skip: domSkip(HAS_DOM ? false : 'jsdom is not installed (npm install)') };
const PARTS = join(STATIC, 'ui-theme', 'parts');
const FILES = ['ui-stage.css', 'ui-stage.js', 'ui-rigs.js', 'ui-animals.js', 'ui-hearing.js', 'ui-lips.js'];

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
  assert.match(said[0], /^voice: no mouth shapes from `lips`/);
});

test('hearing: the vendored files are the ones SOURCE.json names', () => {
  const src = JSON.parse(readFileSync(join(STATIC, 'viseme-model', 'SOURCE.json'), 'utf8'));
  for (const [name, { sha256 }] of Object.entries(src.files)) {
    assert.equal(createHash('sha256').update(readFileSync(join(STATIC, 'viseme-model', name))).digest('hex'), sha256, name);
  }
});

/** The shell's parts as records of what the character asks of them. */
function mouthParts(win, { hasMouth = true } = {}) {
  const seen = { readers: [], ears: [], late: [], read: [] };
  const stage = Object.assign(() => ({
    ready: Promise.resolve(true), problem: null, on() {}, audio: () => true, stop() {}, destroy() {},
    state: (w) => seen.read.push(`state ${w}`),
    lips: (reader) => seen.readers.push(reader),
    supports: () => ({ lips: hasMouth }),
    read: () => ({ add(text) { seen.read.push(text); return this; }, end() {}, stop: () => seen.read.push('stop') }),
  }), { rigs: { frog: {}, owl: {} } });
  install(win, {
    stage,
    lips: () => 'lips',
    hearing: (options) => {
      const ears = { options, on: true, why: '', mouth: 3, open() {}, close() {}, read: () => ears.mouth, destroy() { ears.gone = true; } };
      seen.ears.push(ears);
      return ears;
    },
  });
  return seen;
}
async function mouth(p, { secure = true, cores = 8, worklets = true, hasMouth = true } = {}) {
  Object.defineProperty(p.win, 'isSecureContext', { value: secure, configurable: true });
  Object.defineProperty(p.win.navigator, 'hardwareConcurrency', { value: cores, configurable: true });
  const seen = mouthParts(p.win, { hasMouth });
  const c = make(p, async () => assert.fail('the shell has the parts'), { voice: voiceNode(p.win, { worklets }), late: (s) => seen.late.push(s) });
  assert.equal(await c.ready, true);
  return { c, seen };
}

test('hearing reads the mouth with the speakers late, and is ended with the voice chat', dom, async () => {
  const p = page();
  const { c, seen } = await mouth(p);
  assert.ok(seen.ears[0].options.from.endsWith('/static/viseme-model/'));
  assert.equal(seen.ears[0].options.late, HEARING_LATE_S);
  assert.equal(seen.readers[0].read(0.02), 3);
  assert.deepEqual(seen.late, [HEARING_LATE_S]);
  c.destroy();
  assert.equal(seen.ears[0].gone, true);
  assert.deepEqual(seen.late, [HEARING_LATE_S, 0]);
});

for (const [what, device] of [['an insecure page', { secure: false }], ['no worklets', { worklets: false }], ['two cores', { cores: 2 }]]) {
  test(`hearing is not started with ${what}: lips, and the speakers are on time`, dom, async () => {
    const { c, seen } = await mouth(page(), device);
    assert.deepEqual([seen.ears.length, seen.readers, seen.late], [0, ['lips'], []]);
    c.destroy();
  });
}

test('a picture without a mouth: hearing is ended again and the speakers are on time', dom, async () => {
  const { c, seen } = await mouth(page(), { hasMouth: false });
  assert.equal(seen.ears[0].gone, true);
  assert.deepEqual(seen.late, [HEARING_LATE_S, 0]);
  c.destroy();
});

test('hearing that fails gives way to lips for the rest of the chat', dom, async () => {
  const { c, seen } = await mouth(page());
  seen.ears[0].why = 'viseme-model.bin could not be loaded (404)';
  const said = await warnings(async () => { seen.readers[0].read(0.02); seen.readers[0].read(0.02); });
  assert.equal(said.length, 1);
  assert.match(said[0], /404/);
  assert.equal(seen.readers[1], 'lips');
  assert.equal(seen.ears[0].gone, true);
  assert.deepEqual(seen.late, [HEARING_LATE_S, 0]);
  c.destroy();
});

test('watchHearing: a network that falls behind, or a slow drawing, is told once', () => {
  const watch = (ears, dt, seconds) => {
    const said = [];
    const reader = watchHearing({ on: true, why: '', open() {}, close() {}, ...ears }, (why) => said.push(why));
    for (let t = 0; t < seconds; t += dt) reader.read(dt);
    return said;
  };
  assert.deepEqual(watch({ read: () => 1 }, 0.033, 10), []);
  assert.match(watch({ read: () => null }, 0.02, HEARING_BEHIND_S + 1).join(), /^it fell behind/);
  assert.deepEqual(watch({ read: () => null, on: false }, 0.02, 10), [], 'not while it still loads');
  assert.match(watch({ read: () => 1 }, 0.08, 10).join(), /^this device draws too slowly/);
});

test('words(): the phone\'s own voice moves the mouth by its text', dom, async () => {
  const { c, seen } = await mouth(page());
  seen.read.length = 0;
  c.state('speaking');
  c.words('One moment.');
  c.words('Here it is.');
  c.words('');
  assert.deepEqual(seen.read, ['state speaking', 'state auto', 'One moment.', 'stop', 'state auto', 'Here it is.', 'stop']);
  c.destroy();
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

test('stop(): only an older shell stage (no `problem`) is told a second time', dom, async () => {
  for (const [older, want] of [[true, 2], [false, 1]]) {
    const p = page();
    const shell = install(p.win);
    let stops = 0;
    shell.stage = Object.assign(() => ({
      ready: Promise.resolve(true), on() {}, state() {}, audio: () => true, stop() { stops += 1; }, destroy() {},
      ...(older ? {} : { problem: null }),
    }), { rigs: { frog: {}, owl: {} } });
    const c = make(p, async () => assert.fail('the shell has the parts'), { voice: {} });
    assert.equal(await c.ready, true);
    c.stop();
    await new Promise((r) => setTimeout(r, FLUSH_MS + 80));
    assert.equal(stops, want, older ? 'older stage' : '2.4.2 stage');
    c.destroy();
    p.win.close();
  }
});

test('a character that cannot be drawn: the console line says where and why', dom, async () => {
  const p = page({ picture: false });
  install(p.win);
  const said = await warnings(async () => assert.equal(await make(p, loader(p.win, [])).ready, false));
  const ours = said.filter((s) => s.startsWith('voice: no character'));
  assert.match(ours.join(' '), /\(avatar, load\)/);
  p.win.close();
});

// ---- the character DisPatch keeps for a bot (`rig`) and its own stage (`loadStage`) ----

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const SAVED = { kind: 'saved', source: 'own', url: '/api/bots/a/rig?v=1' };
const savedPackage = (over = {}) => ({
  format: 'forge-rig', version: 1, name: 'Kept', size: [64, 64], images: { face: PNG },
  parts: [{ id: 'head', tags: ['head'], pivot: [32, 32], z: 0, arts: { rest: { image: 'face' } } }], ...over,
});

/** The server's side: what GET of the rig answers, and what was asked for. */
function serve(p, body = savedPackage(), { status = 200 } = {}) {
  const seen = [];
  p.win.fetch = async (url, options) => {
    seen.push({ url, options });
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
  };
  return seen;
}

/** A make() that counts what the picture was read for. */
function keeping(p, rig, extra = {}) {
  const read = [];
  const c = make(p, loader(p.win, []), { rig, identify: async (src) => { read.push(src); return extra.animal || null; }, ...extra });
  return { c, read };
}

const label = (p) => p.ring.querySelector('.ui-stage').getAttribute('aria-label');
const pixel = (p) => p.ring.querySelector('.ui-stage').dataset.uiPixel;

test('a saved rig is drawn: fetched from this origin, checked, the picture not read, the still the picture', dom, async () => {
  const p = page();
  install(p.win);
  const seen = serve(p);
  const { c, read } = keeping(p, SAVED);
  const said = await warnings(async () => assert.equal(await c.ready, true));
  assert.deepEqual(said, []);
  assert.deepEqual(seen.map((s) => [s.url, s.options.credentials, s.options.redirect]),
    [['https://localhost/api/bots/a/rig?v=1', 'same-origin', 'error']]);
  assert.deepEqual(read, [], 'the picture is not fetched for its hash');
  assert.match(label(p), /^Kept/, "the character's own name");
  assert.equal(p.ring.querySelector('.ui-stage__still').getAttribute('src'), '/static/avatars/a.png');
  assert.equal(p.face.hidden, true);
  c.destroy();
});

test('a named animal is drawn: the picture is not read', dom, async () => {
  const p = page();
  install(p.win);
  const { c, read } = keeping(p, { kind: 'animal', source: 'pack', name: 'owl' });
  assert.equal(await c.ready, true);
  assert.equal(pixel(p), 'on');
  assert.deepEqual(read, []);
  c.destroy();
});

test('rig: null: DisPatch has compared the bytes already: the picture, not read again', dom, async () => {
  const p = page();
  install(p.win);
  const { c, read } = keeping(p, null, { animal: 'owl' });
  assert.equal(await c.ready, true);
  assert.deepEqual(read, []);
  assert.notEqual(pixel(p), 'on', 'the picture, not the owl');
  c.destroy();
});

test('a source whose stage cannot be made destroys only its own, and the picture appears', dom, async () => {
  const p = page();
  const shell = install(p.win);
  serve(p);
  const made = [];
  let destroyed = 0;
  shell.stage = Object.assign((host, { avatar }) => {
    made.push(avatar);
    if (typeof avatar !== 'string') throw new Error('no');
    return { ready: Promise.resolve(true), on() {}, state() {}, destroy() { destroyed += 1; } };
  }, { rigs: { frog: {}, owl: {} }, check: (rig) => ({ rig }) });
  let k;
  const said = await warnings(async () => {
    k = keeping(p, SAVED);
    assert.equal(await k.c.ready, true);
  });
  assert.equal(made.length, 2);
  assert.equal(made[1], '/static/avatars/a.png');
  assert.equal(p.ring.querySelectorAll('.drive-stage').length, 1);
  assert.equal(destroyed, 0);
  assert.equal(said.filter((s) => s.startsWith('voice: the next source')).length, 1);
  k.c.destroy();
});

const REFUSED = [
  ['an address on another origin', { ...SAVED, url: 'https://elsewhere.example/api/bots/a/rig' }, {}],
  ['an address outside /api/', { ...SAVED, url: '/static/rig.json' }, {}],
  ['a path that leaves /api/', { ...SAVED, url: '/api/../static/rig.json' }, {}],
  ['an answer of 404', SAVED, { status: 404 }],
  ['not JSON', SAVED, { body: '<html>' }],
  ['a picture that is an address', SAVED, { body: savedPackage({ images: { face: '/static/avatars/b.png' } }) }],
  ['a picture of another type', SAVED, { body: savedPackage({ images: { face: 'data:image/svg+xml;base64,PHN2Zz4=' } }) }],
  ['a still picture that is an address', SAVED, { body: savedPackage({ still: '/static/avatars/b.png' }) }],
  ['images that are not a table', SAVED, { body: savedPackage({ images: 'face' }) }],
  ['a package stage.check refuses', SAVED, { body: savedPackage({ parts: [] }) }],
  ['an animal nobody has', { kind: 'animal', source: 'pack', name: 'constructor' }, {}],
];
for (const [what, rig, { body, status }] of REFUSED) {
  test(`the saved character falls to the picture: ${what}, one line`, dom, async () => {
    const p = page();
    install(p.win);
    const seen = serve(p, body, { status });
    let made;
    const said = await warnings(async () => {
      made = keeping(p, rig);
      assert.equal(await made.c.ready, true);
    });
    assert.equal(said.length, 1, said.join(' | '));
    assert.match(said[0], /^voice: the next source/);
    assert.equal(made.read.length, 1, 'now the picture is read');
    assert.equal(label(p).startsWith('Kept'), false);
    if (/origin|\/api\//.test(what)) assert.deepEqual(seen, [], 'not even asked for');
    made.c.destroy();
  });
}

test('a saved rig that cannot be drawn falls to the pack animal the picture is', dom, async () => {
  const p = page();
  install(p.win);
  serve(p, savedPackage());
  // Its picture does not load; the frog rig has no pictures to load.
  p.win.Image = class { set src(v) { setTimeout(() => (v === PNG ? this.onerror() : this.onload?.()), 0); } };
  let made;
  const said = await warnings(async () => {
    made = keeping(p, SAVED, { animal: 'owl' });
    assert.equal(await made.c.ready, true);
  });
  assert.equal(said.filter((s) => s.startsWith('voice:')).length, 1, said.join(' | '));
  assert.equal(pixel(p), 'on', 'the owl');
  assert.equal(p.ring.querySelectorAll('.drive-stage').length, 1, 'the failed one is gone');
  made.c.destroy();
});

test('a bot with a rig and no picture gets its character; if that fails it keeps its letter, one line', dom, async () => {
  const p = page();
  install(p.win);
  serve(p);
  const ok = keeping(p, SAVED, { picture: '' });
  assert.equal(await ok.c.ready, true);
  assert.equal(p.face.hidden, true);
  assert.deepEqual(ok.read, []);
  ok.c.destroy();
  serve(p, '', { status: 500 });
  const said = await warnings(async () => assert.equal(await keeping(p, SAVED, { picture: '' }).c.ready, false));
  untouched(p);
  assert.equal(said.length, 1, said.join(' | '));
  assert.match(said[0], /^voice: no character/);
});

test('a voice chat closed while the rig is on its way gets no character and reads no picture', dom, async () => {
  const p = page();
  install(p.win);
  let answer;
  let asked;
  const fetching = new Promise((r) => { asked = r; });
  p.win.fetch = () => { asked(); return new Promise((r) => { answer = r; }); };
  const { c, read } = keeping(p, SAVED);
  await Promise.race([fetching, c.ready]);
  c.destroy();
  answer?.(new Response('', { status: 500 }));
  const said = await warnings(async () => assert.equal(await c.ready, false));
  untouched(p);
  assert.deepEqual(read, []);
  assert.deepEqual(said, []);
});

/** The shell's loader: puts its own stage (from the add-on's copy, run here) on the core. */
function shellLoader(win, calls) {
  return async () => {
    calls.push(1);
    win.eval(readFileSync(join(PARTS, 'ui-stage.js'), 'utf8'));
    win.UIComponents.stage.fromShell = true;
    return win.UIComponents;
  };
}

test('the shell\'s loadStage comes first: one stage on the page, the other parts still added', dom, async () => {
  const p = page();
  const shell = install(p.win);
  const asked = [];
  const calls = [];
  const c = make(p, loader(p.win, asked), { shellStage: shellLoader(p.win, calls) });
  assert.equal(await c.ready, true);
  assert.equal(calls.length, 1);
  assert.equal(shell.stage.fromShell, true);
  assert.deepEqual(asked, ['ui-rigs.js', 'ui-animals.js', 'ui-hearing.js', 'ui-lips.js'], 'no stage of our own');
  c.destroy();
});

for (const [what, shellStage, lines] of [
  ['it rejects', async () => { throw new Error('offline'); }, 1],
  ['it gives a core without a stage', async () => ({}), 0],
]) {
  test(`the shell's loadStage: ${what}: the add-on's own parts load`, dom, async () => {
    const p = page();
    install(p.win);
    const asked = [];
    let calls = 0;
    const said = await warnings(async () => {
      const c = make(p, loader(p.win, asked), { shellStage: () => { calls += 1; return shellStage(); } });
      assert.equal(await c.ready, true);
      c.destroy();
    });
    assert.equal(calls, 1);
    assert.deepEqual(asked, FILES);
    assert.equal(said.length, lines, said.join(' | '));
  });
}

test('the ring is round: the whole picture is its widest circle, with the head and the chest in it', () => {
  const rig = (size, head, at = [0, 0]) => ({ size, parts: [{ arts: { rest: { at, face: { head } } } }] });
  for (const plain of ['', 'face', 'shoulders']) assert.equal(inRound(rig([10, 10], {}), plain), plain);
  assert.deepEqual(inRound(rig([1000, 1000], { x: 400, y: 300, w: 180, h: 200 }), 'whole'), { x: 500, y: 500, w: 1000 });
  const set = { ...rig([1000, 1000], { x: 400, y: 300, w: 180, h: 200 }), views: { whole: { x: 300, y: 350, w: 420 } } };
  assert.deepEqual([inRound(set, 'whole'), inRound(set, 'waist').w], [{ x: 300, y: 350, w: 420 }, 1000], 'a frame set by hand comes first');
  assert.deepEqual(inRound({ size: [600, 800], parts: [{ art: {} }] }, 'whole'), { x: 300, y: 400, w: 600 }, 'nobody: the middle');
  for (const [size, tall] of [[[800, 1600], 160], [[800, 1600], 220], [[1600, 800], 200]]) {
    for (const view of ['whole', 'waist']) {
      const head = { x: size[0] / 2, y: tall, w: tall * 0.9, h: tall };
      const { x, y, w } = inRound(rig(size, head), view);
      assert.ok(x - w / 2 >= 0 && x + w / 2 <= size[0] && y - w / 2 >= 0 && y + w / 2 <= size[1], 'inside the picture');
      assert.ok(Math.hypot(head.x - x, head.y - tall / 2 - y) < w / 2, 'the top of the head is in the circle');
      assert.ok(Math.hypot(head.x - x, head.y + tall * 1.6 - y) < w / 2, 'the chest too');
    }
  }
});
