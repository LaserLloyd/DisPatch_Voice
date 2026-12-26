// DisPatch Voice: drive-stage.js: the talking character inside the voice
// chat's ring button (ThemeForge parts `stage`, `rigs`, `animals`, `lips`; the
// copy is in ui-theme/ and is never edited here).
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

/** After stop(): how long the player's node may still sound (its flush, the meter's window). */
export const FLUSH_MS = 250;

/** What `stage` takes from the core (ThemeForge 2.4; DisPatch's older cores lack some). */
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
function loadTag(tag) {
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
  try {
    if (!core.lips) await script('ui-lips.js');
    if (!core.lips) throw new Error('the lips part did not start');
  } catch (e) {
    console.warn(`voice: no mouth shapes, the mouth follows loudness: ${e.message}`);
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

/**
 * The character for one voice chat. Returns at once; until it has drawn (or if
 * it never does) the ring keeps its `.drive-face`. Every method is safe to
 * call at any time.
 *
 *   state(word)   the page's state word ('auto': follow the sound)
 *   level(v)      the reply's loudness, 0 to 1
 *   hear(v)       the listener's loudness, 0 to 1
 *   stop()        talked over
 *   destroy()     the voice chat closed
 *
 * `voice` is the player's Web Audio node: the stage listens to it (and `lips`
 * reads mouth shapes from it), and `level` is then not used. Without it, or if
 * the stage cannot listen to it, `level` drives the mouth.
 */
export function createCharacter({ ring, picture, voice = null, load, base, identify = animalFor }) {
  const doc = ring.ownerDocument;
  let bot = null;
  let host = null;
  let over = false;
  let listens = false;          // the stage hears the voice itself
  let word = 'connecting';
  const face = () => ring.querySelector('.drive-face');
  function drop() {
    over = true;
    const b = bot;
    bot = null;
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
      if (listens && core.lips) bot.lips(core.lips({ from: HEADAUDIO_BASE }));
    } catch (e) {
      console.warn(`voice: the mouth follows loudness: ${(e && e.message) || e}`);
    }
  }
  async function start() {
    const core = await loadStage(doc, { load, base });
    if (over) return false;
    const animal = await identify(picture, { win: doc.defaultView });
    if (over) return false;
    host = doc.createElement('span');
    host.className = 'drive-stage';
    host.setAttribute('aria-hidden', 'true');
    ring.insertBefore(host, ring.querySelector('.drive-dot'));
    bot = core.stage(host, {
      avatar: (animal && core.stage.rigs[animal]) || picture, still: picture, ring: false,
    });
    // (A sound it cannot listen to is not the end of the character: `level` still works.)
    bot.on('error', (e) => { if (!e || e.where !== 'audio') fail((e && e.error) || 'the stage reported an error'); });
    const ready = bot.ready;
    hearVoice(core);
    call('state', word);
    const drawn = await ready;
    if (over) return false;
    if (!drawn) throw new Error('it could not be drawn');
    host.dataset.live = '';
    const f = face();
    if (f) f.hidden = true;
    return true;
  }
  // A bot without a picture keeps its letter: there is nothing to draw.
  const ready = picture
    ? start().catch((e) => { fail(e); return false; })
    : Promise.resolve(false);
  return {
    ready,
    state(w) { if (w !== word) { word = w; call('state', w); } },
    level(v) { if (!listens) call('level', v); },
    hear(v) { call('hear', v); },
    // A stage that listens to the node hears the player's last moments after a
    // stop and starts talking again; it is told once more when they are gone.
    stop() { call('stop'); if (listens) setTimeout(() => call('stop'), FLUSH_MS); },
    destroy() { if (!over) drop(); },
  };
}
