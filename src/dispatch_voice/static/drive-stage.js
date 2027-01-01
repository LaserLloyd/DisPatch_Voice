// DisPatch Voice: drive-stage.js: the talking character inside the voice
// chat's ring button (ThemeForge parts `stage`, `rigs`, `animals`, `lips`,
// `hearing`; the copy is in ui-theme/ and is never edited here).
//
// The parts stand on the core of DisPatch's own shell, `window.UIComponents`.
// The add-on carries no core of its own and never replaces the shell's: it
// checks that the shell's core has what the parts use, loads the part files
// once, and the parts add `UIComponents.stage` to it.
//
// Everything is optional. No core, an older core, a file that does not load, a
// script that throws, a constructor that throws and the stage's own `error`
// event all leave the picture (or letter) and the ring as they were, with one
// console line saying why.

const Q = new URL(import.meta.url).search;
export const PARTS_BASE = new URL('./ui-theme/parts/', import.meta.url).href;
/** HeadAudio (vendored whole), which `lips` reads mouth shapes with. */
export const HEADAUDIO_BASE = new URL('./headaudio/', import.meta.url).href;
/** The small network (vendored whole), which `hearing` reads mouth shapes with, in a worker. */
export const VISEMES_BASE = new URL('./viseme-model/', import.meta.url).href;

/** `hearing` knows a sound a moment after it: the speakers run this many seconds late for it. */
export const HEARING_LATE_S = 0.06;
/** Fewer processor cores than this: `lips` from the start. */
export const HEARING_CORES = 4;
/** `hearing` is given up when it says nothing for so long while a reply sounds, */
export const HEARING_BEHIND_S = 2;
/** or when a drawing takes longer than this on average, over so many seconds. */
export const SLOW_FRAME_S = 0.05;
const SLOW_OVER_S = 2;

/** After stop() on an older shell stage: how long the player's node may still sound. */
export const FLUSH_MS = 250;

/** What `stage` takes from the core (a 2.3 core or newer has them). */
export const CORE_NEEDS = Object.freeze(['node', 't', 'part', 'safeUrl']);

/**
 * The pictures of DisPatch's Animal Friends starter pack (SHA-256 of each
 * `<id>-face.png`, which DisPatch installs and serves byte for byte) and the
 * character drawn from each. A bot gets that rig only when its picture is one
 * of these files; anything else keeps its own picture.
 */
export const ANIMAL_PICTURES = Object.freeze({
  '5e8b42a5a38a324da23119ba5238d11d4a415dacc6358f96e0d284c0ed315d3b': 'bee',
  '4d51c511b13be4fa0dfa294524ab606a20878998058d7794632883142c1432ce': 'frog',
  '02502e087ee85a445153e77578f0b270fd2615831ce947e6046f95e8379a72ee': 'fruitbat',
  '911a026fc3eb3661a1bff5428f985bf2932c4e881f89ff2ec7361875fc4c7518': 'lobster',
  f793ea44f9100f719e2f772a74a9d0a94529886e8dcca2b9908bb1f107ad9564: 'octopus',
  '1c8005aba3ba47fa47965b9bdd29d68b784ea6cc1d8776641247a97afbad6dd1': 'owl',
  ad5b922f740787370704e919bba328ad3477dbae6b8d01d3707a65214419585e: 'penguin',
  '10a753b2cd1040a9f0ecbc38419f3630e5322df77b5e5721637852b49eaabb98': 'tortoise',
});

/** Append a script or stylesheet tag and wait for it. */
export function loadTag(tag) {
  return new Promise((resolve, reject) => {
    tag.onload = () => resolve();
    tag.onerror = () => { tag.remove(); reject(new Error(`${tag.src || tag.href} did not load`)); };
    tag.ownerDocument.head.append(tag);
  });
}

const loads = new WeakMap();   // document → Promise of the core with the parts

async function addParts(doc, { load, base, query }) {
  const win = doc.defaultView;
  const core = win.UIComponents;
  if (!core) throw new Error('this DisPatch has no ThemeForge core (window.UIComponents)');
  const lacks = CORE_NEEDS.filter((name) => typeof core[name] !== 'function');
  if (lacks.length) throw new Error(`the ThemeForge core of this DisPatch is too old (no ${lacks.join(', ')})`);
  const script = async (name) => {
    const s = doc.createElement('script');
    s.src = `${base}${name}${query}`;
    await load(s);
  };
  // A part the shell already has is the shell's: nothing is loaded over it.
  if (!core.stage) {
    const css = doc.createElement('link');
    css.rel = 'stylesheet';
    css.href = `${base}ui-stage.css${query}`;
    await load(css);
    await script('ui-stage.js');
    // A script that throws still "loads": look for what it should have made.
    if (!core.stage) throw new Error('the stage part did not start');
  }
  if (!core.stage.rigs.frog) await script('ui-rigs.js');
  if (!core.stage.rigs.owl) await script('ui-animals.js');
  // Mouth shapes are on top: without them the mouth still follows loudness.
  for (const part of ['hearing', 'lips']) {
    try {
      if (!core[part]) await script(`ui-${part}.js`);
      if (!core[part]) throw new Error(`the ${part} part did not start`);
    } catch (e) {
      console.warn(`voice: no mouth shapes from \`${part}\`: ${e.message}`);
    }
  }
  return core;
}

/** Load the parts once per page. A failure is forgotten, so a later chat tries again. */
export function loadStage(doc, { load = loadTag, base = PARTS_BASE, query = Q } = {}) {
  let p = loads.get(doc);
  if (!p) {
    p = addParts(doc, { load, base, query });
    loads.set(doc, p);
    p.catch(() => loads.delete(doc));
  }
  return p;
}

/**
 * The pack animal `src` is a picture of, or null. Never a guess: the bytes must
 * match. (`crypto.subtle` exists on https and localhost, the only places a
 * voice chat opens at all: the microphone needs the same.)
 */
export async function animalFor(src, { win = globalThis, table = ANIMAL_PICTURES } = {}) {
  try {
    const url = new URL(src, win.location.href);
    if (url.origin !== win.location.origin) return null;
    const res = await win.fetch(url.href, { credentials: 'same-origin' });
    if (!res.ok) return null;
    const sum = await win.crypto.subtle.digest('SHA-256', await res.arrayBuffer());
    return table[Array.from(new Uint8Array(sum), (b) => b.toString(16).padStart(2, '0')).join('')] || null;
  } catch { return null; }
}

/** The only pictures a saved character may carry: bytes inside it, never an address. */
const INSIDE = /^data:image\/(png|jpeg|webp);base64,/;

/**
 * The character DisPatch keeps for a bot (`rig.kind` 'saved'), checked. Only
 * from this origin's /api/, only JSON, only pictures that are inside it, and
 * only what `stage.check` accepts. Anything else throws.
 */
async function savedRig(url, { win, stage }) {
  const at = new URL(url, win.location.href);
  if (at.origin !== win.location.origin || !at.pathname.startsWith('/api/')) throw new Error('its address is not this DisPatch\'s /api/');
  // (A redirect could leave /api/ or this origin after the address was looked at.)
  const res = await win.fetch(at.href, { credentials: 'same-origin', redirect: 'error' });
  if (!res.ok) throw new Error(`it answered ${res.status}`);
  let raw;
  try { raw = JSON.parse(await res.text()); } catch { throw new Error('it is not JSON'); }
  const images = (raw && raw.images) ?? {};
  // Looked at here as well as by `dataOnly`: a shell's older stage (2.4.0) ignores that option.
  if (typeof images !== 'object' || !Object.values(images).concat(raw?.still || []).every((v) => typeof v === 'string' && INSIDE.test(v))) {
    throw new Error('it has a picture that is not inside it');
  }
  const { rig } = stage.check(raw, { dataOnly: true });
  const view = typeof raw.view === 'string' ? raw.view : '';      // DisPatch keeps in it how much of it shows
  return { rig, view: view || (raw.shape === 'full' ? 'whole' : '') };
}

/**
 * How much of a character shows in the ring, which is round: a name of the stage's views, or the
 * place of a circle in the picture. 'whole' is the widest circle the picture has, not a frame, and
 * this and 'waist' stand low enough to have the chest in them and high enough to keep the top of the head.
 */
export function inRound(rig, view) {
  if (view !== 'whole' && view !== 'waist') return view;
  const own = rig.views?.[view];                      // its frame was set by hand in the maker
  if (own) return { x: own.x, y: own.y, w: own.w };
  const [w, h] = rig.size;
  const art = rig.parts.flatMap((p) => (p.arts ? Object.values(p.arts) : [p.art])).find((a) => a?.face?.head);
  const side = Math.min(w, h);
  if (!art) return view === 'whole' ? { x: w / 2, y: h / 2, w: side } : view;
  const { head } = art.face;
  const [left, top] = art.at || [0, 0];
  const tall = Math.max(head.w, head.h);
  const across = view === 'whole' ? side : Math.min(side, tall * 5.2);        // the stage's own measure for 'waist'
  const inside = (at, size) => Math.max(across / 2, Math.min(size - across / 2, at));
  const low = Math.max(0, Math.min(tall * 1.5, across / 2 - tall * 0.8));
  return { x: inside(left + head.x, w), y: inside(top + head.y + low, h), w: across };
}

/**
 * `ears` (the part `hearing`) as the stage's reader, which calls `down(why)` once when it did not
 * start, falls behind the voice, or the drawing has become slow beside it (`slow`: s for one).
 */
export function watchHearing(ears, down, { slow = SLOW_FRAME_S } = {}) {
  let over = false;
  let quiet = 0;       // s without a mouth shape
  let spent = 0;
  let frames = 0;
  const leave = (why) => { over = true; down(why); return null; };
  return {
    open(node) { ears.open(node); },
    close() { ears.close(); },
    read(dt) {
      if (over) return null;
      if (ears.why) return leave(ears.why);
      const mouth = ears.read(dt);
      if (!ears.on) return mouth;          // still loading
      quiet = mouth === null ? quiet + dt : 0;
      if (quiet > HEARING_BEHIND_S) return leave('it fell behind the voice');
      spent += dt;
      frames += 1;
      if (spent >= SLOW_OVER_S) {
        if (spent / frames > slow) return leave('this device draws too slowly beside it');
        spent = frames = 0;
      }
      return mouth;
    },
  };
}

/**
 * The character for one voice chat. Returns at once; until it has drawn (or if
 * it never does) the ring keeps its `.drive-face`. Every method is safe to
 * call at any time.
 *
 *   state(word)   the page's state word ('auto': follow the sound)
 *   level(v)      the reply's loudness, 0 to 1
 *   hear(v)       the listener's loudness, 0 to 1
 *   words(text)   the phone's own voice begins these words ('' = it is silent again)
 *   stop()        talked over
 *   destroy()     the voice chat closed
 *
 * What is drawn, the first that works: the character DisPatch keeps for this bot
 * (`rig`, saved), the pack animal it names, the pack animal the picture's bytes
 * are, the picture. `rig` and `shellStage` (DisPatch's own loader of the stage
 * part, so the page has one stage) come from a DisPatch that keeps characters;
 * without them this is the picture or the animal its bytes are, as before.
 * `rig: null` is the picture, not read for its bytes. A bot with neither a
 * picture nor a `rig` keeps its letter.
 *
 * `voice` is the player's Web Audio node: the stage listens to it, and `level` is
 * then not used. The mouth takes its shapes from the first of these that works:
 * `hearing`, `lips`, loudness. `late(s)` is told by how many seconds the speakers
 * must run behind `voice`: HEARING_LATE_S while `hearing` reads, else 0. Without
 * the node, or if the stage cannot listen to it, `level` drives the mouth. The
 * phone's own voice has no sound a page can hear: `words` moves the mouth then.
 */
export function createCharacter({
  ring, picture, rig, shellStage = null, voice = null, late = () => {}, load, base, identify = animalFor,
}) {
  const doc = ring.ownerDocument;
  let bot = null;
  let host = null;
  let over = false;
  let listens = false;          // the stage hears the voice itself
  let ears = null;              // `hearing`, while it reads the mouth
  let reading = null;           // the words of the phone's voice, as the stage reads them
  let word = 'connecting';
  const face = () => ring.querySelector('.drive-face');
  function deafen() {
    if (!ears) return;
    ears.destroy();
    ears = null;
    late(0);
  }
  function drop() {
    over = true;
    const b = bot;
    bot = null;
    deafen();
    try { if (b) b.destroy(); } catch { /* its host goes anyway */ }
    if (host) host.remove();
    host = null;
    const f = face();
    if (f) f.hidden = false;
  }
  function fail(error) {
    if (over) return;
    drop();
    console.warn(`voice: no character, the picture stays: ${(error && error.message) || error}`);
  }
  const call = (name, ...args) => {
    if (!bot) return;
    try { bot[name](...args); } catch (e) { fail(e); }
  };
  function hearVoice(core) {
    if (!voice) return;
    try {
      listens = !!bot.audio(voice);
      if (listens) readMouth(core);
    } catch (e) {
      console.warn(`voice: the mouth follows loudness: ${(e && e.message) || e}`);
    }
  }
  /** Mouth shapes from the sound: `hearing`, and `lips` where that does not run. */
  function readMouth(core) {
    const useLips = () => { if (core.lips) bot.lips(core.lips({ from: HEADAUDIO_BASE })); };
    const win = doc.defaultView;
    if (!core.hearing || !win.isSecureContext || !voice.context.audioWorklet || !(win.navigator.hardwareConcurrency >= HEARING_CORES)) {
      useLips();
      return;
    }
    ears = core.hearing({ from: VISEMES_BASE, late: HEARING_LATE_S });
    late(HEARING_LATE_S);
    bot.lips(watchHearing(ears, (why) => {
      console.warn(`voice: mouth shapes from \`lips\` from here on: ${why}`);
      deafen();
      useLips();
    }));
  }
  /** Draw `avatar` in the ring, `view` = how much of it (inRound); throws if it cannot be. */
  async function draw(core, avatar, view = '') {
    host = doc.createElement('span');
    host.className = 'drive-stage';
    host.setAttribute('aria-hidden', 'true');
    ring.insertBefore(host, ring.querySelector('.drive-dot'));
    // (A tap on the picture mutes, wherever it lands: nothing of the character takes the finger here.)
    bot = core.stage(host, { avatar, still: picture, ring: false, touch: false, ...(view ? { view: inRound(avatar, view) } : {}) });
    // A stage from 2.4.2 on says where it failed and a short word for why.
    const named = (error) => {
      const p = bot && bot.problem;
      return p ? new Error(`${(error && error.message) || error} (${p.where}, ${p.word})`) : error;
    };
    let drawn = false;
    let said = null;
    // (A sound it cannot listen to is not the end of the character: `level` still works.
    // What fails before the first drawing is told by `ready`, and the next source is tried.)
    bot.on('error', (e) => {
      if (e && e.where === 'audio') return;
      const error = (e && e.error) || new Error('the stage reported an error');
      if (drawn) fail(named(error)); else said = error;
    });
    const ready = bot.ready;
    hearVoice(core);
    call('state', word);
    drawn = await ready;
    if (over) return false;
    if (!drawn) throw named(said || bot.problem?.error || new Error('it could not be drawn'));
    if (ears && bot.supports?.().lips === false) deafen();      // no mouth: nothing to be late for
    host.dataset.live = '';
    const f = face();
    if (f) f.hidden = true;
    return true;
  }
  /** A source that did not work: its half-made character goes, the next one is tried. */
  function discard() {
    const b = bot;
    bot = null;
    listens = false;
    deafen();
    try { if (b) b.destroy(); } catch { /* its host goes anyway */ }
    if (host) host.remove();
    host = null;
  }
  async function start() {
    if (typeof shellStage === 'function') {
      // If it fails or has no stage, the add-on's own parts load below.
      try { await shellStage(); } catch (e) { console.warn(`voice: DisPatch's stage did not load: ${(e && e.message) || e}`); }
      if (over) return false;
    }
    const core = await loadStage(doc, { load, base });
    if (over) return false;
    const win = doc.defaultView;
    const sources = [];
    if (rig && rig.kind === 'saved') sources.push(() => savedRig(rig.url, { win, stage: core.stage }));
    if (rig && rig.kind === 'animal') {
      sources.push(() => {
        if (!Object.hasOwn(core.stage.rigs, rig.name)) throw new Error('there is no animal of that name');
        return core.stage.rigs[rig.name];
      });
    }
    // The picture is read for its bytes only when nothing above gave a character.
    let animal;
    const match = async () => { if (animal === undefined) animal = await identify(picture, { win }); return animal; };
    // `rig: null` is DisPatch's own word that the bot has no character: it has compared the
    // bytes already. Only a DisPatch that says nothing (undefined) leaves that to us.
    if (picture && rig === null) {
      sources.push(() => picture);
    } else if (picture) {
      if (sources.length) {
        sources.push(async () => { const a = await match(); return a ? core.stage.rigs[a] : null; }, () => picture);
      } else {
        sources.push(async () => { const a = await match(); return (a && core.stage.rigs[a]) || picture; });
      }
    }
    let why = null;
    for (const source of sources) {
      // The line for the source before this one; the last failure has the "no character" line.
      if (why) console.warn(`voice: the next source for the character is tried: ${why.message || why}`);
      why = null;
      try {
        const avatar = await source();
        if (over) return false;
        if (avatar) return await (avatar.rig ? draw(core, avatar.rig, avatar.view) : draw(core, avatar));
      } catch (e) {
        if (over) return false;
        discard();
        why = e;
      }
    }
    if (why) throw why;
    return false;
  }
  // A bot with neither a picture nor a character keeps its letter: there is nothing to draw.
  const ready = picture || rig
    ? start().catch((e) => { fail(e); return false; })
    : Promise.resolve(false);
  return {
    ready,
    state(w) { if (w !== word) { word = w; call('state', w); } },
    level(v) { if (!listens) call('level', v); },
    hear(v) { call('hear', v); },
    words(text) {
      if (reading) { reading.stop(); reading = null; }
      if (!text || !bot || typeof bot.read !== 'function') return;
      call('state', 'auto');              // the words move the mouth, not the state
      reading = bot.read();
      reading.add(text).end();
    },
    // A stage from 2.4.2 on (the one that has `problem`) takes no notice of the
    // player's tail. A shell's older stage starts talking again from it, so it is
    // told once more when the tail is gone.
    stop() { call('stop'); if (listens && bot && !('problem' in bot)) setTimeout(() => call('stop'), FLUSH_MS); },
    destroy() { if (!over) drop(); },
  };
}
