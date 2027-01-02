// DisPatch Voice: read-aloud.js: the speaker button of a chat's talking character. While it is
// on, a bot's written reply is heard in the bot's voice as it arrives, and the bot's
// talking character says it.
//
// DisPatch tells what happens to a reply (`shell.replies`, DisPatch 4.4 of 2026-12-31
// and later); the text goes to /ws/voice-read/<thread> (host/read_aloud.py), which
// answers with the sound of one sentence after the other as it is made. The mouth is
// read from that sound as in the voice chat: `hearing` with the speakers a little
// late, else `lips`, else loudness.

const Q = new URL(import.meta.url).search;
const { t, el, railIcon, activity } = await import(`./shell.js${Q}`);
const {
  loadStage, watchHearing, HEADAUDIO_BASE, VISEMES_BASE, HEARING_CORES, HEARING_LATE_S,
} = await import(`./drive-stage.js${Q}`);

/** The chats whose replies are read aloud on this device: a JSON list of thread ids. */
export const CHATS_KEY = 'dispatch-read-aloud';
/** Sound starts this long after it is there: time to begin without a click. */
const START_S = 0.03;
/** The chat draws its character 30 times a second at most: this is a device that cannot. */
const SLOW_CHAT_FRAME_S = 0.1;
/** The speakers wait this much longer than in the voice chat, for a drawing and a busy device: nobody is answering here. */
const DRAWN_LATE_S = 0.06;
/** About how fast a voice speaks: how long a sentence will be is known only at its end. */
const CHARS_PER_S = 15;
const FADE_S = 0.03;

const OFF_ICON = ['M11 5 6 9H2v6h4l5 4V5Z', 'm22 9-6 6', 'm16 9 6 6'];
const ON_ICON = ['M11 5 6 9H2v6h4l5 4V5Z', 'M15.5 8.5a5 5 0 0 1 0 7', 'M19 5a9 9 0 0 1 0 14'];

export function readUrl(loc, threadId) {
  return `${loc.protocol === 'https:' ? 'wss' : 'ws'}://${loc.host}/ws/voice-read/${encodeURIComponent(threadId)}`;
}

/** What of a reply is its answer, not its reasoning (the shell's part `thinking` knows the marks). */
export function answerOf(raw, core = globalThis.UIComponents) {
  if (!core || !core.splitThinking) return raw;
  return core.splitThinking(raw, { open: true }).filter((p) => p.kind === 'text').map((p) => p.text).join('\n');
}

/**
 * One reply on its way through the server's voice. `push(text, whole)` = more of it, or all of it so
 * far; `end()` = that was the last; `stop()` = not a sound more; `open()` = go to the server now,
 * what was pushed before is kept until then. `onSay({ text, rate, pause_ms })`
 * comes for each sentence, `onSound(pcm)` for its pieces, `onSaid()` at its end, `onOver(failed)` once.
 */
export function readReply(url, { onSay, onSound, onSaid, onOver, WS = globalThis.WebSocket }) {
  let raw = '';
  let sent = 0;
  let waiting = [];
  let over = false;
  let ws = null;
  const finish = (failed) => { if (!over) { over = true; onOver(failed); } };
  const send = (frame) => { if (waiting) waiting.push(frame); else if (!over) ws.send(JSON.stringify(frame)); };
  return {
    open() {
      if (ws || over) return;
      ws = new WS(url);
      ws.binaryType = 'arraybuffer';
      ws.onopen = () => { const all = waiting; waiting = null; all.forEach(send); };
      ws.onmessage = ({ data }) => {
        if (over) return;
        if (typeof data !== 'string') { onSound(new Int16Array(data)); return; }
        const m = JSON.parse(data);
        if (m.type === 'say') onSay(m);
        else if (m.type === 'said') onSaid();
        else if (m.type === 'done') finish(false);
      };
      ws.onclose = (e) => {
        if (!over) console.warn(`voice: reading aloud ended (${e.code} ${e.reason})`);
        finish(true);
      };
    },
    push(text, whole = false) {
      if (whole && !text.startsWith(raw)) { raw = text; sent = answerOf(raw).length; return; }   // a repaired text: on from here
      raw = whole ? text : raw + text;
      const answer = answerOf(raw);
      if (answer.length > sent) send({ type: 'text', text: answer.slice(sent) });
      sent = Math.max(sent, answer.length);
    },
    end() { send({ type: 'end' }); },
    stop() { over = true; if (ws) ws.close(); },
  };
}

/**
 * May a sentence begin? Yes when what is there of it, and what still plays before it, lasts until the
 * rest is made: a voice slower than speech would break off in the middle of a word.
 */
export function mayBegin({ text, got, spent, before, whole }) {
  if (whole) return true;
  if (!got) return false;
  const rest = Math.max(0, text.length / CHARS_PER_S - got);
  return rest * (spent / got) <= got + before;
}

/** `refresh(on)` after anything that decides whether the button is there; `dispose()` takes it away. */
export function createReadAloud(shell, {
  doc = globalThis.document, load = loadStage, WS, makeContext = () => new (globalThis.AudioContext || globalThis.webkitAudioContext)(),
  storage = globalThis.localStorage, before = 'drive-btn',
} = {}) {
  const replies = shell.replies;
  if (!replies || !shell.chatHeader) return { refresh() {}, relabel() {}, dispose() {} };
  const button = el('button', { type: 'button', class: 'icon-btn ghost read-btn', id: 'read-btn', hidden: '' });
  // Beside the character that speaks; a DisPatch without that place has it in the chat's header.
  const offs = [replies.addControl ? replies.addControl(button) : shell.chatHeader.addAction(button, { before })];
  const thread = () => { const th = shell.activeThread(); return th ? th.id : null; };

  let there = false;
  let open = null;             // the chat it was last painted for
  let ac = null;
  let voice = null;            // the node all of it sounds from: the character listens here
  let line = null;             // the delay between it and the speakers, while `hearing` reads
  let ears = null;
  let reader = null;           // what reads the mouth from the sound: `hearing`, `lips`, or null for loudness
  let jobs = [];               // replies being read, oldest first
  let failed = false;
  const read = new Set();      // replies that were read or are being read

  const chats = () => { try { return JSON.parse(storage.getItem(CHATS_KEY)) || []; } catch { return []; } };
  const isOn = () => there && !!thread() && chats().includes(thread());
  function remember(on) {
    const rest = chats().filter((id) => id !== thread());
    try { storage.setItem(CHATS_KEY, JSON.stringify(on ? [...rest, thread()] : rest)); } catch { /* private mode */ }
  }

  function paint() {
    const on = isOn();
    const playing = jobs.some((j) => j.playing);
    const state = !on ? 'off' : failed ? 'failed' : playing ? 'speaking' : jobs.some((j) => j.asked) ? 'loading' : 'on';
    replies.aloud(on && !failed);
    button.hidden = !there || !thread();
    button.setAttribute('aria-pressed', String(on));
    if (button.dataset.state === state) return;
    button.dataset.state = state;
    const words = t(`drive.read_${state}`);
    button.title = words;
    button.setAttribute('aria-label', words);
    button.replaceChildren(railIcon(on ? ON_ICON : OFF_ICON));
  }

  // ---- sound ---------------------------------------------------------------

  /** Inside a press or a key: the only time a browser lets sound start. */
  function wake() {
    if (!isOn()) return;
    if (!ac) {
      ac = makeContext();
      voice = ac.createGain();
      voice.connect(ac.destination);
    }
    if (ac.state !== 'running') ac.resume().catch(() => {});
  }

  /** The speakers run behind the voice while `hearing` reads it. Changed only while nothing sounds. */
  function setLine() {
    if (!!ears === !!line) return;
    voice.disconnect(line || ac.destination);
    line = ears ? ac.createDelay(1) : null;
    if (!line) { voice.connect(ac.destination); return; }
    line.delayTime.value = HEARING_LATE_S + DRAWN_LATE_S;
    voice.connect(line);
    line.connect(ac.destination);
  }

  let mouth = null;            // the promise of the reader, asked for once
  /** Load what reads the mouth from the sound, the first that works here. */
  async function loadMouth() {
    const core = await load(doc);
    const useLips = () => { ears = null; reader = core.lips ? core.lips({ from: HEADAUDIO_BASE }) : null; };
    const win = doc.defaultView;
    if (!core.hearing || !win.isSecureContext || !ac.audioWorklet || !(win.navigator.hardwareConcurrency >= HEARING_CORES)) { useLips(); return; }
    ears = core.hearing({ from: VISEMES_BASE, late: HEARING_LATE_S });
    reader = watchHearing(ears, (why) => {
      console.warn(`voice: mouth shapes from \`lips\` from here on: ${why}`);
      ears.destroy();
      useLips();
      replies.speak({ node: voice, lips: reader });
    }, { slow: SLOW_CHAT_FRAME_S });
    ears.hear(ac.createBuffer(1, ac.sampleRate / 10, ac.sampleRate)).catch(() => {});     // it loads now, not at the first word
  }

  /** Put a piece of sound at the end of what this reply has. */
  function sound(job, sentence, pcm) {
    const buffer = ac.createBuffer(1, pcm.length, sentence.rate);
    const to = buffer.getChannelData(0);
    for (let i = 0; i < pcm.length; i += 1) to[i] = pcm[i] / 32768;
    const src = ac.createBufferSource();
    src.buffer = buffer;
    src.connect(job.out);
    const at = Math.max(ac.currentTime + START_S, job.free);
    src.start(at);
    job.free = at + buffer.duration;
    job.playing = src;
    src.onended = () => { if (job.playing === src) { job.playing = null; pump(); } };
  }

  /** Let sound what may: the sentences of the oldest reply in order, each once it can go through. */
  function pump() {
    const job = jobs[0];
    if (!job) return;
    while (job.sentences.length) {
      const s = job.sentences[0];
      const got = s.waiting.reduce((n, pcm) => n + pcm.length, 0) / s.rate;
      const before = Math.max(0, job.free - ac.currentTime) + s.pause_ms / 1000;
      if (!s.begun) {
        if (!mayBegin({ text: s.text, got, spent: (performance.now() - s.since) / 1000, before, whole: s.whole })) break;
        s.begun = true;
        if (!job.playing) setLine();
        job.free = Math.max(ac.currentTime + START_S, job.free) + s.pause_ms / 1000;
        replies.speak({ node: voice, lips: reader });
        activity();
      }
      for (const pcm of s.waiting.splice(0)) sound(job, s, pcm);
      if (!s.whole) break;
      job.sentences.shift();
    }
    if (job.done && !job.playing && !job.sentences.length) {      // all of it was heard: the next one
      jobs.shift();
      if (!jobs.length) replies.silent();
      pump();
    }
    paint();
  }

  function begin(id) {
    wake();
    if (!mouth && replies.hasMouth()) mouth = loadMouth().catch((e) => console.warn(`voice: the mouth follows loudness: ${e.message}`));
    const job = { id, out: ac.createGain(), free: 0, playing: null, sentences: [], done: false, asked: false };
    job.out.connect(voice);
    const last = () => job.sentences[job.sentences.length - 1];
    job.reply = readReply(readUrl(globalThis.location, thread()), {
      WS,
      onSay(m) { job.sentences.push({ ...m, since: performance.now(), waiting: [], begun: false, whole: false }); },
      onSound(pcm) { last().waiting.push(pcm); pump(); },
      onSaid() { last().whole = true; pump(); },
      onOver(bad) {
        if (bad) { failed = true; stop(); return; }
        job.done = true;
        connect();
        pump();
      },
    });
    jobs.push(job);
    connect();
    return job;
  }

  /** One reply at a time goes to the voice, the next when it is made: DisPatch closes the oldest of too many sockets. */
  function connect() {
    const next = jobs.find((j) => !j.done);
    if (next) next.reply.open();
  }

  function drop(job) {
    jobs = jobs.filter((j) => j !== job);
    job.reply.stop();
    job.out.gain.setTargetAtTime(0, ac.currentTime, FADE_S / 3);
    if (job.playing) job.playing.stop(ac.currentTime + FADE_S);
  }

  function stop() {
    const all = jobs;
    jobs = [];
    all.forEach(drop);
    if (all.length) replies.silent();
    paint();
  }

  // ---- what happens in the chat -----------------------------------------------

  const jobOf = (id) => jobs.find((j) => j.id === id);
  /** The job for this reply: the one its turn has opened, or a new one. */
  function take(id) {
    if (read.has(id)) return jobOf(id);
    read.add(id);
    failed = false;
    const job = jobs.find((j) => !j.id) || begin(null);
    job.id = id;
    job.asked = true;
    paint();
    return job;
  }
  const events = {
    sent: () => { failed = false; stop(); },
    stopped: stop,
    failed: stop,
    // The voice warms up while the bot thinks; a turn that ends without a word lets it go again.
    turn: () => { if (!jobs.some((j) => !j.id)) begin(null); },
    settle() { for (const job of jobs.filter((j) => !j.id)) drop(job); connect(); pump(); },
    start: take,
    delta(id, text, whole) { const job = take(id); if (job) job.reply.push(text, whole); },
    streamDone(id, messageId) { read.add(messageId); const job = jobOf(id); if (job) job.reply.end(); },
    reply(message, streamId) {
      if (message.metadata?.notice || read.has(message.id)) return;
      read.add(message.id);
      const job = take(streamId || message.id);
      if (!job) return;
      job.reply.push(message.content || '', true);
      job.reply.end();
    },
  };
  offs.push(replies.listen((name, ...args) => { if (isOn() && !calling() && events[name]) events[name](...args); }));

  // The voice chat covers the page and speaks itself: `drive-open` stands on the body for as long.
  const calling = () => doc.body.classList.contains('drive-open');
  const watch = new doc.defaultView.MutationObserver(() => { if (calling()) stop(); });
  watch.observe(doc.body, { attributes: true, attributeFilter: ['class'] });
  for (const type of ['pointerdown', 'keydown']) {
    doc.addEventListener(type, wake, true);
    offs.push(() => doc.removeEventListener(type, wake, true));
  }

  button.addEventListener('click', () => {
    const on = !isOn();
    failed = false;
    remember(on);
    if (on) wake(); else stop();
    paint();
  });

  return {
    refresh(on) {
      there = !!on;
      if (open !== thread() || !there) { failed = false; stop(); open = thread(); }
      paint();
    },
    /** The words again, in another language. */
    relabel() { delete button.dataset.state; paint(); },
    dispose() {
      there = false;
      stop();
      replies.aloud(false);
      watch.disconnect();
      if (ears) ears.destroy();
      if (ac) ac.close().catch(() => {});
      for (const off of offs) if (typeof off === 'function') off();
      button.remove();
    },
  };
}
