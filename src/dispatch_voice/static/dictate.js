// DisPatch Voice: dictate.js: the microphone in DisPatch's message box. Someone
// speaks, the words stand over the box while they come and go in at the cursor
// at the end. Nothing is ever sent by this file.
//
// The button, the microphone, the line that moves and every state with its words
// are ThemeForge's part `voice` (the copy in ui-theme/, never edited here), which
// stands on the core of DisPatch's own shell, like the parts of drive-stage.js.
// This file gives it the recogniser (/ws/voice-dictate/<thread>, host/dictate.py)
// and the place in the box (`shell.composer`, DisPatch 4.4 of 2026-12-31 and later).

const Q = new URL(import.meta.url).search;
const { t, el, activity } = await import(`./shell.js${Q}`);
const { loadTag, PARTS_BASE } = await import(`./drive-stage.js${Q}`);

/** Quiet after the last word that ends it, in ms: long enough to think of the next sentence. */
export const PAUSE_MS = 3000;
/** Sound goes out in messages of this many samples (100 ms). */
export const SEND_SAMPLES = 1600;
/** Speaking makes no touches: DisPatch's idle lock is told that somebody is here. */
const ACTIVITY_EVERY_MS = 20000;

/** The part `voice` on the shell's core, or an Error that says what is missing. */
export async function loadVoice(doc, { load = loadTag, base = PARTS_BASE, query = Q } = {}) {
  const core = doc.defaultView.UIComponents;
  if (!core || !core.menu || !core.t || core.t('voiceSpeak') === 'voiceSpeak') throw new Error('the ThemeForge core of this DisPatch is too old');
  if (!core.voice) {
    await load(Object.assign(doc.createElement('link'), { rel: 'stylesheet', href: `${base}ui-voice.css${query}` }));
    await load(Object.assign(doc.createElement('script'), { src: `${base}ui-voice.js${query}` }));
    if (!core.voice) throw new Error('the voice part did not start');
  }
  return core.voice;
}

export function dictateUrl(loc, threadId) {
  return `${loc.protocol === 'https:' ? 'wss' : 'ws'}://${loc.host}/ws/voice-dictate/${encodeURIComponent(threadId)}`;
}

/**
 * One run of the recogniser over `sound` (an async iterable of Int16Array; it can
 * be read again from its start). Yields all words so far, at last the final ones,
 * and tells `still` how long it has been quiet: the server knows speech from noise.
 */
export async function* recognise(url, sound, { signal, still = () => {}, WS = globalThis.WebSocket }) {
  const got = []; let over = null, wake = () => {};
  const ws = new WS(url); ws.binaryType = 'arraybuffer';
  const opened = new Promise((ok) => { ws.onopen = ok; });
  const closed = new Promise((ok) => {
    ws.onclose = (e) => { over = over || Object.assign(new Error(`the dictation socket closed (${e.code} ${e.reason})`), { code: e.code, reason: e.reason }); ok(); wake(); };
  });
  ws.onmessage = ({ data }) => { got.push(JSON.parse(data)); wake(); };
  const leave = () => { over = over || new Error('left'); ws.close(); };
  signal.addEventListener('abort', leave, { once: true });
  (async () => {
    let part = [], n = 0;
    const flush = () => {
      if (!n) return;
      const all = new Int16Array(n); let at = 0;
      for (const p of part) { all.set(p, at); at += p.length; }
      ws.send(all.buffer); part = []; n = 0;
    };
    await Promise.race([opened, closed]);
    for await (const piece of sound) {
      if (over) return;
      part.push(piece); n += piece.length;
      if (n >= SEND_SAMPLES) flush();
    }
    if (over) return;
    flush(); ws.send('{"type":"end"}');
  })();
  try {
    for (;;) {
      while (got.length) {
        const m = got.shift();
        if (m.type === 'quiet') { still(m.ms); continue; }
        yield m.text;
        if (m.type === 'final') return;
      }
      if (over) throw over;
      await new Promise((ok) => { wake = ok; });
    }
  } finally {
    signal.removeEventListener('abort', leave);
    leave();
  }
}

/**
 * The recogniser as the part `voice` wants it. A line that breaks while someone
 * speaks does not stop them: the recording goes on, and all of it is heard again
 * from the start once they are done. Only if that fails too is it "Try again".
 */
export function recogniser(threadId, { run = recognise, url = () => dictateUrl(globalThis.location, threadId()) } = {}) {
  return Object.assign(async function* (sound, { signal, still = () => {} }) {
    const to = url();
    try { yield* run(to, sound, { signal, still }); return; } catch (e) {
      if (signal.aborted || (e.code === 1013 && !/failed/.test(e.reason || ''))) throw e;     // switched off or busy: nothing a second try changes
      console.warn(`voice: ${e.message}; the recording is heard again at its end`);
    }
    still();                            // nobody tells any more: the part listens for itself
    for await (const piece of sound) void piece;
    yield* run(to, sound, { signal });
  }, { live: true });
}

/** Why it failed, in the words the voice chat uses for the same. */
export function failedWords(e) {
  if (!e || e.code !== 1013) return '';
  if (/^Voice is turned off/i.test(e.reason)) return t('drive.err_voice_off');
  return /busy/i.test(e.reason) ? t('drive.err_busy') : '';
}

/**
 * The button in the message box. `refresh({ on, thread })` after anything that
 * decides whether it is there; `dispose()` takes it all away.
 */
export function createDictation(shell, { load = loadVoice, doc = globalThis.document } = {}) {
  const box = shell.composer;
  const none = { refresh() {}, dispose() {}, get voice() { return null; } };
  if (!box) return none;
  const slot = el('span', { class: 'dictate-slot' }), bar = el('div', { class: 'dictate-bar' });
  let voice = null, loading = false, want = false, open = null, dead = false, ticker = 0, put = [];
  const thread = () => { const th = shell.activeThread(); return th ? th.id : null; };
  // The voice chat covers the page and has the microphone: `drive-open` stands on the body for as long.
  const calling = () => doc.body.classList.contains('drive-open');
  const watch = new doc.defaultView.MutationObserver(() => paint());
  watch.observe(doc.body, { attributes: true, attributeFilter: ['class'] });

  function paint() {
    if (!voice) return;
    const now = thread();
    if (now !== open) { open = now; if (voice.state === 'listening') voice.stop(); }      // what is said from here on was not meant for that chat
    const off = !want || calling() || !thread();
    if (voice.disabled !== off) voice.disabled = off;
    slot.hidden = !want || !thread();
  }

  async function begin() {
    if (voice || loading) return;
    loading = true;
    try {
      const make = await load(doc);
      if (dead) return;
      put = [box.addAction(slot), box.addBar(bar)];
      voice = make(box.field(), {
        transcribe: recogniser(thread),
        place: { button: slot, above: bar },
        chat: thread,
        elsewhere(text, id) {
          box.editDraft(id, (before) => make.sums.glue(before, text));
          shell.toast(t('drive.dictation_kept'));
        },
        pause: PAUSE_MS,
        failed: failedWords,
        onState(state) {
          clearInterval(ticker);
          if (state !== 'listening') return;
          activity(); ticker = setInterval(activity, ACTIVITY_EVERY_MS);
        },
      });
      paint();
    } catch (e) {
      console.warn(`voice: no microphone in the message box: ${e.message}`);
    } finally { loading = false; }
  }

  return {
    refresh(on) { want = !!on; if (want) begin(); paint(); },
    dispose() { dead = true; watch.disconnect(); clearInterval(ticker); if (voice) voice.destroy(); voice = null; for (const off of put) off(); },
    get voice() { return voice; },
  };
}
