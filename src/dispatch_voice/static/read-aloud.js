// DisPatch Voice: read-aloud.js: the speaker button in the chat header. While it is
// on, a bot's written reply is heard in the bot's voice as it arrives, and the bot's
// talking character says it.
//
// DisPatch tells what happens to a reply (`shell.replies`, DisPatch 4.4 of 2026-12-31
// and later); the text goes to /ws/voice-read/<thread> (host/read_aloud.py), which
// answers with one finished sentence of sound at a time. A finished sentence can be
// heard through before it plays (ThemeForge's part `hearing`), so the mouth is right
// without any delay; without that the mouth reads the sound as it plays (`lips`, loudness).

const Q = new URL(import.meta.url).search;
const { t, el, railIcon, activity } = await import(`./shell.js${Q}`);
const { loadStage, HEADAUDIO_BASE, VISEMES_BASE } = await import(`./drive-stage.js${Q}`);

/** The chats whose replies are read aloud on this device: a JSON list of thread ids. */
export const CHATS_KEY = 'dispatch-read-aloud';
/** A sentence starts this long after it is there: time to begin without a click. */
const START_S = 0.03;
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
 * far; `end()` = that was the last; `stop()` = not a sound more. `onClip(meta, pcm)` comes for each
 * sentence, `onOver(failed)` once.
 */
export function readReply(url, { onClip, onOver, WS = globalThis.WebSocket }) {
  let raw = '';
  let sent = 0;
  let waiting = [];
  let meta = null;
  let over = false;
  const ws = new WS(url);
  ws.binaryType = 'arraybuffer';
  const finish = (failed) => { if (!over) { over = true; onOver(failed); } };
  const send = (frame) => { if (waiting) waiting.push(frame); else if (!over) ws.send(JSON.stringify(frame)); };
  ws.onopen = () => { const all = waiting; waiting = null; all.forEach(send); };
  ws.onmessage = ({ data }) => {
    if (over) return;
    if (typeof data !== 'string') { onClip(meta, new Int16Array(data)); return; }
    const m = JSON.parse(data);
    if (m.type === 'say') meta = m;
    else if (m.type === 'done') finish(false);
  };
  ws.onclose = (e) => {
    if (!over) console.warn(`voice: reading aloud ended (${e.code} ${e.reason})`);
    finish(true);
  };
  return {
    push(text, whole = false) {
      if (whole && !text.startsWith(raw)) { raw = text; sent = answerOf(raw).length; return; }   // a repaired text: on from here
      raw = whole ? text : raw + text;
      const answer = answerOf(raw);
      if (answer.length > sent) send({ type: 'text', text: answer.slice(sent) });
      sent = Math.max(sent, answer.length);
    },
    end() { send({ type: 'end' }); },
    stop() { over = true; ws.close(); },
  };
}

/** `refresh(on)` after anything that decides whether the button is there; `dispose()` takes it away. */
export function createReadAloud(shell, {
  doc = globalThis.document, load = loadStage, WS, makeContext = () => new (globalThis.AudioContext || globalThis.webkitAudioContext)(),
  storage = globalThis.localStorage, before = 'drive-btn',
} = {}) {
  const replies = shell.replies;
  if (!replies || !shell.chatHeader) return { refresh() {}, relabel() {}, dispose() {} };
  const button = el('button', { type: 'button', class: 'icon-btn ghost read-btn', id: 'read-btn', hidden: '' });
  const offs = [shell.chatHeader.addAction(button, { before })];
  const thread = () => { const th = shell.activeThread(); return th ? th.id : null; };

  let there = false;
  let open = null;             // the chat it was last painted for
  let ac = null;
  let ears = null;             // the network, once it runs
  let lips = null;             // HeadAudio for the character, when the network does not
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
    if (!ac) ac = makeContext();
    if (ac.state !== 'running') ac.resume().catch(() => {});
  }

  /** The mouth shapes of a finished sentence, or null: then the mouth reads the sound as it plays. */
  async function mouthOf(buffer) {
    if (!replies.hasMouth()) return null;
    let core = null;
    try {
      core = await load(doc);
      if (!ears && !lips) ears = core.hearing({ from: VISEMES_BASE });
      if (ears) return await ears.hear(buffer);
    } catch (e) {
      console.warn(`voice: mouth shapes from \`lips\`: ${e.message}`);
      ears = null;
      if (core && core.lips) lips = core.lips({ from: HEADAUDIO_BASE });
    }
    return null;
  }

  function play(job, buffer, visemes, pause) {
    const at = Math.max(ac.currentTime + START_S, job.free + pause);
    const src = ac.createBufferSource();
    src.buffer = buffer;
    src.connect(job.out);
    src.start(at);
    job.free = at + buffer.duration;
    job.playing = src;
    const heard = () => (ac.currentTime - at - (ac.outputLatency || ac.baseLatency || 0)) * 1000;
    job.timers.push(setTimeout(() => {
      replies.speak(visemes ? { visemes } : { node: job.out, lips: job.tapped ? null : lips }, heard);
      job.tapped = !visemes;
      activity();
    }, Math.max(0, at - ac.currentTime) * 1000));
    src.onended = () => { if (job.playing === src) { job.playing = null; settle(job); } };
    paint();
  }

  /** The reply is over once nothing of it plays and nothing more comes; the next one may begin. */
  function settle(job) {
    if (job.playing || job.coming || !job.done || !jobs.includes(job)) return;
    jobs = jobs.filter((j) => j !== job);
    if (!jobs.some((j) => j.playing)) replies.silent();
    job.finished();
    paint();
  }

  function begin(id) {
    wake();
    if (!ears && !lips) mouthOf(ac.createBuffer(1, ac.sampleRate / 10, ac.sampleRate));     // the network loads now, not at the first sentence
    const job = { id, out: ac.createGain(), free: 0, playing: null, coming: 0, done: false, asked: false, dead: false, timers: [] };
    job.out.connect(ac.destination);
    const before = jobs.length ? jobs[jobs.length - 1].over : Promise.resolve();
    job.over = new Promise((ok) => { job.finished = ok; });
    let last = before;                          // sentences in order, after the reply before this one
    job.reply = readReply(readUrl(globalThis.location, thread()), {
      WS,
      onClip({ rate, pause_ms: pause }, pcm) {
        const buffer = ac.createBuffer(1, pcm.length, rate);
        const to = buffer.getChannelData(0);
        for (let i = 0; i < pcm.length; i += 1) to[i] = pcm[i] / 32768;
        job.coming += 1;
        const mouth = mouthOf(buffer);
        last = last.then(() => mouth).then((visemes) => {
          job.coming -= 1;
          if (!job.dead) play(job, buffer, visemes, pause / 1000);
        });
      },
      onOver(bad) {
        job.done = true;
        if (bad) { failed = true; stop(); return; }
        settle(job);
      },
    });
    jobs.push(job);
    return job;
  }

  function drop(job) {
    jobs = jobs.filter((j) => j !== job);
    job.dead = true;
    job.reply.stop();
    job.timers.forEach(clearTimeout);
    job.out.gain.setTargetAtTime(0, ac.currentTime, FADE_S / 3);
    if (job.playing) job.playing.stop(ac.currentTime + FADE_S);
    job.finished();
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
    settle() { for (const job of jobs.filter((j) => !j.id)) drop(job); },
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
