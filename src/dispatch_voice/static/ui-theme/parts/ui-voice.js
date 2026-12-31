/* GENERATED part ui-voice.js: ThemeForge 2.6.2, drop-in bundle (ui-theme/).
   https://github.com/LaserLloyd/ThemeForge . Do not edit this copy: update the whole
   folder (python ui-theme/update.py) and keep app styles in the app.
   body sha256: d8cb3070d49f3f74 */
/* ui-voice.js: a microphone button that turns speech into words of a field (optional part of ThemeForge; needs ui-components.js,
   ui-menus.js and ui-voice.css). No recogniser comes with it, and nothing is sent anywhere the app does not name. Directions: docs/parts/voice.md

     UIComponents.voice(composer, { transcribe: UIComponents.voice.post('/api/transcribe') });
     UIComponents.voice(document.querySelector('#note'), { transcribe: async (file, { signal, language }) => 'the words' });

   The sound is worked on in the browser's audio thread, which runs this same file. */
(function (global) {
  'use strict';
  /* ---- The sound: whatever rate the microphone has, made into 16 000 samples a second, 16 bit, in pieces of 20 ms ----
     A page that asks for 16 kHz itself fails in some browsers, and a headset by radio gives 8 or 16 kHz, so it is worked out here: each
     sample is a weighted mean of its neighbours that leaves out what is too high to be kept. This file runs in the audio thread as well. */
  const RATE = 16000, FRAME = 320, STEPS = 32;
  function ear(rate, give) {
    const ratio = rate / RATE, cut = .46 * Math.min(rate, RATE) / rate, half = Math.ceil(4 / cut), size = 2 * half;
    const table = Array.from({ length: STEPS + 1 }, (_, p) => {
      const row = new Float32Array(size); let sum = 0;
      for (let k = 0; k < size; k++) {
        const x = k - half + 1 - p / STEPS, w = Math.abs(x) >= half ? 0 : .42 + .5 * Math.cos(Math.PI * x / half) + .08 * Math.cos(2 * Math.PI * x / half);
        row[k] = w * (x ? Math.sin(2 * Math.PI * cut * x) / (Math.PI * x) : 2 * cut); sum += row[k];
      }
      return row.map((v) => v / sum);
    });
    const ring = new Float32Array(size);
    let count = 0, at = 0, piece = new Int16Array(FRAME), used = 0;
    function push(samples) {
      for (let i = 0; i < samples.length; i++) {
        ring[count++ % size] = samples[i];
        while (Math.floor(at) + half < count) {
          const from = Math.floor(at), row = table[Math.round((at - from) * STEPS)]; let sum = 0;
          for (let k = 0; k < size; k++) { const n = from - half + 1 + k; if (n >= 0) sum += row[k] * ring[n % size]; }
          piece[used++] = Math.max(-1, Math.min(1, sum)) * 32767; at += ratio;
          if (used === FRAME) { give(piece); piece = new Int16Array(FRAME); used = 0; }
        }
      }
    }
    return { push, end() { push(new Float32Array(half)); if (used) give(piece.slice(0, used)); used = 0; } };
  }
  function thread() {
    global.registerProcessor('ui-voice', class extends global.AudioWorkletProcessor {
      constructor() {
        super(); this.on = true;
        this.ear = ear(global.sampleRate, (piece) => this.port.postMessage(piece, [piece.buffer]));
        this.port.onmessage = () => { this.on = false; this.ear.end(); this.port.postMessage(null); };
      }
      process(inputs) { if (this.on && inputs[0][0]) this.ear.push(inputs[0][0]); return this.on; }
    });
  }

  /* wav(pieces): a file every recogniser reads. */
  function wav(pieces) {
    const n = pieces.reduce((s, p) => s + p.length, 0), out = new DataView(new ArrayBuffer(44 + 2 * n)), word = (at, s) => [...s].forEach((c, i) => out.setUint8(at + i, c.charCodeAt(0)));
    word(0, 'RIFF'); out.setUint32(4, 36 + 2 * n, true); word(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
    out.setUint32(24, RATE, true); out.setUint32(28, 2 * RATE, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true); word(36, 'data'); out.setUint32(40, 2 * n, true);
    let at = 44; pieces.forEach((p) => { for (let i = 0; i < p.length; i++, at += 2) out.setInt16(at, p[i], true); });
    return out.buffer;
  }

  /* hearing(): is somebody speaking? Measured against the noise of the room, which it goes on learning. Give it one piece after another:
     { db, speech, still }, still being the ms of quiet so far. It begins 9 dB over the noise for 60 ms and ends under 6 dB for 200 ms. */
  function hearing() {
    let first = [], floor = null, loud = 0, quiet = 0, speech = false, since = 0, recent = [];
    return (piece) => {
      let sum = 0; for (let i = 0; i < piece.length; i++) sum += piece[i] * piece[i];
      const db = 10 * Math.log10(sum / piece.length / 1073741824 + 1e-12);
      if (floor === null) {                                              // who speaks at once must not count as the noise
        first.push(db); if (first.length < 15 && db < -38) return { db, speech, still: 0 };
        floor = Math.max(-70, Math.min(-38, ...first)); first = null;
      }
      loud = db > floor + 9 ? loud + 1 : 0; quiet = db < floor + 6 ? quiet + 1 : 0;
      if (!speech && loud > 2) speech = true; else if (speech && quiet > 9) speech = false;
      recent.push(db); if (recent.length > 150) recent.shift();
      if (db < floor + 6) { since = 0; floor = Math.max(-70, floor + (db < floor ? .05 : .01) * (db - floor)); }
      else if (++since > 250) floor += .01 * Math.max(0, Math.min(...recent) - floor);          // the room itself got louder
      return { db, speech, still: quiet * 20 };
    };
  }
  if (typeof global.registerProcessor === 'function') { thread(); return; }
  const UI = global.UIComponents;
  if (!UI || !UI.menu) { global.console.error('ui-voice.js needs ui-components.js and ui-menus.js of the same release before it'); return; }
  if (UI.voice) return;
  const doc = global.document, { node, t } = UI;
  const all = new WeakMap(), chosen = UI.keep('ui-voice-microphone');
  const HOLD = 350, AWAY = 72, TAIL = 160;      // ms that make a press a hold; px of sliding away; ms still heard after letting go
  let speaking = null;                          // one at a time has the microphone

  /* ---- Recognisers: what makes words of the sound ----
     The app's own: transcribe(file, { signal, language, seconds }) gives the text, or one text after another, each being all words so
     far. With fn.live it is called when listening begins and gets the pieces as they come. With fn.own it has the microphone itself. */

  /* A row that is filled at one end and read at the other, as often as one likes. */
  function row() {
    const parts = []; let over = false, bad = null, waiting = [];
    const stir = () => { const w = waiting; waiting = []; w.forEach((f) => f()); };
    return { parts, add(p) { parts.push(p); stir(); }, end() { over = true; stir(); }, fail(e) { bad = e; stir(); },
      async *[Symbol.asyncIterator]() { for (let i = 0; ; i++) { while (i >= parts.length) { if (bad) throw bad; if (over) return; await new Promise((ok) => waiting.push(ok)); } yield parts[i]; } } };
  }

  /* Scripts without blanks between words, and signs that stand close to what is before or after them. */
  const CLOSE = '\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Thai}\\p{Script=Lao}\\p{Script=Khmer}\\p{Script=Myanmar}\\u3000-\\u303f\\uff00-\\uffef';
  const AFTER = new RegExp('[\\s(\\[{«“‘"\'/@#¿¡' + CLOSE + ']$', 'u'), BEFORE = new RegExp('^[\\s.,;:!?…)\\]}»”’%،؛؟' + CLOSE + ']', 'u');
  const gap = (before, text) => (before && text && !AFTER.test(before) && !BEFORE.test(text) ? ' ' : '');
  const glue = (a, b) => a + gap(a, b) + b;

  /* post(address, options): sends the recording to a server as a form, the way most speech servers take it. */
  function post(address, options = {}) {
    const o = Object.assign({ field: 'file', fields: {}, method: 'POST', credentials: 'same-origin' }, options);
    return async (file, { signal, language }) => {
      const body = new FormData(); body.append(o.field, file, file.name);
      Object.entries(Object.assign({ language: language.split('-')[0] }, o.fields)).forEach(([k, v]) => { if (v !== null && v !== undefined) body.append(k, v); });
      const answer = await global.fetch(address, { method: o.method, credentials: o.credentials, headers: typeof o.headers === 'function' ? await o.headers() : o.headers, body, signal });
      if (!answer.ok) throw Object.assign(new Error('The server answered ' + answer.status), { status: answer.status, answer });
      if (o.read) return o.read(answer);
      return /json/.test(answer.headers.get('content-type')) ? (await answer.json()).text : answer.text();
    };
  }

  /* browser(): the browser's own speech recognition, or null where it has none. It listens by itself and ends whenever it likes, so it is
     started again until the person is done. */
  const WRONG = { 'not-allowed': 'NotAllowedError', 'audio-capture': 'NotFoundError' };
  function browser({ local = false } = {}) {
    const R = global.SpeechRecognition || global.webkitSpeechRecognition;
    if (!R || (local && !('processLocally' in R.prototype))) return null;
    const listen = (sound, { signal, language, opened, heard }) => {
      const out = row(); let rec = null, had = '', got = '', over = false, bad = null;
      const quit = (how) => { over = true; if (rec) rec[how](); else out.end(); };
      const go = () => {
        if (over) { out.end(); return; }
        rec = new R(); rec.lang = language; rec.continuous = true; rec.interimResults = true; if (local) rec.processLocally = true;
        rec.onstart = opened; rec.onspeechstart = heard;
        rec.onresult = (e) => { got = [...e.results].map((r) => r[0].transcript).join('').trim(); heard(); out.add(glue(had, got)); };
        rec.onerror = (e) => { if (e.error !== 'no-speech' && e.error !== 'aborted') bad = Object.assign(new Error('Speech recognition: ' + e.error), { name: WRONG[e.error] || 'Error' }); };
        rec.onend = () => { rec = null; had = glue(had, got); got = ''; if (bad) out.fail(bad); else if (over) out.end(); else global.setTimeout(go, 120); };
        rec.start();
      };
      try { go(); } catch (e) { out.fail(e); }
      (async () => { for await (const piece of sound) void piece; quit('stop'); })();
      signal.addEventListener('abort', () => quit('abort'), { once: true });
      return out;
    };
    return Object.assign(listen, { live: true, own: true });
  }
  /* ---- The microphone ----
     capture({ device, format, onPiece, onGone }): called inside the press, because some browsers wake the sound only there.
     { stream, ready, wake(), use(device), end() → the recording in the browser's own form or null, drop() } */
  const FILE = doc.currentScript && doc.currentScript.src;
  const FORMS = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'];
  const media = () => global.navigator.mediaDevices;
  /* The audio thread runs this same file; where the page does not know its address, a copy of what it needs. */
  const ownCode = () => (FILE ? FILE : URL.createObjectURL(new Blob(['(function (global) { const RATE = ' + RATE + ', FRAME = ' + FRAME + ', STEPS = ' + STEPS + ';' + ear + thread + 'thread(); })(globalThis);'], { type: 'text/javascript' })));

  function capture({ device, format, onPiece, onGone }) {
    const wanted = (id) => Object.assign({ channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true }, id && { deviceId: { exact: id } });
    // One that was chosen and is not plugged in today gives way to the device's own choice.
    const ask = (id) => media().getUserMedia({ audio: wanted(id) }).catch((e) => { if (id && /^(Overconstrained|NotFound)Error$/.test(e.name)) return media().getUserMedia({ audio: wanted('') }); throw e; });
    const Context = global.AudioContext || global.webkitAudioContext, ctx = new Context(), wake = () => { if (ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {}); };
    const session = global.navigator.audioSession, was = session && session.type;      // Safari: play and listen at once
    let over = false, from = null, mouthpiece = null, tape = null, bits = [], ended = null;
    if (session) try { session.type = 'play-and-record'; } catch (e) { /* not this one */ }
    wake(); ctx.addEventListener('statechange', wake);
    const letGo = (s) => { if (s) s.getTracks().forEach((q) => { q.onended = null; q.stop(); }); };
    function join(stream) {
      const old = me.stream; if (from) from.disconnect(); letGo(old);
      me.stream = stream; from = ctx.createMediaStreamSource(stream); from.connect(mouthpiece); if (tape) from.connect(tape.to);
      stream.getAudioTracks()[0].onended = onGone;
    }
    const me = {
      stream: null, wake,
      ready: (async () => {
        const code = ctx.audioWorklet.addModule(ownCode()); code.catch(() => {});
        const stream = await ask(device); if (over) { letGo(stream); return; }
        me.stream = stream; await code; if (over) return;
        mouthpiece = new global.AudioWorkletNode(ctx, 'ui-voice', { channelCount: 1, channelCountMode: 'explicit' });
        mouthpiece.port.onmessage = ({ data }) => { if (data) onPiece(data); else if (ended) ended(); };
        if (format === 'browser') {
          const to = ctx.createMediaStreamDestination(), type = FORMS.find((f) => global.MediaRecorder.isTypeSupported(f));
          tape = { to, rec: new global.MediaRecorder(to.stream, Object.assign({ audioBitsPerSecond: 32000 }, type && { mimeType: type })) };
          tape.rec.ondataavailable = (e) => bits.push(e.data); tape.rec.start();
        }
        const first = me.stream; me.stream = null; join(first);
      })(),
      async use(id) { const next = await ask(id); if (over) letGo(next); else join(next); },
      async end() {
        const last = mouthpiece && ctx.state === 'running' ? new Promise((ok) => { ended = ok; mouthpiece.port.postMessage('end'); global.setTimeout(ok, 300); }) : null;
        await last;
        let blob = null;
        if (tape && tape.rec.state !== 'inactive') { const stopped = new Promise((ok) => { tape.rec.onstop = ok; }); tape.rec.stop(); await stopped; blob = new Blob(bits, { type: tape.rec.mimeType }); }
        me.drop(); return blob;
      },
      drop() {
        if (over) return; over = true;
        letGo(me.stream); me.stream = null; ctx.removeEventListener('statechange', wake); if (from) from.disconnect();
        ctx.close().catch(() => {}); if (session) try { session.type = was; } catch (e) { /* as above */ }
      }
    };
    me.ready.catch(() => me.drop());
    return me;
  }
  /* ---- The line that moves with the voice: what was said last stands at the end, older sound goes away to the start ---- */
  const BAR = 80;                                                         // ms of sound in one bar
  const height = (db) => Math.max(0, Math.min(1, (db + 58) / 52));
  function wave() {
    const canvas = node('canvas', { class: 'ui-voice__wave', 'aria-hidden': 'true' }), bars = [];
    let at = 0, frame = 0;
    function draw() {
      const w = canvas.clientWidth, h = canvas.clientHeight, k = global.devicePixelRatio || 1; if (!w) return;
      if (canvas.width !== Math.round(w * k)) { canvas.width = Math.round(w * k); canvas.height = Math.round(h * k); }
      const g = canvas.getContext('2d'), look = global.getComputedStyle(canvas), step = 5, slide = Math.min(1, (global.performance.now() - at) / BAR) * step, rtl = look.direction === 'rtl';
      g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h); g.fillStyle = look.color;
      if (UI.still()) {                                                   // less motion: one bar that says how loud it is
        g.globalAlpha = .25; g.beginPath(); g.roundRect(0, h / 2 - 2, w, 4, 2); g.fill(); const wide = w * Math.max(0, ...bars.slice(-4));
        g.globalAlpha = 1; g.beginPath(); g.roundRect(rtl ? w - wide : 0, h / 2 - 2, wide, 4, 2); g.fill(); return;
      }
      for (let i = 0; i * step < w + step; i++) {
        const v = bars[bars.length - 1 - i], tall = v === undefined ? 2 : Math.max(2, v * h), x = w - i * step - slide;
        g.globalAlpha = v === undefined ? .35 : 1; g.beginPath(); g.roundRect(rtl ? w - x - 3 : x, (h - tall) / 2, 3, tall, 1.5); g.fill();
      }
    }
    const run = () => { draw(); frame = global.requestAnimationFrame(run); };
    return {
      node: canvas, add(db) { bars.push(height(db)); at = global.performance.now(); if (bars.length > 600) bars.shift(); if (frame && UI.still()) { if (bars.length % 4 === 0) draw(); } },
      go() { if (frame) return; if (UI.still()) { frame = -1; draw(); } else run(); }, end() { if (frame > 0) global.cancelAnimationFrame(frame); frame = 0; }
    };
  }
  /* A word of an input method (Japanese, Chinese, Korean; on many phones every word) that is still being written in the field.
     then(): at once, or when that word has ended, and then behind it. Text put in meanwhile would take its place. A phone's keyboard
     leaves every word open until a blank comes: a word nobody has touched for a second is finished here. */
  function wording(field) {
    let on = false, last = '', waits = [], look = 0, touched = 0;
    const seen = (e) => { last = field.value; touched = Date.now(); if (e.type === 'compositionstart') on = true; else if (!e.isComposing) over(); };
    function over() {
      if (!on) return;
      on = false; global.clearInterval(look); const now = waits; waits = []; if (!now.length) return;
      // The input method may have marked the word: what comes now goes behind it.
      global.setTimeout(() => { const end = field.selectionEnd; if (end !== field.selectionStart) field.setSelectionRange(end, end); now.forEach((f) => f()); }, 0);
    }
    // An app that puts another text in the field, as for another conversation, ends the word without an event.
    const now = () => { if (on && field.value !== last) over(); return on; };
    const rest = () => {
      if (!now() || Date.now() - touched < 1000) return;
      const had = doc.activeElement === field; field.blur(); over(); if (had) field.focus({ preventScroll: true });      // leaving the field keeps the word as it stands
    };
    const all = [['compositionstart', seen], ['input', seen], ['compositionend', over], ['blur', over]];
    all.forEach(([type, f]) => field.addEventListener(type, f));
    return { get on() { return now(); }, then(f) { if (!now()) { f(); return; } waits.push(f); global.clearInterval(look); look = global.setInterval(rest, 100); }, off() { global.clearInterval(look); all.forEach(([type, f]) => field.removeEventListener(type, f)); } };
  }
  /* ---- Where the button stands and where the words go: the part composer, a text field, or any element ---- */
  /* Typed at the cursor, so that the browser's own step back takes it out again. */
  const coarse = () => global.matchMedia('(pointer: coarse)').matches;
  function type(field, text, been) {
    let from = null, to = null; try { from = field.selectionStart; to = field.selectionEnd; } catch (e) { /* a kind of field without a cursor */ }
    if (to === 0 && !been) field.setSelectionRange(from = to = field.value.length, to);         // nobody put the cursor anywhere yet
    if (from === null) { field.value = glue(field.value, text); field.dispatchEvent(new global.Event('input', { bubbles: true })); return; }
    const was = field.value, all = gap(was.slice(0, from), text) + text + (/^[\p{L}\p{N}]/u.test(was.slice(to)) ? gap(text, was.slice(to)) : '');
    // A finger that spoke does not want the keyboard over the page, and who writes in another field meanwhile is left there.
    const now = doc.activeElement, other = now && now !== field && (now.isContentEditable || now.matches('input, textarea, select'));
    if (now === field || !(other || coarse())) field.focus({ preventScroll: true });
    if (doc.activeElement === field) { try { doc.execCommand('insertText', false, all); } catch (e) { /* not in this browser */ } }
    if (field.value === was) { field.setRangeText(all, from, to, 'end'); field.dispatchEvent(new global.Event('input', { bubbles: true })); }
  }
  function placeOf(to, button, o) {
    if (to.slots && to.insert) {
      to.slots.voice.append(button); const word = wording(to.field);
      return { root: to.node, above: to.slots.above, mark: () => to.chat, off() { word.off(); button.remove(); },
        write: (text, chat) => word.then(() => {
          if (chat === to.chat) { to.insert(gap(to.text.slice(0, to.field.selectionStart), text) + text, { focus: doc.activeElement === to.field || !coarse() }); return; }
          const now = to.chat; to.chat = chat; to.text = glue(to.text, text); to.chat = now;          // said for the conversation that was open then
        }) };
    }
    if (to.matches('input, textarea')) {
      let been = doc.activeElement === to; const seen = () => { been = true; }, mark = () => (o.chat ? o.chat() : null), word = wording(to); to.addEventListener('focus', seen);
      const write = (text, chat) => word.then(() => { if (chat === mark()) type(to, text, been); else o.elsewhere(text, chat); });           // said for the conversation that was open then
      if (o.place) {                                                       // the app's own box: the field stays as and where it is
        const above = o.place.above; let root = above; o.place.button.append(button); while (!root.contains(button)) root = root.parentElement;
        return { root, above, own: true, mark, write, off() { word.off(); to.removeEventListener('focus', seen); button.remove(); } };
      }
      const root = node('div', { class: 'ui-voice' + (to.matches('textarea') ? ' ui-voice--tall' : '') }), line = node('div', { class: 'ui-voice__field' });
      to.replaceWith(root); line.append(to, button); root.append(line);
      return { root, above: root, mark, write, off() { word.off(); to.removeEventListener('focus', seen); root.replaceWith(to); } };
    }
    const root = node('div', { class: 'ui-voice' }, button); to.append(root);
    return { root, above: root, mark: () => null, write() {}, off() { root.remove(); } };
  }

  /* voice(to, options): see docs/parts/voice.md. */
  function voice(to, options = {}) {
    if (all.has(to)) return all.get(to);
    const o = Object.assign({ pause: 2000, format: 'wav', hush: [] }, options), hush = [].concat(o.hush || []);
    const button = node('button', { class: 'ui-btn ui-btn--ghost ui-btn--icon ui-voice__button', type: 'button' });
    const strip = node('div', { class: 'ui-voice__strip', role: 'group' }), place = placeOf(to, button, o);
    strip.classList.toggle('ui-voice__strip--box', !!place.own);
    let state = 'idle', kind = '', wrong = null, run = null, off = false, many = false, watched = null;

    const language = () => (typeof o.language === 'function' ? o.language() : o.language) || UI.locale();
    const active = () => state === 'asking' || state === 'listening';

    /* ---- What is seen ---- */
    const WORDS = { refused: 'voiceRefused', missing: 'voiceMissing', insecure: 'voiceInsecure', broken: 'voiceBroken', failed: 'voiceFailed', empty: 'voiceEmpty' };
    const sign = (icon, key, press2, look = 'ui-btn--ghost') => node('button', { class: 'ui-btn ui-btn--sm ui-btn--icon ' + look, type: 'button', 'aria-label': t(key, place.root), title: t(key, place.root), on: { click: press2 } }, UI.icon(icon));
    const said = node('p', { class: 'ui-voice__said', dir: 'auto' }), hint = node('p', { class: 'ui-voice__hint' }), time = node('span', { class: 'ui-voice__time', role: 'timer', 'aria-live': 'off' });
    let line = null, done = null;
    function why() {
      if (kind !== 'failed') return t(WORDS[kind], place.root);
      const own = typeof o.failed === 'function' ? o.failed(wrong) : o.failed; return own || t(run && run.own ? 'waitFailed' : 'voiceFailed', place.root);
    }
    function words() {
      const now = run ? run.said : ''; if (said.textContent !== now) { said.textContent = now; said.scrollTop = said.scrollHeight; } said.hidden = !now;
      let more = '';
      if (state === 'asking') more = run.prompt ? 'voiceAsking' : '';
      else if (state === 'listening') more = run.away ? 'voiceAway' : run.long ? 'voiceLetGo' : !run.heard && !run.own && run.seconds >= 6 ? 'voiceNothing' : '';
      hint.textContent = more ? t(more, place.root) : ''; hint.hidden = !more; strip.toggleAttribute('data-ui-away', !!(run && run.away && active()));
    }
    function clock() { const s = Math.floor(run.seconds), text = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); if (time.textContent !== text) { time.textContent = text; words(); } }
    function draw() {
      const held = strip.contains(doc.activeElement), listening = state === 'listening';
      if (line && !listening) { line.end(); line = null; }
      place.root.dataset.uiVoice = button.dataset.uiVoice = state;
      const name = t(active() ? 'voiceStop' : 'voiceSpeak', place.root), icon = active() && !run.long ? 'square' : 'mic';
      button.setAttribute('aria-label', name); button.title = active() ? name : t('voiceHint', place.root);
      if (button.dataset.sign !== icon) { button.dataset.sign = icon; button.replaceChildren(UI.icon(icon)); }
      if (state === 'working') button.setAttribute('aria-disabled', 'true'); else button.removeAttribute('aria-disabled');
      button.disabled = off; if (!listening) button.style.removeProperty('--ui-voice-level');
      if (state === 'idle') { strip.remove(); if (held) button.focus({ preventScroll: true }); return; }
      strip.setAttribute('aria-label', t('voiceLabel', place.root)); strip.dataset.state = state;
      const away = !(run && run.long && listening) && sign('x', 'cancel', () => cancel()); done = null;      // a held finger can press nothing else
      if (state === 'failed') {
        const again = kind === 'failed' && !(run && run.own) ? 'faultRetry' : 'voiceAgain';
        strip.replaceChildren(node('div', { class: 'ui-voice__line' }, UI.icon(kind === 'empty' ? 'info' : 'triangle-alert'), node('p', { class: 'ui-voice__why', text: why() }), away), said, node('div', { class: 'ui-voice__acts' },
          kind !== 'insecure' && node('button', { class: 'ui-btn ui-btn--sm', type: 'button', on: { click: retry } }, UI.icon('refresh-cw'), t(again, place.root)),
          kind === 'failed' && run && run.said && node('button', { class: 'ui-btn ui-btn--sm ui-btn--ghost', type: 'button', on: { click: () => give(run.said) } }, UI.icon('check'), t('voiceUse', place.root))));
      } else if (listening) {
        if (!line) { line = wave(); }
        done = sign('check', 'voiceDone', () => stop(), 'ui-btn--primary ui-voice__done');
        strip.replaceChildren(node('div', { class: 'ui-voice__line' }, away, node('span', { class: 'ui-dot ui-voice__dot', 'aria-hidden': 'true' }), run.own ? node('span', { class: 'ui-voice__word', text: t('waitListening', place.root) }) : line.node, time,
          many && !run.own && !run.long && sign('sliders-horizontal', 'voiceMicrophone', choose), !run.long && done), said, hint);
      } else strip.replaceChildren(node('div', { class: 'ui-voice__line' }, away, node('span', { class: 'ui-spinner', 'aria-hidden': 'true' }), node('span', { class: 'ui-voice__word', text: t(state === 'working' ? 'voiceWorking' : 'voiceOpening', place.root) })), said, hint);
      words(); if (!strip.isConnected) place.above.append(strip);
      if (line && !run.own) line.go();
      if (held) (strip.querySelector('.ui-voice__acts button') || strip.querySelector('button')).focus({ preventScroll: true });
    }
    function set(next, more = '', error = null) {
      state = next; kind = more; wrong = error; draw();
      const say = { listening: 'waitListening', working: 'voiceWorking' }[next];
      UI.announce(next === 'failed' ? why() : say ? t(say, place.root) : '', place.root);
      if (o.onState) o.onState(next, more, error);
    }

    /* ---- Sound of the page itself: it waits while somebody speaks, and goes on after ---- */
    const sounding = (x) => ('paused' in x ? !x.paused : !!x.playing);
    const silence = (mine) => hush.forEach((x) => { if (sounding(x)) { mine.held.add(x); x.pause(); } });
    const release = (mine) => { mine.held.forEach((x) => Promise.resolve(x.play()).catch(() => {})); mine.held.clear(); };

    /* ---- Listening ---- */
    function start({ hold = false } = {}) {
      if (off || active() || state === 'working') return;
      if (speaking && speaking !== me) speaking.stop();
      const mine = run = { hold, own: !!o.transcribe.own, stopper: new AbortController(), pieces: row(), seconds: 0, quiet: 0, heard: false, said: '', long: false, held: new Set(), chat: place.mark(), began: 0, words: null, file: null, away: false, capture: null, prompt: false, tick: 0 };
      if (!global.isSecureContext || (!mine.own && !(media() && media().getUserMedia))) { set('failed', 'insecure'); return; }
      speaking = me; silence(mine); set('asking');
      if (global.navigator.permissions) global.navigator.permissions.query({ name: 'microphone' }).then((p) => {
        if (watched !== p) { if (watched) watched.onchange = null; watched = p; p.onchange = () => { if (p.state === 'granted' && state === 'failed' && kind === 'refused') cancel(); }; }
        if (run === mine && p.state === 'prompt') { mine.prompt = true; if (state === 'asking') words(); }
      }).catch(() => {});                                                  // not every browser tells
      if (mine.own) {                                                      // it has the microphone itself and says only when it hears something
        const beat = () => { mine.seconds = (global.performance.now() - mine.began) / 1000; silence(mine); clock(); rest(mine, 100); };
        const opened = () => { if (run === mine && state === 'asking') { mine.began = global.performance.now(); mine.tick = global.setInterval(beat, 100); set('listening'); clock(); } };
        listen(mine, { opened, heard: () => { mine.heard = true; mine.quiet = 0; } }); return;
      }
      const sense = hearing(); let four = -99, count = 0;
      const onPiece = (piece) => {
        if (run !== mine) return;
        mine.pieces.add(piece); mine.seconds += piece.length / RATE; if (!active()) return;
        if (state === 'asking') { set('listening'); if (o.transcribe.live) listen(mine, { still: (ms) => { mine.told = ms; mine.toldAt = mine.seconds; } }); }
        const { db, speech, still } = sense(piece); four = Math.max(four, db);
        const told = typeof mine.told === 'number';                       // a recogniser that knows speech from noise is believed
        if (told ? !mine.told : speech) { if (!mine.heard) { mine.heard = true; words(); } mine.quiet = told ? 0 : still; }
        if (++count % 4 === 0) { line.add(four); button.style.setProperty('--ui-voice-level', height(four).toFixed(2)); four = -99; silence(mine); }
        clock(); if (told && mine.told) { mine.quiet = mine.told + (mine.seconds - mine.toldAt) * 1000; rest(mine, 0); } else if (!told && !speech) rest(mine, piece.length / RATE * 1000);
      };
      try { mine.capture = capture({ device: chosen.get() || '', format: o.format, onPiece, onGone: () => { if (run === mine) stop(); } }); } catch (e) { lost(mine, e); return; }
      mine.capture.ready.then(() => {
        if (run !== mine || !media().enumerateDevices) return;
        devices().then((list) => { const more = list.length > 1; if (more !== many) { many = more; if (state === 'listening') draw(); } });
      }, (e) => lost(mine, e));
    }
    /* A pause after the last word ends it. While the button is held, letting go does. */
    function rest(mine, ms) {
      if (!mine.heard || mine.hold || !o.pause) return;
      mine.quiet += ms; if (done) done.style.setProperty('--ui-voice-pause', String(Math.max(0, Math.min(1, (mine.quiet - o.pause * .3) / (o.pause * .7))).toFixed(2)));
      if (mine.quiet >= o.pause && state === 'listening') { mine.paused = true; stop(); }
    }
    function close(mine) { global.clearInterval(mine.tick); if (mine.capture) mine.capture.drop(); if (speaking === me) speaking = null; release(mine); }
    function lost(mine, e) {
      if (run !== mine) return;
      close(mine); mine.stopper.abort(); mine.pieces.end();
      const what = { NotAllowedError: 'refused', SecurityError: 'refused', NotFoundError: 'missing', OverconstrainedError: 'missing' }[e.name] || 'broken';
      if (what === 'broken') global.console.error('UIComponents.voice: the microphone did not open', e);
      set('failed', what, e);
    }
    async function stop() {
      const mine = run; if (!active()) return;
      if (state === 'asking' && !mine.own) { cancel(); return; }
      const hold = mine.hold; global.clearInterval(mine.tick); set('working');
      if (mine.own) mine.pieces.end();
      else {
        if (hold) await new Promise((ok) => global.setTimeout(ok, TAIL));  // the end of the last word
        const blob = await mine.capture.end(); mine.pieces.end(); if (run !== mine) return;
        let parts = mine.pieces.parts;
        if (mine.paused) parts = parts.slice(0, Math.max(1, parts.length - Math.floor((mine.quiet - 400) / 20)));      // the silence that ended it is nobody's words
        const form = blob ? blob.type.split(';')[0] : 'audio/wav';
        mine.file = new File([blob || wav(parts)], 'speech.' + ({ 'audio/wav': 'wav', 'audio/webm': 'webm', 'audio/ogg': 'ogg' }[form] || 'm4a'), { type: form });
      }
      close(mine); if (!o.transcribe.live) listen(mine, {});
    }

    /* ---- Words ---- */
    async function listen(mine, more) {
      const mark = mine.words = {}; let text = '';
      try {
        const live = o.transcribe.live, got = await o.transcribe(live ? mine.pieces : mine.file, Object.assign({ signal: mine.stopper.signal, language: language(), seconds: live ? undefined : mine.seconds }, more));
        if (got && got[Symbol.asyncIterator]) { for await (const next of got) { if (run !== mine || mine.words !== mark) return; text = mine.said = String(next); words(); } } else text = String(got === null || got === undefined ? '' : got);
      } catch (e) {
        if (run !== mine || mine.words !== mark || mine.stopper.signal.aborted) return;
        if (mine.own && /^NotAllowed|^NotFound/.test(e.name)) { lost(mine, e); return; }
        close(mine); mine.pieces.end(); global.console.error('UIComponents.voice: no words', e); set('failed', 'failed', e); return;
      }
      if (run !== mine || mine.words !== mark) return;
      if (active()) { mine.pieces.end(); close(mine); }                    // it knew by itself that this was the end
      give(text);
    }
    function give(text) {
      const mine = run; text = text.trim();
      if (!text) { set('failed', 'empty'); return; }
      set('idle'); place.write(text, mine.chat); UI.announce(text, place.root); if (o.onText) o.onText(text, mine.file);
    }
    function retry() {
      const mine = run;
      if (kind !== 'failed' || mine.own || !mine.pieces.parts.length) { state = 'idle'; start(); return; }
      mine.stopper = new AbortController(); mine.said = ''; set('working'); listen(mine, {});
    }
    function cancel() {
      const mine = run; if (state === 'idle') return;
      run = null; if (mine) { mine.stopper.abort(); mine.pieces.end(); close(mine); } set('idle');
    }

    /* ---- Which microphone ---- */
    // Two of a browser's list are other names for one of the rest.
    const devices = async () => (await media().enumerateDevices()).filter((d) => d.kind === 'audioinput' && d.deviceId && !/^(default|communications)$/.test(d.deviceId)).map((d, i) => ({ id: d.deviceId, label: d.label || t('voiceMicrophone', place.root) + ' ' + (i + 1) }));
    async function use(id) {
      if (id) chosen.set(id); else chosen.clear();
      const mine = run; if (mine && mine.capture && state === 'listening') { mine.heard = false; try { await mine.capture.use(id); } catch (e) { lost(mine, e); } }
    }
    async function choose(e) {
      const at = e.currentTarget, list = await devices(), now = chosen.get() || '', known = list.some((d) => d.id === now) ? now : '';
      UI.menu([{ id: '', label: t('voiceDefault', place.root) }].concat(list).map((d) => ({ label: d.label, checked: d.id === known, radio: true, run: () => use(d.id) })), { at, label: t('voiceMicrophone', place.root) });
    }

    /* ---- Hands: a short press begins and the next one ends it; held down, it listens until let go ---- */
    let down = null, quiet = false;
    function press(x, y) { quiet = true; if (state === 'listening' || state === 'asking') { down = { ends: true }; return; } 
      const mine = down = { at: global.performance.now(), x, y }; start({ hold: true });
      global.setTimeout(() => { if (down === mine && run && active()) { run.long = true; draw(); } }, HOLD);
    }
    function lift(broken) {
      const d = down; down = null; if (!d || !run) return;
      if (d.ends) { if (!broken) stop(); return; }
      if (run.capture) run.capture.wake();                                 // a finger counts for the browser only when it is lifted
      if (!active()) return;
      // Let go at once, or before there was anything to hear, as while the browser asks: it goes on until the next press.
      if (run.away) cancel(); else if (state === 'asking' || global.performance.now() - d.at < HOLD) { run.hold = run.long = false; draw(); } else stop();
    }
    button.addEventListener('pointerdown', (e) => { if (e.button || off || state === 'working') return; try { button.setPointerCapture(e.pointerId); } catch (x) { /* a made-up event */ } press(e.clientX, e.clientY); });
    button.addEventListener('pointermove', (e) => { if (!down || down.ends || !run || !active()) return; const away = Math.hypot(e.clientX - down.x, e.clientY - down.y) > AWAY; if (away !== run.away) { run.away = away; words(); if (away) UI.announce(t('voiceAway', place.root), place.root); } });
    button.addEventListener('pointerup', () => lift(false));
    button.addEventListener('pointercancel', () => lift(true));
    button.addEventListener('contextmenu', (e) => { if (down) e.preventDefault(); });
    button.addEventListener('keydown', (e) => { if (e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); if (!e.repeat && !down && state !== 'working') press(0, 0); });
    button.addEventListener('keyup', (e) => { if (e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); lift(false); });
    button.addEventListener('blur', () => { if (down) lift(true); });
    // A screen reader presses without a finger or a key.
    button.addEventListener('click', (e) => { if (quiet && e.detail) { quiet = false; return; } quiet = false; if (state === 'working') return; if (active()) stop(); else start(); });
    const escape = (e) => { if (e.key !== 'Escape' || e.isComposing || e.keyCode === 229 || UI.menu.current || state === 'idle' || (state === 'failed' && !place.root.contains(e.target))) return; e.preventDefault(); e.stopPropagation(); down = null; cancel(); };
    doc.addEventListener('keydown', escape, true); doc.addEventListener('ui-strings', draw);

    const me = {
      button, strip, start: () => start(), stop, cancel, retry,
      get state() { return state; }, get error() { return state === 'failed' ? kind : ''; }, get stream() { return (run && run.capture && run.capture.stream) || null; }, get recording() { return (run && run.file) || null; },
      microphones: devices, get microphone() { return chosen.get() || ''; }, set microphone(id) { use(id); },
      get disabled() { return off; }, set disabled(v) { off = !!v; if (off) stop(); draw(); },                     // what was said till then is still written
      destroy() { cancel(); if (watched) watched.onchange = null; doc.removeEventListener('keydown', escape, true); doc.removeEventListener('ui-strings', draw); strip.remove(); delete place.root.dataset.uiVoice; place.off(); all.delete(to); }
    };
    all.set(to, me); draw(); return me;
  }

  UI.voice = Object.assign(voice, { of: (to) => all.get(to) || null, post, browser, sums: { ear, wav, hearing, glue } });
  UI.part('voice', /*@version*/'2.6.2', true);
})(typeof window !== 'undefined' ? window : globalThis);
