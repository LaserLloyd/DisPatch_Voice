// The voice chat screen (owner: track T7): the pure half of drive.js (ported
// from the pre-split suite, DisPatch e8a5f75 frontend/tests/drive.test.js) plus the v3
// behaviours of SPEC §7.4 driven through the real overlay under jsdom with a
// fake AudioContext, microphone and WebSocket:
//   Pause pauses only the mic ("Paused — still speaking"), one sound per turn
//   end (800 ms), first-run hint ×3 / English-only, "Got it — go on?" ≥ 600 ms,
//   live captions, narrator italics, All settings… keeps the socket, Hang up
//   when quiet, waiting after 60 s offline, busy 1013, Esc / Space.

import test from 'node:test';
import assert from 'node:assert/strict';
import { domSkip } from './_require-dom.js';
import { HAS_DOM, fakeShell, loadBundle, settle, withDom } from './_shell-fake.js';

import {
  driveAllowed, nextBackoff, voiceUrl, driveDeviceId, newStreamId, linkStateNoticeKey,
  reconnectDecision, tapAction, thinkingPhase, hintKey, createUndoWindow,
  createHeartbeat, createHeardTracker, turnErrorKey, errorFrameKey, EARCONS, timingsLine,
  displayState, firstRunTipKey, linkNoticeKey, createEotTone, createQuietTimer,
  pushHistory, noteMetrics, getLastMetrics, initDrive, outputRoute, outputMenuModel, TYPED_MAX_CHARS,
  GIVE_UP_MS, WAITING_AFTER_MS, WAITING_RETRY_MS, UNDO_MS, PING_EVERY_MS, PONG_TIMEOUT_MS,
  EOT_TONE_HOLD_MS, GOTIT_MIN_HOLD_MS, FIRST_RUN_OPENS, QUIET_GRACE_MS, PRE_READY_MS,
  ACTIVITY_EVERY_MS, FOLLOW_PAUSE_MS, characterState,
} from '../../src/dispatch_voice/static/drive.js';
import { bindShell } from '../../src/dispatch_voice/static/shell.js';
import { saveDriveSettings } from '../../src/dispatch_voice/static/drive-settings.js';
import { PlayerCore } from '../../src/dispatch_voice/static/voice-player-worklet.js';
import { packDown, CODEC, KIND } from '../../src/dispatch_voice/static/opus-codec.js';
import { fakeSynth, FakeUtterance } from './_t8-fakes.js';

const dom = { skip: domSkip(HAS_DOM ? false : 'jsdom is not installed (npm install)') };
const EN = loadBundle('en');

// ------------------------------------------------------------- basics ---

test('driveDeviceId: stable per browser, well-formed, survives no storage', () => {
  const m = new Map();
  const st = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  const a = driveDeviceId(st);
  assert.match(a, /^[A-Za-z0-9-]{8,64}$/);
  assert.equal(driveDeviceId(st), a);
  assert.equal(typeof driveDeviceId(null), 'string');
});

test('voiceUrl: page scheme, escaped thread id; the v3 negotiation only when asked (C.1)', () => {
  assert.equal(voiceUrl({ protocol: 'https:', host: 'box:8443' }, 't/1'), 'wss://box:8443/ws/voice/t%2F1');
  assert.equal(voiceUrl({ protocol: 'http:', host: 'h' }, 't', 'dev-12345'), 'ws://h/ws/voice/t?d=dev-12345');
  assert.equal(voiceUrl({ protocol: 'https:', host: 'h' }, 't', 'dev-12345', { v3: true, stream: 'str-0001', up: ['opus', 'pcm16'], down: ['pcm16'] }),
    'wss://h/ws/voice/t?d=dev-12345&s=str-0001&v=3&up=opus,pcm16&down=pcm16');
});

test('driveAllowed: locked, no thread and insecure origin refuse, each with its own reason; a safe bot is allowed (1.3.1)', () => {
  const thread = { id: 't', bot_id: 'b' };
  assert.equal(driveAllowed({ locked: true, thread, bot: {}, secure: true }).whyKey, 'drive.err_locked_device');
  assert.equal(driveAllowed({ locked: false, thread: null, bot: {}, secure: true }).whyKey, 'drive.err_no_chat');
  assert.equal(driveAllowed({ locked: false, thread, bot: { safe: true }, secure: true }).ok, true, 'a safe bot gets voice on an unlocked device');
  assert.equal(driveAllowed({ locked: false, thread, bot: {}, secure: false }).whyKey, 'drive.err_https');
  assert.equal(driveAllowed({ locked: false, thread, bot: { safe: false }, secure: true }).ok, true);
});

test('driveAllowed on a locked device (1.3.3): a safe bot yes, anything else no', () => {
  const thread = { id: 't', bot_id: 'b' };
  assert.equal(driveAllowed({ locked: true, thread, bot: { safe: true }, secure: true }).ok, true);
  assert.equal(driveAllowed({ locked: true, thread, bot: { safe: false }, secure: true }).whyKey, 'drive.err_locked_device');
  assert.equal(driveAllowed({ locked: true, thread, bot: null, secure: true }).whyKey, 'drive.err_locked_device');
  assert.equal(driveAllowed({ locked: true, thread, bot: { safe: true }, secure: false }).whyKey, 'drive.err_https');
  assert.equal(driveAllowed({ locked: true, voiceOff: true, thread, bot: { safe: true }, secure: true }).whyKey, 'drive.button_voice_off');
});

test('backoff: 0.5 s doubling to 8 s, then every 15 s once waiting; give up after 15 min (§5.5)', () => {
  const seq = [];
  let b = 0;
  for (let i = 0; i < 7; i++) { b = nextBackoff(b); seq.push(b); }
  assert.deepEqual(seq, [500, 1000, 2000, 4000, 8000, 8000, 8000]);
  assert.equal(nextBackoff(8000, { waiting: true }), WAITING_RETRY_MS);
  assert.equal(WAITING_AFTER_MS, 60000);
  assert.equal(WAITING_RETRY_MS, 15000);
  assert.equal(GIVE_UP_MS, 15 * 60000);
});

test('stream id: random per voice chat, the shape C.1 allows for `s`', () => {
  const a = newStreamId();
  const b = newStreamId();
  assert.match(a, /^[A-Za-z0-9-]{8,64}$/);
  assert.notEqual(a, b);
});

test('earcons: ready rises, err falls, all four exist', () => {
  assert.deepEqual(Object.keys(EARCONS).sort(), ['ack', 'eot', 'err', 'ready']);
  assert.ok(EARCONS.ready.every((f, i) => i === 0 || f > EARCONS.ready[i - 1]));
  assert.ok(EARCONS.err[1] < EARCONS.err[0]);
});

test('reconnectDecision (C.4): 1008/1013 stop — busy and switch-off named — 4001 quiet, 1011 and the rest retry', () => {
  assert.deepEqual(reconnectDecision(1008), { retry: false, reason: 'refused' });
  assert.deepEqual(reconnectDecision(1013), { retry: false, reason: 'unavailable' });
  assert.deepEqual(reconnectDecision(1013, 'No extension provides voice'), { retry: false, reason: 'unavailable' });
  assert.deepEqual(reconnectDecision(1013, 'Voice is busy on this server (3 chats open)'), { retry: false, reason: 'busy' });
  assert.deepEqual(reconnectDecision(1013, 'Voice is turned off in Settings'), { retry: false, reason: 'voice_off' });
  assert.deepEqual(reconnectDecision(4001), { retry: false, reason: 'replaced' });
  assert.deepEqual(reconnectDecision(1011), { retry: true, reason: 'internal' });
  for (const code of [1006, 1001, 1000, 1012]) assert.deepEqual(reconnectDecision(code), { retry: true, reason: 'network' });
});

test('heartbeat: a ping every 2 s; dead after 8 s, or 4 × the RTT once it is above 1.5 s (C.3)', () => {
  let now = 0;
  const sent = [];
  let dead = 0;
  const hb = createHeartbeat({ send: (f) => sent.push(f), onDead: () => { dead += 1; }, now: () => now, setInt: () => 1, clearInt: () => {} });
  assert.equal(PING_EVERY_MS, 2000);
  assert.equal(PONG_TIMEOUT_MS, 8000);
  hb.start();
  now = 2000; hb.tick();
  assert.equal(sent[0].type, 'ping');
  hb.pong(1000);                 // RTT 1 s
  now = 9000; hb.tick();
  assert.equal(dead, 0);
  now = 10000; hb.tick();        // 8 s since the pong
  assert.equal(dead, 1);
  // A slow cellular link: RTT 3 s → the deadline stretches to 12 s.
  now = 20000; hb.start();
  for (let i = 0; i < 20; i++) hb.pong(now - 3000);
  assert.ok(hb.rtt > 2900);
  assert.ok(hb.deadline() >= 11600);
  now = 29000; hb.tick();
  assert.equal(dead, 1, 'not dead at 9 s on a 3 s RTT');
});

test('heartbeat: before `ready` the server is loading models — no drop until PRE_READY_MS (review L2)', () => {
  let now = 0;
  const sent = [];
  let dead = 0;
  const hb = createHeartbeat({ send: (f) => sent.push(f), onDead: () => { dead += 1; }, now: () => now, setInt: () => 1, clearInt: () => {} });
  assert.equal(PRE_READY_MS, 60000);
  hb.start({ armed: false });
  assert.equal(hb.armed, false);
  now = 2000; hb.tick();
  assert.equal(sent.length, 1, 'pings go out from open (the server marks the socket as pinging)');
  now = 12000; hb.tick();
  assert.equal(dead, 0, 'a 12 s cold load is not a dead link');
  now = 20000; hb.arm();                     // ready
  now = 27000; hb.tick();
  assert.equal(dead, 0);
  now = 28000; hb.tick();
  assert.equal(dead, 1, 'armed: the normal 8 s deadline from `ready`');
  // A server that never says ready is given up on after a minute.
  now = 100000; hb.start({ armed: false });
  now = 159000; hb.tick(); assert.equal(dead, 1);
  now = 160000; hb.tick(); assert.equal(dead, 2);
});

// ------------------------------------------------------- state machine ---

test('tapAction: one meaning per state; playback means interrupt; a fresh stop can be continued (v3)', () => {
  assert.equal(tapAction('listening'), 'pause');
  assert.equal(tapAction('paused'), 'resume');
  assert.equal(tapAction('thinking'), 'cancel');
  assert.equal(tapAction('speaking'), 'interrupt');
  assert.equal(tapAction('paused', { playing: true }), 'interrupt', 'paused mic, reply playing: the tap interrupts');
  assert.equal(tapAction('listening', { resumable: true }), 'continue');
  assert.equal(tapAction('stopped'), 'retry');
  for (const s of ['connecting', 'offline', 'waiting', 'locked']) assert.equal(tapAction(s), 'none', s);
});

test('hints: every tappable state says what the tap does; waiting and tap-to-continue have theirs', () => {
  assert.equal(hintKey('listening'), 'drive.hint_pause');
  assert.equal(hintKey('listening', { autoListen: false }), 'drive.hint_pause_ptt');
  assert.equal(hintKey('hearing'), 'drive.hint_keep_talking');
  assert.equal(hintKey('paused'), 'drive.hint_resume');
  assert.equal(hintKey('speaking'), 'drive.hint_interrupt');
  assert.equal(hintKey('waiting'), 'drive.hint_waiting');
  assert.equal(hintKey('listening', { resumable: true }), 'drive.hint_resume_after_stop');
  assert.equal(hintKey('thinking', { thinkingMs: 26000 }), 'drive.hint_still_working');
  assert.equal(thinkingPhase(4000), 'counting');
  assert.equal(hintKey('stopped'), null);
});

test('displayState: Pause pauses only the mic — every live state reads "paused", "still speaking" while a reply plays', () => {
  assert.deepEqual(displayState('speaking', { listening: false }), { state: 'paused', wordKey: 'drive.paused_speaking' });
  assert.deepEqual(displayState('listening', { listening: false, playing: true }), { state: 'paused', wordKey: 'drive.paused_speaking' });
  assert.deepEqual(displayState('thinking', { listening: false }), { state: 'paused', wordKey: 'drive.state_paused' });
  assert.deepEqual(displayState('offline', { listening: false }), { state: 'offline', wordKey: null });
  assert.deepEqual(displayState('speaking', { listening: true }), { state: 'speaking', wordKey: null });
});

test('first-run tip: three opens per device; the first open in another UI language is the English-only line', () => {
  assert.equal(FIRST_RUN_OPENS, 3);
  assert.equal(firstRunTipKey(0, 'en'), 'drive.first_run_hint');
  assert.equal(firstRunTipKey(2, 'en'), 'drive.first_run_hint');
  assert.equal(firstRunTipKey(3, 'en'), null);
  assert.equal(firstRunTipKey(0, 'de'), 'drive.english_only');
  assert.equal(firstRunTipKey(1, 'de'), 'drive.first_run_hint');
  assert.equal(firstRunTipKey(0, 'en-GB'), 'drive.first_run_hint');
});

test('link notice: which voice replies come in while degraded (§7.4)', () => {
  assert.equal(linkNoticeKey(false, 'phone'), null);
  assert.equal(linkNoticeKey(true, 'phone', true), 'drive.link_phone');
  assert.equal(linkNoticeKey(true, 'phone', false), 'drive.link_text');
  assert.equal(linkNoticeKey(true, 'wait'), 'drive.link_wait');
  assert.equal(linkNoticeKey(true, 'text'), 'drive.link_text');
});

test('one sound per turn end: the eot tone waits 800 ms and an ack or first sentence drops it (M1, FR-works 5)', () => {
  const timers = new Map();
  let id = 0;
  const setT = (fn, ms) => { timers.set(++id, { fn, ms }); return id; };
  const clearT = (h) => timers.delete(h);
  let played = 0;
  const tone = createEotTone({ play: () => { played += 1; }, setT, clearT });
  assert.equal(EOT_TONE_HOLD_MS, 800);
  tone.eot();
  assert.equal([...timers.values()][0].ms, 800);
  tone.suppress();
  assert.equal(timers.size, 0);
  assert.equal(played, 0);
  tone.eot();
  [...timers.values()][0].fn();
  assert.equal(played, 1);
});

test('hang up when quiet: quiet_check after N minutes, hang-up 20 s later unless someone speaks (A9)', () => {
  let now = 0;
  const events = [];
  const q = createQuietTimer({ minutes: 5, now: () => now, onCheck: () => events.push('check'), onHangup: () => events.push('hangup') });
  assert.equal(QUIET_GRACE_MS, 20000);
  now = 299000; assert.equal(q.tick(), null);
  now = 300000; assert.equal(q.tick(), 'check');
  now = 310000; assert.equal(q.tick(), null);
  q.activity();                                    // the server speaking "Still there?" itself
  assert.equal(q.checking, true, 'bot-side activity never answers the check (review M3)');
  q.heard();                                       // "Still there?" — "Yes."
  assert.equal(q.checking, false);
  now = 330000; assert.equal(q.tick(), null);
  now = 630000; assert.equal(q.tick(), 'check');
  now = 650000; assert.equal(q.tick(), 'hangup');
  assert.deepEqual(events, ['check', 'check', 'hangup']);
  // Outside a check, a reply resets the idle clock.
  now = 900000; q.activity();
  now = 900000 + 299000; assert.equal(q.tick(), null);
  const never = createQuietTimer({ minutes: 0, now: () => 1e12 });
  assert.equal(never.tick(), null);
});

test('hang up when quiet: with the microphone paused it hangs up without asking (review L5)', () => {
  let now = 0;
  const events = [];
  const q = createQuietTimer({ minutes: 5, now: () => now, onCheck: () => events.push('check'), onHangup: () => events.push('hangup') });
  now = 299000; assert.equal(q.tick({ canAsk: false }), null);
  now = 300000; assert.equal(q.tick({ canAsk: false }), 'hangup');
  assert.deepEqual(events, ['hangup']);
});

test('undo window, heard tracker', () => {
  let now = 1000;
  const u = createUndoWindow(UNDO_MS, () => now);
  u.open();
  now += 7999; assert.equal(u.canUndo(), true);
  now += 1; assert.equal(u.canUndo(), false);
  const h = createHeardTracker(3);
  h.note('a'); h.note('b'); h.note('a'); h.note('c'); h.note('d');
  assert.deepEqual(h.ids, ['d', 'c', 'a']);
});

test('error words: turn errors, codes, and 2.1.0 English messages', () => {
  assert.equal(turnErrorKey('timeout'), 'drive.err_timeout');
  assert.equal(turnErrorKey('x'), 'drive.err_agent');
  assert.equal(errorFrameKey({ code: 'unavailable' }), 'drive.err_internal_retry');
  assert.equal(errorFrameKey({ code: 'bad_frame' }), null);
  assert.equal(errorFrameKey({ message: 'Drive mode hit an internal error and stopped.' }), 'drive.err_internal_retry');
  assert.equal(errorFrameKey({ message: 'Speech synthesis failed.' }), 'drive.err_tts');
});

test('timings line reads as sentences in the UI language, no middle dots (1.0.1, audit L12)', dom, () => withDom(async () => {
  const times = { heard: 420, first: 1600, link: { rtt_ms: 420.4, down_kbps: 31, mode: 'phone' } };
  for (const [lang, want] of [
    ['en', 'Heard in 420 ms. Reply started in 1.6 s. 420 ms, 31 kbps, phone voice.'],
    ['ja', null],
  ]) {
    const { shell } = fakeShell({ lang });
    const prev = bindShell(shell);
    try {
      const line = timingsLine(times);
      assert.doesNotMatch(line, /·/);
      if (want) assert.equal(line, want);
      else assert.match(line, /^[^。]+。[^。]+。[^。]+。$/, `${lang}: three sentences ending in 。, no spaces between (${line})`);
    } finally { bindShell(prev); }
  }
}));

test('locales: the stock voice and the default voice are two different words in every language (1.0.1, audit L14)', () => {
  for (const lang of ['en', 'de', 'es', 'fr', 'pt', 'ja', 'zh', 'ar']) {
    const b = loadBundle(lang);
    assert.notEqual(b.drive.default_voice, b.drive.voice_stock, `${lang}: drive.default_voice vs drive.voice_stock`);
    assert.notEqual(b.voices.default_badge, b.voices.stock_badge, `${lang}: voices.default_badge vs voices.stock_badge`);
    assert.doesNotMatch(b.drive.timing_link, /·/, `${lang}: drive.timing_link`);
  }
  const DE = loadBundle('de');
  assert.equal(DE.drive.voice_stock, 'Mitgelieferte Stimme');
  assert.equal(DE.voices.stock_badge, 'Mitgeliefert');
});

test('timings line: heard / first audio, plus the link line when the server sent one (Voice lab)', () => {
  const { shell } = { shell: { i18n: { t: (k, v) => `${k}:${JSON.stringify(v || {})}` } } };
  const prev = bindShell(shell);
  try {
    assert.equal(timingsLine({}), '');
    const line = timingsLine({ heard: 420, first: 1600, link: { rtt_ms: 420.4, down_kbps: 31, mode: 'phone' } });
    assert.match(line, /drive\.timing_heard:\{"t":"420 ms"\}/);
    assert.match(line, /drive\.timing_first:\{"t":"1\.6 s"\}/);
    assert.match(line, /drive\.timing_link:\{"rtt":420,"kbps":31,"mode":"drive\.mode_phone/);
  } finally { bindShell(prev); }
  const m = noteMetrics({ type: 'metrics', speculation: { started: 2 } });
  assert.equal(m.speculation.started, 2);
  noteMetrics({ type: 'metrics', link: { rtt_ms: 9 } });
  assert.equal(getLastMetrics().speculation.started, 2, 'merged, not replaced');
});

test('history: the shell\'s history.push when present (C-§E.1), else the browser\'s', () => {
  const calls = [];
  const pop = pushHistory({ push: (tag, onBack) => { calls.push(tag); return () => calls.push('pop'); } }, () => {});
  assert.deepEqual(calls, ['voice']);
  pop();
  assert.deepEqual(calls, ['voice', 'pop']);
});

// ------------------------------------------------- the overlay under jsdom ---

/** Fake Web Audio + mic + socket, recording what the overlay does. */
function fakeAudioWorld() {
  const world = { sockets: [], oscillators: [], sources: [], gains: [], micStarted: 0 };
  class FakeParam { constructor() { this.value = 1; } cancelScheduledValues() {} setTargetAtTime(v) { this.value = v; } setValueAtTime() {} exponentialRampToValueAtTime() {} }
  class FakeAC {
    constructor() {
      this.currentTime = 0; this.state = 'running'; this.destination = {}; this.sampleRate = 48000;
      this.audioWorklet = { addModule: async (url) => { world.workletUrl = url; } };
    }
    resume() { return Promise.resolve(); }
    close() { this.state = 'closed'; return Promise.resolve(); }
    createGain() { const g = { gain: new FakeParam(), to: null, connect(t) { g.to = t; } }; world.gains.push(g); return g; }
    createAnalyser() { return { fftSize: 512, connect() {}, getFloatTimeDomainData(b) { b.fill(0); } }; }
    createBuffer(ch, len, sr) { const d = new Float32Array(len); return { duration: len / sr, getChannelData: () => d }; }
    createBufferSource() {
      const s = { onended: null, connect() {}, start() {}, stop() {} };
      world.sources.push(s);
      return s;
    }
    createOscillator() {
      const o = { frequency: { value: 0 }, connect() {}, start() {}, stop() {} };
      world.oscillators.push(o);
      return o;
    }
    createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
  }
  // The mic node records what it is told; the player node runs the REAL PlayerCore
  // (voice-player-worklet.js) so `played`/`idle` come back as in a browser.
  world.players = [];
  class FakeNode {
    constructor(ac, name) {
      this.name = name;
      this.port = { posted: [], postMessage: (m) => { this.port.posted.push(m); if (this.core) this.core.onMessage(m); }, onmessage: null };
      if (name === 'drive-player') {
        this.core = new PlayerCore({ postMessage: (m) => this.port.onmessage && this.port.onmessage({ data: m }) }, 48000);
        world.players.push(this);
      }
      if (name === 'drive-mic') world.mic = this;
    }
    connect() {}
  }
  /** Play `ms` of reply audio on every player node. */
  world.render = (ms) => {
    const out = new Float32Array(128);
    for (let done = 0; done < ms; done += 128 / 48) for (const p of world.players) p.core.render(out);
  };
  class FakeWS {
    constructor(url) { this.url = url; this.readyState = 0; this.sent = []; this.closed = null; world.sockets.push(this); }
    send(d) {
      const f = typeof d === 'string' ? JSON.parse(d) : d;
      this.sent.push(f);
      // A live server answers every ping at once (C.4 pong).
      if (f && f.type === 'ping' && this.readyState === 1) this.msg({ type: 'pong', t: f.t, rx_off: 0, srv_t: 0 });
    }
    close(code) { this.closed = code || 1000; this.readyState = 3; }
    open() { this.readyState = 1; this.onopen && this.onopen(); }
    msg(obj) { this.onmessage && this.onmessage({ data: typeof obj === 'string' || obj instanceof ArrayBuffer ? obj : JSON.stringify(obj) }); }
    drop(code, reason = '') { this.readyState = 3; this.onclose && this.onclose({ code, reason }); }
    frames(type) { return this.sent.filter((f) => f && f.type === type); }
  }
  class FakeAudio { constructor() { this.loop = false; } play() { return Promise.resolve(); } pause() {} }
  world.globals = { AudioContext: FakeAC, AudioWorkletNode: FakeNode, WebSocket: FakeWS, Audio: FakeAudio };
  world.ws = () => world.sockets.at(-1);
  world.freqs = () => world.oscillators.map((o) => o.frequency.value);
  return world;
}

async function openOverlay(world, { lang = 'en', toast = [], openSettings = null, ctx: extra = {}, devices = [] } = {}) {
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: async () => { world.micStarted += 1; return { getTracks: () => [{ stop() {} }] }; }, enumerateDevices: async () => devices },
  });
  const fs = fakeShell({ lang });
  const prev = bindShell(fs.shell);
  const button = document.createElement('button');
  document.body.append(button);
  const thread = { id: 'th-1', bot_id: 'nova', title: 'Evening' };
  const bot = { id: 'nova', name: 'Nova', voice: '' };
  const d = initDrive(button, {
    getThread: () => thread, getBot: () => bot, isLocked: () => false,
    toast: (m) => toast.push(m), getAvatar: () => ({ src: '', letter: 'S' }),
    voiceStatus: () => ({ enabled: true, profiles: [], builtin_voices: [] }),
    openDriveSettings: openSettings || (() => {}), history: fs.shell.history,
    ...extra,
  });
  button.click();
  await settle();
  const ws = world.ws();
  ws.open();
  ws.msg({ type: 'ready', sample_rate_in: 16000 });
  await settle();
  const overlay = document.querySelector('.drive-overlay');
  return { d, ws, overlay, fs, button, restore: () => bindShell(prev), word: () => overlay.querySelector('.drive-state').textContent };
}

/**
 * Advance mocked time in small steps: node's MockTimers moves Date to the
 * end of a large tick() before it fires the intervals inside it, which no
 * real clock does (a 2 s heartbeat would see 5 minutes of silence at once).
 */
function advance(t, ms, step = 500) {
  for (let left = ms; left > 0; left -= step) t.mock.timers.tick(Math.min(step, left));
}

function replyAudio(ws, { seq = 1, gen = 0, text = 'Hello there.', kind = 'reply', chunk = 0 } = {}) {
  ws.msg({ type: 'audio', gen, seq, chunk, sample_rate: 24000, text, message_id: 'm-1', kind });
  ws.msg(new Int16Array(2400).fill(3000).buffer);
}

/** v3: a sentence's `say`, then `ms` of its PCM16 audio as wire3 binary frames. */
function sayWithAudio(ws, { seq = 1, gen = 0, text = 'Hello.', role = 'character', mid = 'm-1', ms = 200, kind = 'reply' } = {}) {
  ws.msg({ type: 'say', gen, seq, text, kind, role, message_id: mid, t: 1 });
  for (let left = ms; left > 0; left -= 40) {
    const b = new Uint8Array(40 * 24 * 2).fill(16);
    ws.msg(packDown(CODEC.pcm16, KIND[kind], gen, seq, 0, [b]).buffer);
  }
}

// ---- 1.7.1: the Mute button mutes the microphone on this device --------------
// The worklet sends silence in place of the room; the server is told (`pause`) only once the
// silence that ends the listener's sentence has gone up. With nothing being said that is at
// once, which every older Mute test in this file covers (one `pause`, the worklet off).
const micFrame = (world) => world.mic.port.onmessage({ data: { off: 0, buf: new Int16Array(320).buffer } });
const upFrames = (ws) => ws.sent.filter((f) => f instanceof ArrayBuffer || ArrayBuffer.isView(f)).length;
const micPosts = (world, from) => world.mic.port.posted.slice(from);

test('overlay: Mute in the middle of a sentence sends silence and no `pause` until the mic gate closes', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    const o = await openOverlay(world);
    try {
      o.ws.msg({ type: 'state', state: 'hearing' });
      micFrame(world);                                           // the gate is open: words are going up
      const up = upFrames(o.ws);
      assert.ok(up >= 1);
      const sent = o.ws.sent.length;
      const posted = world.mic.port.posted.length;
      o.overlay.querySelector('.drive-pause').click();           // Mute
      assert.deepEqual(micPosts(world, posted), [{ muted: true }], 'silence in place of the room; the mic is not switched off');
      assert.equal(o.overlay.dataset.state, 'paused');
      assert.equal(o.overlay.querySelector('.drive-pause').dataset.muted, '1');
      micFrame(world); micFrame(world);                          // the hangover: silence
      assert.equal(upFrames(o.ws), up + 2, 'the silence the server needs to end the sentence goes up');
      assert.equal(o.ws.frames('pause').length, 0, 'the sentence is not thrown away');
      // The server ends the turn the ordinary way; its states do not unmute the screen.
      o.ws.msg({ type: 'eot', reason: 'silence', upto: 0 });
      o.ws.msg({ type: 'state', state: 'thinking' });
      assert.equal(o.overlay.dataset.state, 'paused');
      // The gate closes: now the server is told, once.
      world.mic.port.onmessage({ data: { gate: 'closed', off: 960 } });
      assert.deepEqual(o.ws.sent.slice(sent).filter((f) => f && f.type && !['ping', 'heard'].includes(f.type)).map((f) => f.type), ['pause']);
      assert.deepEqual(world.mic.port.posted.at(-1), { enabled: false });
      world.mic.port.onmessage({ data: { gate: 'closed', off: 960 } });
      assert.equal(o.ws.frames('pause').length, 1);
      // Unmute: `start`, the microphone back.
      o.overlay.querySelector('.drive-pause').click();
      assert.equal(o.ws.sent.at(-1).type, 'start');
      assert.deepEqual(world.mic.port.posted.at(-1), { enabled: true, muted: false });
    } finally { o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: Unmute before the sentence\'s silence is over: the server never hears of the mute', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    const o = await openOverlay(world);
    try {
      o.ws.msg({ type: 'state', state: 'hearing' });
      micFrame(world);
      o.overlay.querySelector('.drive-pause').click();           // Mute (a cough)
      micFrame(world);
      o.overlay.querySelector('.drive-pause').click();           // Unmute
      assert.equal(o.ws.frames('pause').length, 0);
      assert.deepEqual(world.mic.port.posted.at(-1), { enabled: true, muted: false });
      world.mic.port.onmessage({ data: { gate: 'closed', off: 960 } });      // a later, ordinary gate close
      assert.equal(o.ws.frames('pause').length, 0, 'an unmuted mic never pauses on a gate close');
    } finally { o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: Mute with frames that never stop (no gate): told after the silence, never while the server is still hearing, at the latest after 20 s', dom, async (t) => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 2_000_000 });
    const o = await openOverlay(world);
    // (every 100 ms a frame, so the line is never quiet: the no-gate case)
    const run = (ms) => { for (let i = 0; i < ms / 100; i++) { micFrame(world); advance(t, 100, 100); } };
    try {
      o.ws.msg({ type: 'state', state: 'hearing' });
      micFrame(world);
      o.overlay.querySelector('.drive-pause').click();           // Mute
      run(4000);
      assert.equal(o.ws.frames('pause').length, 0, 'the server still says hearing: the sentence is not over');
      o.ws.msg({ type: 'state', state: 'thinking' });
      run(500);
      assert.equal(o.ws.frames('pause').length, 1, 'the turn has ended and 3 s of silence went up');
      assert.deepEqual(world.mic.port.posted.at(-1), { enabled: false });
      // A server that never leaves hearing does not keep a muted mic line open.
      o.overlay.querySelector('.drive-pause').click();           // Unmute
      o.ws.msg({ type: 'state', state: 'hearing' });
      micFrame(world);
      o.overlay.querySelector('.drive-pause').click();           // Mute
      run(19000);
      assert.equal(o.ws.frames('pause').length, 1);
      run(1500);
      assert.equal(o.ws.frames('pause').length, 2);
    } finally { o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: Mute with the gate on waits for the gate, however long the frames keep coming', dom, async (t) => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 2_500_000 });
    const o = await openOverlay(world);
    const run = (ms) => { for (let i = 0; i < ms / 100; i++) { micFrame(world); advance(t, 100, 100); } };
    try {
      o.ws.msg({ type: 'ready', proto: 3, sid: 'aaaa', sample_rate_in: 16000, gate: { pre_roll_ms: 300, hangover_s: 2.5 } });
      micFrame(world);                                           // speech the server has not reported yet (a slow link)
      o.overlay.querySelector('.drive-pause').click();           // Mute
      run(6000);
      assert.equal(o.ws.frames('pause').length, 0, 'the gate is still open: no fixed wait with a gate');
      world.mic.port.onmessage({ data: { gate: 'closed', off: 960 } });
      assert.equal(o.ws.frames('pause').length, 1);
    } finally { o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: muted, then the link drops and comes back: only `start` on the new socket, `pause` after the replayed audio has had its time', dom, async (t) => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 3_500_000 });
    const o = await openOverlay(world);
    const types = (ws) => ws.sent.filter((f) => f && f.type && !['ping', 'heard', 'link', 'cursor'].includes(f.type)).map((f) => f.type);
    try {
      o.ws.msg({ type: 'ready', proto: 3, sid: 'aaaa', sample_rate_in: 16000, gate: { pre_roll_ms: 300, hangover_s: 2.5 } });
      o.overlay.querySelector('.drive-pause').click();           // Mute with nothing on its way: told at once
      assert.equal(o.ws.frames('pause').length, 1);
      o.ws.drop(1006);
      advance(t, 3000);
      const ws = world.ws();
      assert.notEqual(ws, o.ws, 'reconnected');
      ws.open();
      assert.deepEqual(types(ws), ['start'], 'no `pause` ahead of what the ring replays');
      ws.msg({ type: 'ready', proto: 3, sid: 'bbbb', sample_rate_in: 16000, gate: { pre_roll_ms: 300, hangover_s: 2.5 } });
      advance(t, 4000, 250);
      assert.ok(!types(ws).includes('pause'), 'still inside the replay time');
      // The replayed sentence is being heard: the server says so, and the mute waits for it.
      ws.msg({ type: 'state', state: 'hearing' });
      advance(t, 3000, 250);
      assert.ok(!types(ws).includes('pause'));
      ws.msg({ type: 'state', state: 'thinking' });
      advance(t, 500, 250);
      assert.equal(types(ws).filter((x) => x === 'pause').length, 1, 'then the server is told, once');
      assert.equal(o.overlay.querySelector('.drive-pause').dataset.muted, '1');
    } finally { o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: the Type button still switches the mic off at once and tells the server, a sentence or not', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    const o = await openOverlay(world);
    try {
      o.ws.msg({ type: 'state', state: 'hearing' });
      micFrame(world);
      const up = upFrames(o.ws);
      o.overlay.querySelector('.drive-type').click();
      assert.deepEqual(o.ws.sent.at(-1), { type: 'pause' });
      assert.deepEqual(world.mic.port.posted.at(-1), { enabled: false });
      micFrame(world);
      assert.equal(upFrames(o.ws), up, 'nothing goes up with the microphone off');
    } finally { o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: Pause sends ONLY `pause`; a playing reply finishes under "Paused — still speaking"; the tap interrupts (M7)', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    const o = await openOverlay(world);
    try {
      assert.equal(o.overlay.dataset.state, 'listening');
      replyAudio(o.ws);
      o.ws.msg({ type: 'state', state: 'speaking' });
      const before = o.ws.sent.length;
      o.overlay.querySelector('.drive-pause').click();
      const after = o.ws.sent.slice(before);
      assert.deepEqual(after.map((f) => f.type), ['pause']);
      assert.equal(o.overlay.dataset.state, 'paused');
      assert.equal(o.word(), EN.drive.paused_speaking);
      assert.match(o.overlay.querySelector('.drive-pause').textContent, new RegExp(EN.drive.resume));
      assert.equal(o.overlay.querySelector('.drive-hint').textContent, EN.drive.hint_interrupt, 'the hint names the interrupt, not "listen"');
      // The picture tap while the reply plays is the interrupt.
      o.overlay.querySelector('.drive-ring').click();
      assert.equal(o.ws.frames('stop_playback').length, 1);
      // Reply over, server says paused: the plain word.
      o.ws.msg({ type: 'state', state: 'paused' });
      assert.equal(o.word(), EN.drive.state_paused);
      o.overlay.querySelector('.drive-pause').click();          // Resume
      assert.equal(o.ws.sent.at(-1).type, 'start');
    } finally { o.d.close(); o.restore(); }
  }, world.globals);
});

test('overlay: one sound per turn end — the eot tone is dropped when an ack or the first sentence arrives within 800 ms', dom, async (t) => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    const o = await openOverlay(world);
    t.mock.timers.enable({ apis: ['setTimeout'] });
    try {
      const EOT = EARCONS.eot[0];
      const count = (f) => world.freqs().filter((x) => x === f).length;
      o.ws.msg({ type: 'eot', reason: 'silence', upto: 16000 });
      t.mock.timers.tick(300);
      o.ws.msg({ type: 'ack' });
      t.mock.timers.tick(1000);
      assert.equal(count(EOT), 0, 'ack in the window: no eot tone');
      assert.ok(count(EARCONS.ack[0]) >= 1, 'the ack earcon is the one sound');
      o.ws.msg({ type: 'eot', reason: 'silence', upto: 32000 });
      t.mock.timers.tick(200);
      o.ws.msg({ type: 'say', gen: 0, seq: 2, text: 'Sure.', kind: 'reply', role: 'character', message_id: 'm-2', t: 1 });
      t.mock.timers.tick(1000);
      assert.equal(count(EOT), 0, 'first reply sentence in the window: no eot tone');
      o.ws.msg({ type: 'eot', reason: 'silence', upto: 48000 });
      t.mock.timers.tick(EOT_TONE_HOLD_MS + 1);
      assert.equal(count(EOT), 1, 'nothing came: the tone plays');
    } finally { t.mock.timers.reset(); o.d.close(); o.restore(); }
  }, world.globals);
});

test('overlay: first-run hint on the first three opens per device, then gone; English-only line first in another language', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    const tips = [];
    for (let i = 0; i < 4; i++) {
      const o = await openOverlay(world);
      const tip = o.overlay.querySelector('.drive-tip');
      tips.push(tip.hidden ? null : tip.textContent);
      o.d.close({ quiet: true }); o.restore();
    }
    assert.deepEqual(tips, [EN.drive.first_run_hint, EN.drive.first_run_hint, EN.drive.first_run_hint, null]);
  }, world.globals);
  await withDom(async () => {
    const DE = loadBundle('de');
    const o = await openOverlay(world, { lang: 'de' });
    try { assert.equal(o.overlay.querySelector('.drive-tip').textContent, DE.drive.english_only); }
    finally { o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: "Got it — go on?" only for holds ≥ 600 ms; live captions dim the tail; narrator sentences italic', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    const o = await openOverlay(world);
    try {
      assert.equal(GOTIT_MIN_HOLD_MS, 600);
      o.ws.msg({ type: 'state', state: 'hearing' });
      o.ws.msg({ type: 'eot_soft', p: 0.6, hold_ms: 300 });
      assert.equal(o.word(), EN.drive.state_hearing);
      o.ws.msg({ type: 'eot_soft', p: 0.6, hold_ms: 800 });
      assert.equal(o.word(), EN.drive.state_gotit_goon);
      o.ws.msg({ type: 'partial', committed: 'What is on my', tail: 'calendar', stable: 4, t: 1.2 });
      const you = o.overlay.querySelector('.drive-you');
      assert.equal(you.querySelector('.drive-committed').textContent, 'What is on my');
      assert.equal(you.querySelector('.drive-tail').textContent, 'calendar');
      o.ws.msg({ type: 'transcript', text: 'What is on my calendar', merged: false, message_id: 'u-1', upto: 32000 });
      assert.equal(you.querySelector('.drive-tail'), null);
      o.ws.msg({ type: 'ready', proto: 3, sid: 'aaaa', sample_rate_in: 16000 });
      sayWithAudio(o.ws, { seq: 3, text: 'She leans in.', role: 'narrator', mid: 'm-3' });
      sayWithAudio(o.ws, { seq: 4, text: 'Tell me more.', mid: 'm-3' });
      assert.equal(o.overlay.querySelectorAll('.drive-them .drive-sentence').length, 0, 'a caption waits for its audio to play');
      world.render(450);
      o.ws.msg({ type: 'say', gen: 0, seq: 4, text: 'Tell me more.', kind: 'reply', message_id: 'm-3', t: 2 });  // re-sent: no duplicate
      const spans = [...o.overlay.querySelectorAll('.drive-them .drive-sentence')];
      assert.deepEqual(spans.map((s) => s.textContent.trim()), ['She leans in.', 'Tell me more.']);
      assert.ok(spans[0].classList.contains('drive-narrator'));
      assert.ok(!spans[1].classList.contains('drive-narrator'));
    } finally { o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: All settings… opens Settings over the voice chat with the mic paused — the socket stays (L8)', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    let opened = 0;
    const o = await openOverlay(world, { openSettings: () => { opened += 1; } });
    try {
      o.overlay.querySelector('.drive-gear').click();
      await settle(20);
      const all = document.querySelector('#drive-sheet-all');
      assert.ok(all, 'the quick sheet is open');
      all.click();
      assert.equal(opened, 1);
      assert.equal(o.ws.closed, null, 'never hangs up');
      assert.ok(document.querySelector('.drive-overlay'), 'the voice chat is still there');
      assert.equal(o.ws.sent.at(-1).type, 'pause');
      assert.equal(document.querySelector('.drive-sheet'), null, 'the sheet closed');
    } finally { o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: Hang up when quiet → quiet_check → hang-up 20 s later with "Voice chat ended."', dom, async (t) => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    localStorage.setItem('dispatch-drive', JSON.stringify({ v: 3, hangupQuietMin: 5, firstRunOpens: 3 }));
    t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 1_000_000 });
    const toasts = [];
    const o = await openOverlay(world, { toast: toasts });
    try {
      advance(t, 5 * 60000);
      assert.equal(o.ws.frames('quiet_check').length, 1);
      o.ws.msg({ type: 'say', gen: 0, seq: 9, text: 'Still there?', kind: 'notice', t: 1 });
      advance(t, QUIET_GRACE_MS + 1000);
      assert.equal(document.querySelector('.drive-overlay'), null, 'hung up');
      assert.deepEqual(toasts, [EN.drive.ended]);
      assert.equal(o.ws.closed, 1000);
    } finally { t.mock.timers.reset(); o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: speaking after "Still there?" keeps the voice chat open', dom, async (t) => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    localStorage.setItem('dispatch-drive', JSON.stringify({ v: 3, hangupQuietMin: 5, firstRunOpens: 3 }));
    t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 1_000_000 });
    const o = await openOverlay(world);
    try {
      advance(t, 5 * 60000);
      assert.equal(o.ws.frames('quiet_check').length, 1);
      advance(t, 5000);
      o.ws.msg({ type: 'state', state: 'hearing' });
      advance(t, QUIET_GRACE_MS + 1000);
      assert.ok(document.querySelector('.drive-overlay'), 'still open');
    } finally { t.mock.timers.reset(); o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: the server speaking "Still there?" does not cancel its own check (review M3)', dom, async (t) => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    localStorage.setItem('dispatch-drive', JSON.stringify({ v: 3, hangupQuietMin: 5, firstRunOpens: 3 }));
    t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 1_000_000 });
    const toasts = [];
    const o = await openOverlay(world, { toast: toasts });
    try {
      advance(t, 5 * 60000);
      assert.equal(o.ws.frames('quiet_check').length, 1);
      // What the real TTS worker reports while it plays the notice.
      o.ws.msg({ type: 'say', gen: 0, seq: 9, text: 'Still there?', kind: 'notice', t: 1 });
      o.ws.msg({ type: 'state', state: 'speaking' });
      replyAudio(o.ws, { seq: 9, text: 'Still there?', kind: 'notice' });
      advance(t, 2000);
      o.ws.msg({ type: 'state', state: 'listening' });
      advance(t, QUIET_GRACE_MS);
      assert.equal(document.querySelector('.drive-overlay'), null, 'hung up');
      assert.deepEqual(toasts, [EN.drive.ended]);
    } finally { t.mock.timers.reset(); o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: with the microphone paused, Hang up when quiet ends the chat without asking (review L5)', dom, async (t) => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    localStorage.setItem('dispatch-drive', JSON.stringify({ v: 3, hangupQuietMin: 5, firstRunOpens: 3 }));
    t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 1_000_000 });
    const toasts = [];
    const o = await openOverlay(world, { toast: toasts });
    try {
      o.overlay.querySelector('.drive-pause').click();
      assert.equal(o.ws.frames('pause').length, 1);
      advance(t, 4 * 60000);
      assert.ok(document.querySelector('.drive-overlay'), 'still open at 4 min');
      advance(t, 60000 + 1000);
      assert.equal(o.ws.frames('quiet_check').length, 0, 'never asks someone who cannot answer');
      assert.equal(document.querySelector('.drive-overlay'), null, 'hung up');
      assert.deepEqual(toasts, [EN.drive.ended]);
    } finally { t.mock.timers.reset(); o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: a reply after a reconnect shows its captions although its seq repeats (review L1)', dom, async (t) => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    localStorage.setItem('dispatch-drive', JSON.stringify({ v: 3, firstRunOpens: 3 }));
    t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 3_000_000 });
    const o = await openOverlay(world);
    try {
      o.ws.msg({ type: 'ready', proto: 3, sid: 'aaaa', sample_rate_in: 16000 });
      sayWithAudio(o.ws, { seq: 1, text: 'Alpha one.', mid: 'm1' });
      o.ws.msg({ type: 'say_end', gen: 0, message_id: 'm1', last_seq: 1 });
      world.render(300);
      o.ws.drop(1006);
      advance(t, 3000);
      const ws = world.ws();
      assert.notEqual(ws, o.ws, 'reconnected');
      ws.open();
      ws.msg({ type: 'ready', proto: 3, sid: 'bbbb', sample_rate_in: 16000 });
      sayWithAudio(ws, { seq: 1, text: 'Beta two.', mid: 'm2' });
      world.render(150);
      const lines = [...document.querySelectorAll('.drive-sentence')].map((n) => n.textContent.trim());
      assert.deepEqual(lines, ['Alpha one.', 'Beta two.']);
      // The same session re-sending a sentence is still shown once.
      ws.msg({ type: 'say', gen: 0, seq: 1, text: 'Beta two.', kind: 'reply', message_id: 'm2', t: 1 });
      assert.equal(document.querySelectorAll('.drive-sentence').length, 2);
    } finally { t.mock.timers.reset(); o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: a reply resumed after a drop restarts the cut sentence on the SAME caption line (§5.5, no repeat on screen)', dom, async (t) => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    localStorage.setItem('dispatch-drive', JSON.stringify({ v: 3, firstRunOpens: 3 }));
    t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 3_000_000 });
    const o = await openOverlay(world);
    try {
      o.ws.msg({ type: 'ready', proto: 3, sid: 'aaaa', sample_rate_in: 16000 });
      o.ws.msg({ type: 'transcript', text: 'What is on today?', merged: false, message_id: 'u1' });
      sayWithAudio(o.ws, { seq: 1, text: 'Point one.', mid: 'r1' });
      o.ws.msg({ type: 'audio_end', gen: 0, seq: 1, kind: 'reply' });
      sayWithAudio(o.ws, { seq: 2, text: 'Point two is cut.', mid: 'r1', ms: 120 });   // no audio_end: cut mid-way
      world.render(300);
      const lines = () => [...document.querySelectorAll('.drive-sentence')].map((n) => n.textContent.trim());
      assert.deepEqual(lines(), ['Point one.', 'Point two is cut.']);
      o.ws.drop(1006);
      advance(t, 3000);
      const ws = world.ws();
      assert.notEqual(ws, o.ws, 'reconnected');
      ws.open();
      ws.msg({ type: 'ready', proto: 3, sid: 'bbbb', sample_rate_in: 16000 });
      // The server resumes from the cut sentence (after_partial = 1): it is seq 1 of the new session.
      sayWithAudio(ws, { seq: 1, text: 'Point two is cut.', mid: 'r1', ms: 400 });
      sayWithAudio(ws, { seq: 2, text: 'Point three.', mid: 'r1', ms: 200 });
      world.render(700);
      assert.deepEqual(lines(), ['Point one.', 'Point two is cut.', 'Point three.'], 'the restarted sentence is not shown twice');
      // A different reply in the SAME session may repeat words on purpose: shown again.
      ws.msg({ type: 'transcript', text: 'Again?', merged: false, message_id: 'u2' });
      sayWithAudio(ws, { seq: 3, text: 'Point three.', mid: 'r2', ms: 200 });
      sayWithAudio(ws, { seq: 4, text: 'Point three.', mid: 'r2', ms: 200 });
      world.render(500);
      assert.deepEqual(lines(), ['Point three.', 'Point three.'], 'same-session repeats are two sentences');
    } finally { t.mock.timers.reset(); o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: a slow model load (no `ready` for 12 s) is not a dead link (review L2)', dom, async (t) => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 4_000_000 });
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }), enumerateDevices: async () => [] },
    });
    const fs = fakeShell({ lang: 'en' });
    const prev = bindShell(fs.shell);
    const button = document.createElement('button');
    document.body.append(button);
    const d = initDrive(button, {
      getThread: () => ({ id: 'th-1', bot_id: 'nova', title: 'Evening' }), getBot: () => ({ id: 'nova', name: 'Nova' }),
      isLocked: () => false, toast: () => {}, getAvatar: () => ({ src: '', letter: 'S' }),
      voiceStatus: () => ({ enabled: true, profiles: [], builtin_voices: [] }), openDriveSettings: () => {}, history: fs.shell.history,
    });
    try {
      button.click();
      await settle();
      const ws = world.ws();
      ws.readyState = 1;
      ws.send = (x) => { ws.sent.push(typeof x === 'string' ? JSON.parse(x) : x); };   // loading: no pongs
      ws.onopen();
      advance(t, 12000);
      assert.equal(world.sockets.length, 1, 'no reconnect while the models load');
      assert.ok(ws.frames('ping').length >= 5, 'pings still go out');
      assert.equal(ws.closed, null);
      const overlay = document.querySelector('.drive-overlay');
      assert.equal(overlay.dataset.state, 'connecting');
      ws.msg({ type: 'ready', sample_rate_in: 16000 });
      assert.equal(overlay.dataset.state, 'listening');
      advance(t, 9000);
      assert.equal(world.sockets.length, 2, 'after `ready`, 8 s of silence is a dead link again');
    } finally { t.mock.timers.reset(); d.close({ quiet: true }); bindShell(prev); }
  }, world.globals);
});

test('overlay: Follow-up back to "the bot\'s default" tells the open session with null, once (review L4, Amendment T7a-7)', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    localStorage.setItem('dispatch-drive', JSON.stringify({ v: 3, firstRunOpens: 3 }));
    const o = await openOverlay(world);
    try {
      assert.equal('follow_up' in o.ws.frames('start').at(-1), false, 'a fresh device sends no follow_up');
      saveDriveSettings(localStorage, { followUp: false });
      assert.equal(o.ws.frames('start').at(-1).follow_up, false);
      saveDriveSettings(localStorage, { followUp: null });
      assert.equal(o.ws.frames('start').at(-1).follow_up, null, 'the session drops its explicit value');
      saveDriveSettings(localStorage, { patience: 'patient' });
      assert.equal('follow_up' in o.ws.frames('start').at(-1), false, 'then absent again');
    } finally { o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: the Voice lab\'s Reset reaches the open session once as start.rt.learned_reset (T7a-6)', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    localStorage.setItem('dispatch-drive', JSON.stringify({ v: 3, firstRunOpens: 3, learned: { probeMs: 300, holdMs: 700 } }));
    const o = await openOverlay(world);
    try {
      assert.deepEqual(o.ws.frames('start').at(-1).rt.learned, { probe_ms: 300, hold_ms: 700 }, 'the blob seeds the server');
      saveDriveSettings(localStorage, { learned: null, learnedReset: true });     // the lab's Reset
      const resets = o.ws.frames('start').filter((f) => f.rt && f.rt.learned_reset === true);
      assert.equal(resets.length, 1, 'sent once');
      assert.equal(JSON.parse(localStorage.getItem('dispatch-drive')).learnedReset, false, 'then cleared');
      saveDriveSettings(localStorage, { patience: 'patient' });
      assert.equal('learned_reset' in o.ws.frames('start').at(-1).rt, false, 'never again');
    } finally { o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: the quick sheet re-reads the roster before it shows "{Bot}\'s voice" (review L6)', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    localStorage.setItem('dispatch-drive', JSON.stringify({ v: 3, firstRunOpens: 3 }));
    let current = { id: 'nova', name: 'Nova', voice: '' };
    let reloads = 0;
    const o = await openOverlay(world, { ctx: {
      getBot: () => current,
      voiceStatus: () => ({ enabled: true, default_voice: 'p1', profiles: [{ id: 'p1', name: 'Robin' }, { id: 'p2', name: 'Kit' }], builtin_voices: [] }),
      reloadBots: async () => { reloads += 1; current = { ...current, voice: 'p2' }; },
    } });
    try {
      o.overlay.querySelector('.drive-gear').click();
      await settle(20);
      assert.equal(reloads, 1);
      assert.equal(document.querySelector('#drive-sheet-voice').value, 'p2', 'the value saved elsewhere, not the stale one');
    } finally { o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: a dropped link retries, says "Waiting for signal" after 60 s, and gets back to listening (§5.5)', dom, async (t) => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 2_000_000 });
    const o = await openOverlay(world);
    try {
      o.ws.drop(1006);
      assert.equal(o.overlay.dataset.state, 'offline');
      // Keep failing for a minute.
      for (let i = 0; i < 20 && Date.now() < 2_000_000 + WAITING_AFTER_MS + 1000; i++) {
        advance(t, 8000);
        world.ws().drop(1006);
      }
      assert.equal(o.overlay.dataset.state, 'waiting');
      assert.equal(o.word(), EN.drive.state_waiting);
      assert.match(o.overlay.querySelector('.drive-hint').textContent, new RegExp(EN.drive.hint_waiting.slice(0, 9)));
      const n = world.sockets.length;
      advance(t, WAITING_RETRY_MS);
      assert.equal(world.sockets.length, n + 1, 'retries every 15 s while waiting');
      const ws = world.ws();
      ws.open();
      ws.msg({ type: 'ready' });
      assert.equal(o.overlay.dataset.state, 'listening');
    } finally { t.mock.timers.reset(); o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: the first-run tip is hidden while offline or waiting and back with listening (V2)', dom, async (t) => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 2_000_000 });
    const o = await openOverlay(world);
    const tip = () => o.overlay.querySelector('.drive-tip');
    try {
      assert.equal(tip().hidden, false, 'shown on a first open');
      o.ws.drop(1006);
      assert.equal(o.overlay.dataset.state, 'offline');
      assert.equal(tip().hidden, true, '"talk over me" is no help while offline');
      for (let i = 0; i < 20 && Date.now() < 2_000_000 + WAITING_AFTER_MS + 1000; i++) {
        advance(t, 8000);
        world.ws().drop(1006);
      }
      assert.equal(o.overlay.dataset.state, 'waiting');
      assert.equal(tip().hidden, true, 'nor while waiting for signal');
      advance(t, WAITING_RETRY_MS);
      const ws = world.ws();
      ws.open();
      ws.msg({ type: 'ready' });
      assert.equal(o.overlay.dataset.state, 'listening');
      assert.equal(tip().hidden, false, 'back with listening until the first transcript');
      ws.msg({ type: 'transcript', text: 'Hello there', message_id: 'u-1' });
      assert.equal(tip().hidden, true, 'gone after the first transcript');
      ws.drop(1006);
      advance(t, 1000);
      world.ws().open();
      world.ws().msg({ type: 'ready' });
      assert.equal(tip().hidden, true, 'and stays gone');
    } finally { t.mock.timers.reset(); o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: 1013 "busy" stops with its own words, not a retry loop', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    const o = await openOverlay(world);
    try {
      const n = world.sockets.length;
      o.ws.drop(1013, 'Voice is busy on this server (3 chats open)');
      await settle();
      assert.equal(o.overlay.dataset.state, 'stopped');
      assert.equal(o.overlay.querySelector('.drive-notice').textContent, EN.drive.err_busy);
      assert.equal(world.sockets.length, n, 'no reconnect');
    } finally { o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: Esc hangs up, Space toggles the mic, "Hang up" is the button, the shell history entry is popped', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    const toasts = [];
    const o = await openOverlay(world, { toast: toasts });
    try {
      assert.equal(o.overlay.querySelector('.drive-end').textContent, EN.drive.end);
      assert.equal(document.activeElement, o.overlay.querySelector('.drive-ring'), 'focus starts on the picture');
      assert.equal(o.fs.log.history.length, 1);
      o.overlay.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));
      assert.equal(o.ws.sent.at(-1).type, 'pause');
      o.overlay.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));
      assert.equal(o.ws.sent.at(-1).type, 'start');
      o.overlay.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      assert.equal(document.querySelector('.drive-overlay'), null);
      assert.deepEqual(toasts, [EN.drive.ended]);
      assert.equal(document.activeElement, o.button, 'focus returns to the microphone button');
      assert.equal(o.fs.log.history[0].popped, true);
      assert.match(world.workletUrl, /voice-worklet\.js$/, 'the worklet comes from the add-on, not /static/');
    } finally { o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: with the focus on the picture (where it starts) Space is the microphone, never the tap; U is Undo', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    const o = await openOverlay(world);
    try {
      const ring = o.overlay.querySelector('.drive-ring');
      assert.equal(document.activeElement, ring);
      o.ws.msg({ type: 'ready', proto: 3, sid: 'aaaa', sample_rate_in: 16000 });
      o.ws.msg({ type: 'state', state: 'speaking' });
      sayWithAudio(o.ws, { seq: 1, text: 'A reply that is playing.', ms: 2000 });
      world.render(200);
      const before = o.ws.sent.length;
      const down = new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true });
      ring.dispatchEvent(down);
      const up = new KeyboardEvent('keyup', { key: ' ', code: 'Space', bubbles: true, cancelable: true });
      ring.dispatchEvent(up);
      assert.equal(down.defaultPrevented, true, 'no native button activation on keydown…');
      assert.equal(up.defaultPrevented, true, '…nor on keyup (the tap would interrupt the reply)');
      assert.deepEqual(o.ws.sent.slice(before).map((f) => f.type).filter((x) => x !== 'heard'), ['pause']);
      assert.equal(o.ws.frames('stop_playback').length, 0);
      assert.equal(o.word(), EN.drive.paused_speaking);
      ring.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true }));
      assert.equal(o.ws.sent.at(-1).type, 'start');
      // U on the picture takes the last transcript back.
      o.ws.msg({ type: 'transcript', text: 'Never mind that.', merged: false, message_id: 'u-9' });
      assert.equal(o.overlay.querySelector('.drive-undo').hidden, false);
      ring.dispatchEvent(new KeyboardEvent('keydown', { key: 'u', bubbles: true, cancelable: true }));
      const undo = o.ws.frames('undo').at(-1);
      assert.ok(undo, 'U sends undo');
      assert.equal(undo.message_id, 'u-9');
      // Space is Mute on every button now (the focused button's own tap is held back).
      const end = o.overlay.querySelector('.drive-end');
      const n = o.ws.sent.length;
      const ev = new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true });
      end.dispatchEvent(ev);
      assert.equal(ev.defaultPrevented, true);
      assert.deepEqual(o.ws.sent.slice(n).map((f) => f.type), ['pause']);
    } finally { o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

// ------------------------------------------- part 2: the audio path (drive-audio.js) ---

/** The engine's monotonic clock follows the mocked Date (performance is not mocked by node). */
const mockPerf = () => ({ timeOrigin: 0, now: () => Date.now() });

test('overlay: the socket negotiates v3 (C.1): v=3, the voice chat\'s stream id, codec lists best first', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    const o = await openOverlay(world);
    try {
      const u = new URL(o.ws.url);
      assert.equal(u.searchParams.get('v'), '3');
      assert.match(u.searchParams.get('s'), /^[A-Za-z0-9-]{8,64}$/);
      assert.equal(u.searchParams.get('up'), 'pcm16', 'no WebCodecs here: PCM16 only');
      assert.equal(u.searchParams.get('down'), 'pcm16');
      assert.match(u.searchParams.get('d'), /^[A-Za-z0-9-]{8,64}$/);
      assert.ok(world.players.length === 1, 'the player worklet node exists');
    } finally { o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: a slow link hands the reply to the phone voice and says so on the screen (§5.4, §7.4)', dom, async (t) => {
  const world = fakeAudioWorld();
  const synth = fakeSynth([{ voiceURI: 'v-en', name: 'English', lang: 'en-US', localService: true, default: true }]);
  await withDom(async () => {
    localStorage.setItem('dispatch-drive', JSON.stringify({ v: 3, firstRunOpens: 3 }));
    t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 5_000_000 });
    const o = await openOverlay(world);
    try {
      o.ws.msg({ type: 'ready', proto: 3, sid: 'aaaa', sample_rate_in: 16000, codec_in: 'pcm16', codec_out: 'pcm16' });
      const line = o.overlay.querySelector('.drive-link');
      assert.equal(line.hidden, true);
      o.ws.msg({ type: 'state', state: 'speaking' });
      o.ws.msg({ type: 'say', gen: 0, seq: 1, text: 'This sentence is late.', kind: 'reply', message_id: 'm1', t: 1 });
      advance(t, 6500, 250);
      const link = o.ws.frames('link');
      assert.equal(link.length, 1);
      assert.equal(link[0].mode, 'text');
      assert.equal(link[0].why, 'deadline');
      assert.equal(line.hidden, false);
      assert.equal(line.textContent, EN.drive.link_phone);
      assert.deepEqual(synth.spoken.map((u) => u.text), ['This sentence is late.']);
      synth.start();
      advance(t, 300, 250);
      assert.deepEqual([...document.querySelectorAll('.drive-sentence')].map((n) => n.textContent.trim()), ['This sentence is late.'],
        'the caption appears when the phone starts it');
      // The tap interrupts the phone voice too, and reports what was heard.
      o.overlay.querySelector('.drive-ring').click();
      const stop = o.ws.frames('stop_playback').at(-1);
      assert.equal(stop.heard.source, 'phone');
    } finally { t.mock.timers.reset(); o.d.close({ quiet: true }); o.restore(); }
  }, { ...world.globals, speechSynthesis: synth, SpeechSynthesisUtterance: FakeUtterance, performance: mockPerf() });
});

test('overlay: a duck shows "Hearing you" over a held reply; resume brings "Speaking" back (§4.6)', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    const o = await openOverlay(world);
    try {
      o.ws.msg({ type: 'ready', proto: 3, sid: 'aaaa', sample_rate_in: 16000 });
      o.ws.msg({ type: 'state', state: 'speaking' });
      sayWithAudio(o.ws, { seq: 1, text: 'A long answer.', ms: 2000 });
      world.render(200);
      assert.equal(o.word(), EN.drive.state_speaking);
      o.ws.msg({ type: 'duck', on: true, gen: 0 });
      assert.equal(o.word(), EN.drive.state_hearing);
      assert.equal(o.overlay.dataset.state, 'hearing');
      assert.equal(world.players[0].core.paused, true, 'the player is held');
      o.ws.msg({ type: 'resume', gen: 0, rewind: false });
      assert.equal(o.word(), EN.drive.state_speaking);
      assert.equal(world.players[0].core.paused, false);
    } finally { o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: the picture tap stops a playing reply and the frame carries what was heard (C.3a)', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    const o = await openOverlay(world);
    try {
      o.ws.msg({ type: 'ready', proto: 3, sid: 'aaaa', sample_rate_in: 16000 });
      sayWithAudio(o.ws, { seq: 1, text: 'Stop me here.', ms: 1000 });
      world.render(400);
      o.overlay.querySelector('.drive-ring').click();
      const stop = o.ws.frames('stop_playback').at(-1);
      assert.equal(stop.heard.gen, 0);
      assert.equal(stop.heard.seq, 1);
      assert.equal(stop.heard.source, 'server');
      assert.ok(stop.heard.played_ms > 200, `played_ms ${stop.heard.played_ms}`);
    } finally { o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: speech while waiting for signal gets "No signal. I\'ll send that…"; the reconnect start carries the cursor (§5.5)', dom, async (t) => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    localStorage.setItem('dispatch-drive', JSON.stringify({ v: 3, firstRunOpens: 3 }));
    t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 6_000_000 });
    const o = await openOverlay(world);
    try {
      o.ws.msg({ type: 'ready', proto: 3, sid: 'aaaa', sample_rate_in: 16000, gate: { pre_roll_ms: 300, hangover_s: 2.5 } });
      assert.ok(world.mic, 'the mic worklet exists');
      assert.ok(world.mic.port.posted.some((m) => m.gate && m.gate.on), 'the gate from ready reached the worklet');
      o.ws.msg({ type: 'transcript', text: 'hello', merged: false, message_id: 'u1', upto: 48000 });
      const stream = new URL(o.ws.url).searchParams.get('s');
      // The link dies; after 60 s offline the screen says "Waiting for signal".
      world.sockets.forEach((w) => { w.readyState = 3; });
      o.ws.drop(1006);
      for (let i = 0; i < 6; i++) { advance(t, 10000, 500); const w = world.ws(); if (w.readyState === 0) w.drop(1006); }
      advance(t, 2000, 500);
      assert.equal(o.overlay.dataset.state, 'waiting');
      world.mic.port.onmessage({ data: { speech: true } });
      const n = o.overlay.querySelector('.drive-notice:not(.drive-link)');
      assert.equal(n.hidden, false);
      assert.equal(n.textContent, EN.drive.offline_said);
      // Signal is back: the new socket's start resumes the stream from what the server has.
      advance(t, 16000, 500);
      const ws = world.ws();
      ws.open();
      const start = ws.frames('start')[0];
      assert.deepEqual(start.cursor, { stream, from: 48000 });
      ws.msg({ type: 'ready', proto: 3, sid: 'bbbb', sample_rate_in: 16000 });
      assert.equal(o.overlay.dataset.state, 'listening');
    } finally { t.mock.timers.reset(); o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: the ready tone and "Listening" wait until the microphone is capturing (a slow worklet load on cellular)', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    localStorage.setItem('dispatch-drive', JSON.stringify({ v: 3, firstRunOpens: 3 }));
    let release;
    const gate = new Promise((r) => { release = r; });
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: async () => { await gate; return { getTracks: () => [{ stop() {} }] }; }, enumerateDevices: async () => [] },
    });
    const fs = fakeShell({ lang: 'en' });
    const prev = bindShell(fs.shell);
    const button = document.createElement('button');
    document.body.append(button);
    const d = initDrive(button, {
      getThread: () => ({ id: 'th-1', bot_id: 'nova', title: 'Evening' }), getBot: () => ({ id: 'nova', name: 'Nova' }),
      isLocked: () => false, toast: () => {}, getAvatar: () => ({ src: '', letter: 'S' }),
      voiceStatus: () => ({ enabled: true, profiles: [], builtin_voices: [] }), openDriveSettings: () => {}, history: fs.shell.history,
    });
    try {
      button.click();
      await settle();
      const ws = world.ws();
      ws.open();
      const tones = world.oscillators.length;
      ws.msg({ type: 'ready', proto: 3, sid: 'aaaa', sample_rate_in: 16000 });
      ws.msg({ type: 'state', state: 'listening' });
      const overlay = document.querySelector('.drive-overlay');
      assert.equal(overlay.dataset.state, 'connecting', 'not "Listening" while the mic is not capturing');
      assert.equal(world.oscillators.length, tones, 'no ready tone yet');
      release();
      await settle();
      assert.equal(overlay.dataset.state, 'listening');
      assert.deepEqual(world.freqs().slice(tones), EARCONS.ready, 'the ready tone, once the mic is live');
    } finally { d.close({ quiet: true }); bindShell(prev); }
  }, world.globals);
});

test('prefetchAudioWorklets: both worklet modules once, with the entry\'s ?v= (warm cache for a slow first open)', async () => {
  const urls = [];
  const fakeFetch = (u) => { urls.push(String(u)); return Promise.resolve({ ok: true }); };
  const { prefetchAudioWorklets } = await import('../../src/dispatch_voice/static/drive.js');
  assert.equal(prefetchAudioWorklets(fakeFetch), true);
  assert.equal(prefetchAudioWorklets(fakeFetch), false, 'once per page');
  assert.deepEqual(urls.map((u) => u.split('/').pop().split('?')[0]), ['voice-worklet.js', 'voice-player-worklet.js']);
});

// ------------------------------------------ review T7b round 2: overlay regressions ---

for (const variant of ['v3', 'v2']) {
  test(`overlay (${variant}): after an Undo the next reply plays, is captioned and reports playback_done (review-T7b H2)`, dom, async (t) => {
    const world = fakeAudioWorld();
    await withDom(async () => {
      localStorage.setItem('dispatch-drive', JSON.stringify({ v: 3, firstRunOpens: 3 }));
      t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 5_000_000 });
      const o = await openOverlay(world);
      try {
        if (variant === 'v3') o.ws.msg({ type: 'ready', proto: 3, sid: 'aaaa', sample_rate_in: 16000 });
        o.ws.msg({ type: 'transcript', text: 'Wrong question', merged: false, message_id: 'u1' });
        const undoBtn = o.overlay.querySelector('.drive-undo');
        assert.equal(undoBtn.hidden, false);
        undoBtn.click();
        assert.equal(o.ws.frames('undo').length, 1);
        // The session's _undo: barge_in {gen + 1}, then `undone`.
        o.ws.msg({ type: 'barge_in', gen: 1 });
        o.ws.msg({ type: 'undone', message_id: 'u1' });
        // The next question; its answer comes at gen 1 (gen moves only on barge_in).
        o.ws.msg({ type: 'transcript', text: 'Right question', merged: false, message_id: 'u2' });
        o.ws.msg({ type: 'state', state: 'speaking' });
        if (variant === 'v3') {
          sayWithAudio(o.ws, { seq: 1, gen: 1, text: 'The answer.', mid: 'r2', ms: 400 });
          o.ws.msg({ type: 'audio_end', gen: 1, seq: 1, kind: 'reply' });
          o.ws.msg({ type: 'say_end', gen: 1, message_id: 'r2', last_seq: 1 });
        } else {
          replyAudio(o.ws, { seq: 1, gen: 1, text: 'The answer.' });
        }
        world.render(800);
        await settle();
        const flushes = world.players[0].port.posted.filter((m) => m.type === 'flush').map((m) => m.gen);
        assert.ok(flushes.every((g) => g <= 1), `never flushed past the server's gen (${flushes})`);
        const lines = [...document.querySelectorAll('.drive-sentence')].map((n) => n.textContent.trim());
        assert.deepEqual(lines, ['The answer.'], 'played, so captioned');
        assert.ok(o.ws.frames('playback_done').some((f) => f.gen === 1), 'playback_done for gen 1');
      } finally { t.mock.timers.reset(); o.d.close({ quiet: true }); o.restore(); }
    }, world.globals);
  });
}

test('overlay: "Tap to continue" only when the server says it answers replay_last (review-T7b M1, Amendment T7a-6)', dom, async (t) => {
  for (const cap of [false, true]) {
    const world = fakeAudioWorld();
    await withDom(async () => {
      localStorage.setItem('dispatch-drive', JSON.stringify({ v: 3, firstRunOpens: 3 }));
      t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 7_000_000 });
      const o = await openOverlay(world);
      try {
        const ready = { type: 'ready', proto: 3, sid: 'aaaa', sample_rate_in: 16000 };
        if (cap) ready.replay_last = true;
        o.ws.msg(ready);
        await settle();
        sayWithAudio(o.ws, { seq: 1, text: 'A long answer.', mid: 'r1', ms: 2000 });
        o.ws.msg({ type: 'state', state: 'speaking' });
        world.render(400);
        o.overlay.querySelector('.drive-ring').click();           // tap = stop
        o.ws.msg({ type: 'barge_in', gen: 1 });
        o.ws.msg({ type: 'state', state: 'listening' });
        const hint = o.overlay.querySelector('.drive-hint').textContent;
        o.overlay.querySelector('.drive-ring').click();
        const sent = o.ws.sent.filter((f) => f && f.type && !['ping', 'heard'].includes(f.type)).map((f) => f.type);
        if (cap) {
          assert.equal(hint, EN.drive.hint_resume_after_stop);
          assert.equal(sent.at(-1), 'replay_last');
        } else {
          assert.notEqual(hint, EN.drive.hint_resume_after_stop, 'no promise the server cannot keep');
          assert.ok(!sent.includes('replay_last'), `the tap does its normal thing (${sent.slice(-3)})`);
          assert.equal(sent.at(-1), 'pause');
        }
      } finally { t.mock.timers.reset(); o.d.close({ quiet: true }); o.restore(); }
    }, world.globals);
  }
});


// ------------------------------------------------ final-review fixes ---

test('pure: the server ending an idle chat (4002) hangs up without a retry (FR-hardening L3)', () => {
  assert.deepEqual(reconnectDecision(4002, 'quiet'), { retry: false, reason: 'quiet' });
});

test('pure: hints follow the device settings (FR-ux L2) and the pinned-without-voice notice (L3)', () => {
  assert.equal(hintKey('connecting', {}), 'drive.hint_wait_tone');
  assert.equal(hintKey('connecting', { sounds: false }), 'drive.hint_wait_listening');
  assert.equal(firstRunTipKey(0, 'en'), 'drive.first_run_hint');
  assert.equal(firstRunTipKey(1, 'en', { bargeIn: false }), 'drive.first_run_hint_tap');
  assert.equal(firstRunTipKey(0, 'de', { bargeIn: false }), 'drive.english_only');
  assert.equal(linkStateNoticeKey({ degraded: true, notice: 'text', pinned: true }), 'drive.link_no_phone_voice');
  assert.equal(linkStateNoticeKey({ degraded: true, notice: 'text', pinned: false }), 'drive.link_text');
  assert.equal(driveAllowed({ locked: false, voiceOff: true, thread: null, bot: null, secure: true }).whyKey,
    'drive.button_voice_off', 'voice switched off says so, not "unlock DisPatch" (V3 #6)');
});

test('overlay: named "Voice chat with <bot>"; Mute / Unmute with no pressed state (FR-ux L8, M5)', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    const o = await openOverlay(world);
    try {
      assert.equal(o.overlay.getAttribute('aria-label'), 'Voice chat with Nova');
      assert.equal(o.overlay.hasAttribute('aria-labelledby'), false);
      const btn = o.overlay.querySelector('.drive-pause');
      assert.match(btn.textContent, new RegExp(EN.drive.pause));
      assert.equal(EN.drive.pause, 'Mute');
      assert.equal(btn.hasAttribute('aria-pressed'), false);
      btn.click();
      assert.match(btn.textContent, new RegExp(EN.drive.resume));
      assert.equal(EN.drive.resume, 'Unmute');
      assert.equal(btn.hasAttribute('aria-pressed'), false, 'a swapped label plus aria-pressed read "Unmute, pressed"');
      assert.equal(o.word(), 'Muted');
    } finally { o.d.close(); o.restore(); }
  }, world.globals);
});

test('overlay: with Captions off Undo is still on screen, under the state word (FR-ux M3)', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    saveDriveSettings(globalThis.localStorage, { captions: false });
    const o = await openOverlay(world);
    try {
      o.ws.msg({ type: 'transcript', text: 'Remind me at five', message_id: 'u-1' });
      const undo = o.overlay.querySelector('.drive-undo');
      assert.equal(undo.hidden, false);
      assert.equal(undo.closest('[hidden]'), null, 'no hidden ancestor (it was inside the captions)');
      assert.ok(undo.closest('.drive-hero'));
      assert.equal(o.overlay.querySelector('.drive-talk').hidden, true, 'the captions themselves stay off');
      undo.click();
      assert.equal(o.ws.frames('undo').length, 1);
    } finally { o.d.close(); o.restore(); }
  }, world.globals);
});

for (const ending of ['busy', 'locked']) {
  test(`overlay: "Low signal" does not survive the end of the chat (${ending}) (1.0.1, audit M3)`, dom, async (t) => {
    const world = fakeAudioWorld();
    const synth = fakeSynth([{ voiceURI: 'v-en', name: 'English', lang: 'en-US', localService: true, default: true }]);
    await withDom(async () => {
      localStorage.setItem('dispatch-drive', JSON.stringify({ v: 3, firstRunOpens: 3 }));
      t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 5_000_000 });
      const o = await openOverlay(world);
      try {
        o.ws.msg({ type: 'ready', proto: 3, sid: 'aaaa', sample_rate_in: 16000, codec_in: 'pcm16', codec_out: 'pcm16' });
        o.ws.msg({ type: 'state', state: 'speaking' });
        o.ws.msg({ type: 'say', gen: 0, seq: 1, text: 'This sentence is late.', kind: 'reply', message_id: 'm1', t: 1 });
        advance(t, 6500, 250);
        const line = o.overlay.querySelector('.drive-link');
        assert.equal(line.hidden, false, 'the slow link handed the reply to the phone voice');
        assert.equal(line.textContent, EN.drive.link_phone);
        if (ending === 'busy') {
          o.ws.drop(1013, 'Voice is busy on this server (3 chats open)');
          advance(t, 300, 100);
          assert.equal(o.overlay.dataset.state, 'stopped');
          assert.equal(o.overlay.querySelector('.drive-notice:not(.drive-link)').textContent, EN.drive.err_busy);
        } else {
          o.ws.msg({ type: 'locked' });
          advance(t, 300, 100);
          assert.equal(o.overlay.dataset.state, 'locked');
        }
        assert.equal(line.hidden, true, 'the stopped screen says one thing, not two');
        assert.equal(line.textContent, '');
      } finally { t.mock.timers.reset(); o.d.close({ quiet: true }); o.restore(); }
    }, { ...world.globals, speechSynthesis: synth, SpeechSynthesisUtterance: FakeUtterance, performance: mockPerf() });
  });
}

test('overlay: Mute and Unmute are announced on the tap, once, without waiting for the server (1.0.1, audit L10)', dom, async (t) => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    localStorage.setItem('dispatch-drive', JSON.stringify({ v: 3, firstRunOpens: 3 }));
    t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 5_000_000 });
    const o = await openOverlay(world);
    try {
      o.ws.msg({ type: 'ready', proto: 3, sid: 'aaaa', sample_rate_in: 16000, codec_in: 'pcm16', codec_out: 'pcm16' });
      o.ws.msg({ type: 'state', state: 'listening' });
      advance(t, 100, 50);
      const status = o.overlay.querySelector('.sr-only[role=status]');
      const said = [];
      const seen = () => { const x = status.textContent; if (x && said.at(-1) !== x) said.push(x); };
      const mo = new MutationObserver(seen);
      mo.observe(status, { childList: true, characterData: true, subtree: true });
      const pause = o.overlay.querySelector('.drive-pause');
      pause.click();                                     // Mute
      advance(t, 100, 50); await settle(); seen();
      assert.deepEqual(said, [EN.drive.state_paused], 'Muted is said on the tap, before any echo');
      status.textContent = '';
      o.ws.msg({ type: 'state', state: 'paused' });       // the server's echo
      advance(t, 100, 50); await settle(); seen();
      assert.equal(status.textContent, '', 'the echo does not say it again');
      pause.click();                                     // Unmute
      advance(t, 100, 50); await settle(); seen();
      assert.equal(said.at(-1), EN.drive.state_listening);
      const n = said.length;
      o.ws.msg({ type: 'state', state: 'listening' });
      advance(t, 100, 50); await settle(); seen();
      assert.equal(said.length, n, 'one announcement per tap');
      mo.disconnect();
    } finally { t.mock.timers.reset(); o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: replies shown as text appear even with Captions off; no "Low signal" for a pinned phone voice (FR-ux M2, L3)', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    // "Always use the phone's voice" on a device that has none: every reply is text.
    saveDriveSettings(globalThis.localStorage, { captions: false, slowLink: 'always_phone' });
    const o = await openOverlay(world);
    try {
      o.ws.msg({ type: 'ready', proto: 3, sid: 'aaaa', sample_rate_in: 16000 });
      await settle();
      o.ws.msg({ type: 'transcript', text: 'What is on today?', message_id: 'u-1' });
      o.ws.msg({ type: 'say', gen: 0, seq: 1, text: 'You have the dentist at three.', kind: 'reply', role: 'character', message_id: 'm-1', t: 1 });
      await settle();
      const talk = o.overlay.querySelector('.drive-talk');
      assert.equal(talk.hidden, false, 'the text IS the reply here');
      assert.match(o.overlay.querySelector('.drive-them').textContent, /dentist at three/);
      assert.ok(o.overlay.querySelector('.drive-sentence.drive-text-path.now'));
      const link = o.overlay.querySelector('.drive-link');
      assert.equal(link.textContent, EN.drive.link_no_phone_voice);
    } finally { o.d.close(); o.restore(); }
  }, world.globals);
});

test('overlay: a voice chat is activity for DisPatch\'s idle lock, plumbing is not (FR-works 1)', dom, async (t) => {
  const world = fakeAudioWorld();
  t.mock.timers.enable({ apis: ['setInterval'] });
  await withDom(async () => {
    const o = await openOverlay(world);
    let n = 0;
    bindShell({ ...o.fs.shell, activity: () => { n += 1; } });
    try {
      o.ws.msg({ type: 'state', state: 'hearing' });
      assert.equal(n, 1, 'a conversation frame is activity');
      o.ws.msg({ type: 'metrics', eot_to_transcript_ms: 300 });
      assert.equal(n, 1, 'metrics are not');
      t.mock.timers.tick(ACTIVITY_EVERY_MS + 1);
      assert.ok(n >= 2, 'an open, listening chat keeps the lock away while nobody speaks');
      o.overlay.querySelector('.drive-pause').click();           // muted: no more ticks
      const muted = n;
      t.mock.timers.tick(ACTIVITY_EVERY_MS * 2 + 1);
      assert.equal(n, muted);
    } finally { t.mock.timers.reset(); o.d.close(); o.restore(); }
  }, world.globals);
});

test('overlay: the server ending a quiet chat (4002) hangs up with "Voice chat ended" (FR-hardening L3)', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    const toast = [];
    const o = await openOverlay(world, { toast });
    try {
      const sockets = world.sockets.length;
      o.ws.drop(4002, 'quiet');
      await settle();
      assert.equal(document.querySelector('.drive-overlay'), null);
      assert.deepEqual(toast, [EN.drive.ended]);
      assert.equal(world.sockets.length, sockets, 'no reconnect');
    } finally { o.restore(); }
  }, world.globals);
});

test('overlay: the captions follow the sentence being spoken and pause after a manual scroll (FR-ux H1)', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    const proto = window.HTMLElement.prototype;
    const saved = { rect: proto.getBoundingClientRect, ch: Object.getOwnPropertyDescriptor(proto, 'clientHeight') };
    // A 100 px captions area; every sentence lies below it (as on a phone after 6 sentences).
    proto.getBoundingClientRect = function rect() {
      if (this.classList.contains('drive-talk')) return { top: 0, bottom: 100, height: 100, left: 0, right: 300 };
      if (this.classList.contains('drive-sentence')) return { top: 160, bottom: 180, height: 20, left: 0, right: 300 };
      return { top: 0, bottom: 0, height: 0, left: 0, right: 0 };
    };
    Object.defineProperty(proto, 'clientHeight', { configurable: true, get() { return this.classList.contains('drive-talk') ? 100 : 0; } });
    const o = await openOverlay(world);
    try {
      const talk = o.overlay.querySelector('.drive-talk');
      const tops = [];
      talk.scrollTo = ({ top }) => { tops.push(top); talk.scrollTop = top; };
      o.ws.msg({ type: 'ready', proto: 3, sid: 'aaaa', sample_rate_in: 16000 });
      await settle();
      o.ws.msg({ type: 'transcript', text: 'Tell me a story', message_id: 'u-1' });
      sayWithAudio(o.ws, { seq: 1, text: 'Once upon a time.', ms: 400 });
      world.render(200);
      await settle();
      assert.ok(tops.length >= 1, 'the highlighted sentence was scrolled into view');
      assert.ok(Math.abs(tops[0] - (160 - 100 / 3)) < 1, `scrolled to put it a third down, got ${tops[0]}`);
      // The listener scrolls by hand: no following for FOLLOW_PAUSE_MS.
      talk.dispatchEvent(new window.Event('wheel'));
      const before = tops.length;
      sayWithAudio(o.ws, { seq: 2, text: 'There was a dragon.', ms: 400 });
      world.render(600);
      await settle();
      assert.equal(tops.length, before, 'a hand scroll pauses the follow');
      assert.ok(FOLLOW_PAUSE_MS >= 3000);
    } finally {
      proto.getBoundingClientRect = saved.rect;
      if (saved.ch) Object.defineProperty(proto, 'clientHeight', saved.ch); else delete proto.clientHeight;
      o.d.close(); o.restore();
    }
  }, world.globals);
});

// ------------------------------------------------ the Type button (1.2.0) ---

test('overlay: Type mutes the microphone, shows the box; Enter sends `typed`; the transcript shows it; Esc closes only the box', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    const o = await openOverlay(world);
    try {
      const typeBtn = o.overlay.querySelector('.drive-type');
      const compose = o.overlay.querySelector('.drive-compose');
      assert.ok(typeBtn && compose.hidden, 'the box is hidden until asked for');
      assert.equal(o.overlay.querySelector('.drive-end').textContent, EN.drive.end);
      assert.equal(typeBtn.getAttribute('aria-pressed'), 'false');
      typeBtn.click();
      assert.equal(compose.hidden, false);
      assert.equal(o.d.active.composing, true);
      assert.equal(o.ws.sent.at(-1).type, 'pause', 'the microphone is muted first');
      assert.equal(o.overlay.dataset.state, 'paused');
      assert.equal(o.overlay.querySelector('.drive-hint').textContent, EN.drive.hint_type);
      assert.equal(typeBtn.getAttribute('aria-pressed'), 'true');
      assert.equal(o.overlay.querySelector('.drive-pause').dataset.muted, '1');
      const input = o.overlay.querySelector('.drive-compose-input');
      assert.equal(document.activeElement, input, 'the box takes the focus');
      input.value = '  what time is it?  ';
      // Shift+Enter is a new line, an IME Enter commits text: neither sends.
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true, cancelable: true }));
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 229, bubbles: true, cancelable: true }));
      assert.equal(o.ws.frames('typed').length, 0);
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      assert.deepEqual(o.ws.frames('typed'), [{ type: 'typed', text: 'what time is it?' }]);
      assert.equal(input.value, '', 'the box is cleared for the next message');
      assert.equal(document.activeElement, input, 'and keeps the focus (a headset: keep typing)');
      // An empty box sends nothing.
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      assert.equal(o.ws.frames('typed').length, 1);
      // The server echoes the typed text as a transcript: the caption shows it, Undo opens.
      o.ws.msg({ type: 'transcript', text: 'what time is it?', typed: true, message_id: 'u-1', merged: false });
      o.ws.msg({ type: 'state', state: 'thinking' });
      assert.match(o.overlay.querySelector('.drive-you').textContent, /what time is it\?/);
      assert.equal(o.overlay.querySelector('.drive-undo').hidden, false);
      assert.equal(o.overlay.dataset.state, 'paused', 'the mic is still muted: every live state reads paused');
      // Esc in the box closes the box, not the chat.
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      assert.equal(compose.hidden, true);
      assert.ok(document.querySelector('.drive-overlay'), 'the chat is still open');
      assert.equal(document.activeElement, o.overlay.querySelector('.drive-ring'));
      // Unmute: the microphone is back, the box stays away.
      o.overlay.querySelector('.drive-pause').click();
      assert.equal(o.ws.sent.at(-1).type, 'start');
      assert.equal(compose.hidden, true);
      // Type again while listening: muted + box; Unmute then closes the box it opened.
      typeBtn.click();
      assert.equal(compose.hidden, false);
      o.overlay.querySelector('.drive-pause').click();
      assert.equal(compose.hidden, true);
    } finally { o.d.close(); o.restore(); }
  }, world.globals);
});

test('overlay: "Type instead of talking" opens the chat muted with the box out; Unmute keeps the box; the sheet switch works mid-chat', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    saveDriveSettings(globalThis.localStorage, { typedInput: true, firstRunOpens: 3 });
    const o = await openOverlay(world);
    try {
      const compose = o.overlay.querySelector('.drive-compose');
      assert.equal(compose.hidden, false);
      assert.equal(o.overlay.dataset.state, 'paused');
      assert.deepEqual(o.ws.sent.filter((f) => f.type === 'start' || f.type === 'pause').map((f) => f.type), ['start', 'pause']);
      assert.equal(document.activeElement, o.overlay.querySelector('.drive-ring'), 'no keyboard pops up on open');
      assert.equal(world.mic.port.posted.some((m) => m && m.enabled === false), true, 'the mic worklet is told it is off');
      o.overlay.querySelector('.drive-pause').click();          // Unmute
      assert.equal(o.overlay.dataset.state, 'listening');
      assert.equal(compose.hidden, false, 'both ways of asking stay available');
      // Esc in the box only drops the focus here.
      const input = o.overlay.querySelector('.drive-compose-input');
      input.focus();
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      assert.equal(compose.hidden, false);
      assert.ok(document.querySelector('.drive-overlay'));
      assert.equal(document.activeElement, o.overlay.querySelector('.drive-ring'), 'the focus stays inside the overlay (Esc and Tab keep working)');
      // The switch off (from the sheet, say): the box goes away; on again: muted + box.
      saveDriveSettings(globalThis.localStorage, { typedInput: false });
      assert.equal(compose.hidden, true);
      saveDriveSettings(globalThis.localStorage, { typedInput: true });
      assert.equal(compose.hidden, false);
      assert.equal(o.overlay.dataset.state, 'paused');
    } finally { o.d.close(); o.restore(); saveDriveSettings(globalThis.localStorage, { typedInput: false }); }
  }, world.globals);
});

test('overlay: a stopped chat shows Try again / Back to chat and no Type button; a typed message before `ready` is kept with a notice', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    const o = await openOverlay(world);
    try {
      o.overlay.querySelector('.drive-type').click();
      o.ws.drop(1013, 'busy');
      assert.equal(o.overlay.dataset.state, 'stopped');
      assert.equal(o.overlay.querySelector('.drive-type').hidden, true);
      assert.equal(o.overlay.querySelector('.drive-pause').textContent, EN.drive.try_again);
      assert.equal(o.overlay.querySelector('.drive-end').textContent, EN.drive.back_to_chat);
      const input = o.overlay.querySelector('.drive-compose-input');
      input.value = 'hello';
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      assert.equal(input.value, 'hello', 'not sent, not lost');
      assert.equal(o.overlay.querySelector('.drive-notice').textContent, EN.drive.compose_offline);
    } finally { o.d.close(); o.restore(); }
  }, world.globals);
});

test('overlay: a typed message over TYPED_MAX_CHARS is not sent and not lost — a notice says why (the server would answer bad_frame)', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    const o = await openOverlay(world);
    try {
      o.overlay.querySelector('.drive-type').click();
      const input = o.overlay.querySelector('.drive-compose-input');
      input.value = 'x'.repeat(TYPED_MAX_CHARS + 1);
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      assert.equal(o.ws.frames('typed').length, 0);
      assert.equal(input.value.length, TYPED_MAX_CHARS + 1, 'kept for trimming');
      assert.equal(o.overlay.querySelector('.drive-notice').textContent, EN.drive.compose_too_long.replace('{n}', String(TYPED_MAX_CHARS)));
      // Exactly the limit goes through.
      input.value = 'y'.repeat(TYPED_MAX_CHARS);
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      assert.equal(o.ws.frames('typed').length, 1);
      assert.equal(input.value, '');
    } finally { o.d.close(); o.restore(); }
  }, world.globals);
});

// ------------------------------------------------ the Output button (1.3.0) ---

test('outputRoute / outputMenuModel: labels become routes; the saved sink is current, a gone one falls back to the first', () => {
  assert.equal(outputRoute('Headphones (Bluetooth)'), 'bluetooth');
  assert.equal(outputRoute('AirPods Pro'), 'bluetooth');
  assert.equal(outputRoute('USB Headset'), 'headset');
  assert.equal(outputRoute('Speakers (Realtek)'), 'speaker');
  const opts = [{ value: '', label: 'System default' }, { value: 'bt1', label: 'Buds' }, { value: 'sp', label: 'Speakers' }];
  const rows = outputMenuModel(opts, 'bt1');
  assert.deepEqual(rows.map((r) => [r.route, r.current]), [['default', false], ['bluetooth', true], ['speaker', false]]);
  assert.equal(outputMenuModel(opts, 'gone')[0].current, true);
});

test('overlay: the Speaker button is shown where AudioContext has no setSinkId too (a phone: the OS routes audio)', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    const o = await openOverlay(world);
    try {
      assert.equal(o.overlay.querySelector('.drive-output').hidden, false);
    } finally { o.d.close(); o.restore(); }
  }, world.globals);
});

test('overlay: a remembered output is named on the button from the start, not only after a tap', dom, async () => {
  const world = fakeAudioWorld();
  world.globals.AudioContext.prototype.setSinkId = async () => {};
  await withDom(async () => {
    saveDriveSettings(globalThis.localStorage, { sinkId: 'bt1' });
    const o = await openOverlay(world, { devices: [
      { kind: 'audiooutput', deviceId: 'default', label: 'Default' },
      { kind: 'audiooutput', deviceId: 'bt1', label: 'Headphones (Bluetooth)' },
    ] });
    try {
      await settle();
      const btn = o.overlay.querySelector('.drive-output');
      assert.equal(btn.hidden, false);
      assert.equal(btn.textContent, EN.drive.output_bluetooth);
      assert.equal(btn.getAttribute('aria-label'), `${EN.drive.speaker_on_aria} ${EN.drive.output_aria_now.replace('{name}', 'Headphones (Bluetooth)')}`, 'the label names the current output');
    } finally { o.d.close(); o.restore(); saveDriveSettings(globalThis.localStorage, { sinkId: '' }); }
  }, world.globals);
});

test('overlay: with setSinkId the Output button lists the outputs; picking one saves sinkId, applies it and relabels the button', dom, async () => {
  const world = fakeAudioWorld();
  const sinks = [];
  world.globals.AudioContext.prototype.setSinkId = async function (id) { sinks.push(id); };
  await withDom(async () => {
    const o = await openOverlay(world);
    // openOverlay installs its own mediaDevices; the menu enumerates on the tap.
    navigator.mediaDevices.enumerateDevices = async () => [
      { kind: 'audiooutput', deviceId: 'default', label: 'Default' },
      { kind: 'audiooutput', deviceId: 'bt1', label: 'Headphones (Bluetooth)' },
      { kind: 'audiooutput', deviceId: 'sp1', label: 'Speakers (Realtek)' },
      { kind: 'audioinput', deviceId: 'm1', label: 'Mic' },
    ];
    try {
      const btn = o.overlay.querySelector('.drive-output');
      assert.equal(btn.hidden, false);
      assert.equal(btn.textContent, EN.drive.output, 'the system default: the plain word');
      openMenu(btn);
      await settle();
      const items = [...o.overlay.querySelectorAll('[role="menuitemradio"]')];
      assert.deepEqual(items.map((b) => b.textContent.replace('✓', '').trim()), [EN.drive.device_default, 'Headphones (Bluetooth)', 'Speakers (Realtek)']);
      assert.equal(items[0].getAttribute('aria-checked'), 'true');
      items[1].click();
      await settle();
      assert.equal(JSON.parse(globalThis.localStorage.getItem('dispatch-drive')).sinkId, 'bt1');
      assert.deepEqual(sinks, ['bt1'], 'applied to the AudioContext through the settings listener');
      assert.equal(o.overlay.querySelector('.drive-output-menu'), null, 'the menu closed');
      assert.equal(btn.textContent, EN.drive.output_bluetooth);
      // Esc closes an open menu without hanging up.
      openMenu(btn); await settle();
      o.overlay.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      assert.equal(o.overlay.querySelector('.drive-output-menu'), null);
      assert.ok(document.querySelector('.drive-overlay'));
    } finally { o.d.close(); o.restore(); saveDriveSettings(globalThis.localStorage, { sinkId: '' }); }
  }, world.globals);
});

// ---- the Speaker button: a device-side mute, and its options menu --------------
// Reply audio -> duck gain -> master gain -> out; tones plug into the master gain too.
/** What the screen-reader line says once the announcement has landed (it is set after 30 ms). */
const said = async (o) => { await new Promise((r) => setTimeout(r, 60)); return o.overlay.querySelector('.sr-only[role="status"]').textContent; };
const masterOf = (world) => world.gains[1];                    // the duck gain is made first, the master second
const down = (btn, extra = {}) => { const e = new Event('pointerdown', { bubbles: true, cancelable: true }); Object.assign(e, { button: 0, clientX: 5, clientY: 5, ...extra }); btn.dispatchEvent(e); };
const ptr = (btn, type, extra = {}) => { const e = new Event(type, { bubbles: true, cancelable: true }); Object.assign(e, { clientX: 5, clientY: 5, ...extra }); btn.dispatchEvent(e); };

test('overlay: a click on Speaker mutes only the device: master gain 0, lit, the word, one announcement, nothing sent, the player and `played` untouched; a second click unmutes', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    const o = await openOverlay(world);                         // no setSinkId: the button is there anyway
    try {
      const btn = o.overlay.querySelector('.drive-output');
      assert.equal(btn.hidden, false);
      assert.equal(masterOf(world).gain.value, 1);
      assert.equal(btn.dataset.muted, '0');
      o.ws.msg({ type: 'ready', proto: 3, sid: 'aaaa', sample_rate_in: 16000 });
      o.ws.msg({ type: 'state', state: 'speaking' });
      sayWithAudio(o.ws, { seq: 1, text: 'A long answer that keeps going.', ms: 600 });
      world.render(200);
      const player = world.players[0];
      const sent = o.ws.sent.length;
      const posted = player.port.posted.length;
      btn.click();
      assert.equal(masterOf(world).gain.value, 0, 'silent');
      assert.equal(btn.dataset.muted, '1');
      assert.equal(btn.textContent, EN.drive.speaker_off);
      assert.equal(btn.getAttribute('aria-label'), EN.drive.speaker_off_aria);
      assert.equal(btn.hasAttribute('aria-pressed'), false);
      assert.match(btn.dataset.tip, /\(S\).*O/);
      assert.equal(await said(o), EN.drive.speaker_off_announce);
      assert.equal(o.ws.sent.length, sent, 'nothing is sent to the server');
      assert.deepEqual(player.port.posted.slice(posted), [], 'the player is not touched');
      assert.equal(player.core.paused, false);
      assert.equal(o.word(), EN.drive.state_speaking, 'the state word is as it was');
      assert.notEqual(o.overlay.querySelector('.drive-hint').textContent, EN.drive.speaker_off, 'the hint line is not replaced');
      assert.equal(btn.hasAttribute('aria-haspopup'), false);
      assert.equal(btn.hasAttribute('aria-expanded'), false);
      // The reply plays on, silently, and is reported as played.
      o.ws.msg({ type: 'audio_end', gen: 0, seq: 1, kind: 'reply' });
      o.ws.msg({ type: 'say_end', gen: 0, message_id: 'm-1', last_seq: 1 });
      world.render(1500);
      await settle();
      assert.ok(o.ws.frames('playback_done').length >= 1, 'playback_done still goes up');
      assert.deepEqual([...document.querySelectorAll('.drive-sentence')].map((n) => n.textContent.trim()), ['A long answer that keeps going.'], 'captions keep appearing');
      btn.click();
      assert.equal(masterOf(world).gain.value, 1);
      assert.equal(btn.dataset.muted, '0');
      assert.equal(btn.textContent, EN.drive.output);
      assert.equal(await said(o), EN.drive.speaker_on_announce);
    } finally { o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: the mute announcement claims captions only when they are on', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    saveDriveSettings(globalThis.localStorage, { captions: false });
    const o = await openOverlay(world);
    try {
      o.overlay.querySelector('.drive-output').click();
      assert.equal(await said(o), EN.drive.speaker_off);
      o.overlay.querySelector('.drive-output').click();
      assert.equal(await said(o), EN.drive.speaker_on_announce);
    } finally { o.d.close({ quiet: true }); o.restore(); saveDriveSettings(globalThis.localStorage, { captions: true }); }
  }, world.globals);
});

test('overlay: a tone played while the speaker is muted goes through the muted master gain', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    const o = await openOverlay(world);
    try {
      const tones = () => world.gains.slice(2);
      o.ws.msg({ type: 'ack' });
      assert.ok(tones().length >= 1);
      assert.ok(tones().every((g) => g.to === masterOf(world)), 'a tone plugs into the master gain, not the output');
      o.overlay.querySelector('.drive-output').click();
      const n = tones().length;
      o.ws.msg({ type: 'ack' });
      assert.ok(tones().length > n, 'the tone is still made');
      assert.ok(tones().slice(n).every((g) => g.to === masterOf(world)));
      assert.equal(masterOf(world).gain.value, 0);
    } finally { o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: muting the speaker restarts the phone-voice sentence in progress silent and unmuting restarts it audible; the sentence is reported once', dom, async (t) => {
  const world = fakeAudioWorld();
  const synth = fakeSynth([{ voiceURI: 'v-en', name: 'English', lang: 'en-US', localService: true, default: true }]);
  await withDom(async () => {
    localStorage.setItem('dispatch-drive', JSON.stringify({ v: 3, firstRunOpens: 3 }));
    t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 5_000_000 });
    const o = await openOverlay(world);
    try {
      o.ws.msg({ type: 'ready', proto: 3, sid: 'aaaa', sample_rate_in: 16000, codec_in: 'pcm16', codec_out: 'pcm16' });
      o.ws.msg({ type: 'state', state: 'speaking' });
      o.ws.msg({ type: 'say', gen: 0, seq: 1, text: 'This sentence is late.', kind: 'reply', message_id: 'm1', t: 1 });
      advance(t, 6500, 250);
      assert.equal(synth.spoken.length, 1);
      assert.equal(synth.spoken[0].volume, 1, 'unmuted: full volume');
      synth.start();
      advance(t, 300, 250);
      // Muted mid-sentence: the sentence restarts silent (same path as resume {rewind}).
      const cancels = synth.cancels;
      const btn = o.overlay.querySelector('.drive-output');
      btn.click();
      advance(t, 300, 100);
      assert.equal(synth.cancels, cancels + 1, 'the sentence in progress is restarted');
      assert.equal(synth.spoken.length, 2);
      assert.equal(synth.spoken[1].text, 'This sentence is late.');
      assert.equal(synth.spoken[1].volume, 0, 'silent from the restart');
      synth.start();
      advance(t, 300, 100);
      // Unmuted mid-sentence: restarts audible.
      btn.click();
      advance(t, 300, 100);
      assert.equal(synth.spoken.length, 3);
      assert.equal(synth.spoken[2].volume, 1, 'audible from the restart');
      synth.start();
      advance(t, 300, 100);
      // The sentence's accounting is reported once, however many restarts it had.
      o.ws.msg({ type: 'say_end', gen: 0, message_id: 'm1', last_seq: 1 });
      synth.end();
      advance(t, 1000, 100);
      assert.equal(o.ws.frames('playback_done').length, 1, 'playback_done once');
      const heardMs = o.ws.frames('heard').filter((f) => f.seq === 1).map((f) => f.played_ms);
      assert.deepEqual(heardMs, [...heardMs].sort((x, y) => x - y), 'the periodic `heard` reports never go backwards');
      // A muted next sentence is silent from its start.
      btn.click();
      o.ws.msg({ type: 'say', gen: 0, seq: 2, text: 'And a second one.', kind: 'reply', message_id: 'm1', t: 2 });
      advance(t, 600, 100);
      assert.equal(synth.spoken.at(-1).text, 'And a second one.');
      assert.equal(synth.spoken.at(-1).volume, 0);
    } finally { t.mock.timers.reset(); o.d.close({ quiet: true }); o.restore(); }
  }, { ...world.globals, speechSynthesis: synth, SpeechSynthesisUtterance: FakeUtterance, performance: mockPerf() });
});

test('overlay: a long press opens the options menu and does not toggle; a short press toggles and does not open it; moving or a cancel ends the press', dom, async (t) => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    const o = await openOverlay(world);
    t.mock.timers.enable({ apis: ['setTimeout'] });
    try {
      const btn = o.overlay.querySelector('.drive-output');
      const q = (s) => o.overlay.querySelector(s);
      // Short press: a tap.
      down(btn); t.mock.timers.tick(200); ptr(btn, 'pointerup'); btn.click();
      t.mock.timers.tick(1000);
      assert.equal(masterOf(world).gain.value, 0, 'a short press toggles');
      assert.equal(q('.drive-output-menu'), null, 'and opens no menu');
      // Long press: the menu; the release's click is not a tap.
      down(btn); t.mock.timers.tick(499);
      assert.equal(q('.drive-output-menu'), null, 'not yet');
      t.mock.timers.tick(2);
      await settle();
      assert.ok(q('.drive-output-menu'), 'the menu opens at 500 ms');
      ptr(btn, 'pointerup'); ptrClick(btn);
      assert.equal(masterOf(world).gain.value, 0, 'the release did not toggle');
      q('.drive-output-mute').click();                        // close it again (unmutes)
      assert.equal(masterOf(world).gain.value, 1);
      // Moving away or a cancel: no menu.
      down(btn); ptr(btn, 'pointermove', { clientX: 60 }); t.mock.timers.tick(800);
      down(btn); ptr(btn, 'pointercancel'); t.mock.timers.tick(800);
      down(btn, { button: 2 }); t.mock.timers.tick(800);
      await settle();
      assert.equal(q('.drive-output-menu'), null);
      // A press that never got its click (the finger left) does not eat the next tap.
      down(btn); t.mock.timers.tick(600); await settle(); q('.drive-output-mute').click();
      assert.equal(masterOf(world).gain.value, 0);
      down(btn); ptr(btn, 'pointerup'); btn.click();
      assert.equal(masterOf(world).gain.value, 1, 'the next tap toggles');
      // Android: a long press ends in contextmenu + pointercancel and no click; a keyboard click (detail 0) still toggles.
      down(btn); t.mock.timers.tick(600); await settle(); ptr(btn, 'pointercancel');
      q('.drive-output-mute').click();                        // close the menu (unmutes)
      const g0 = masterOf(world).gain.value;
      btn.dispatchEvent(Object.assign(new Event('click', { bubbles: true, cancelable: true }), { detail: 0 }));
      assert.equal(masterOf(world).gain.value, g0 === 1 ? 0 : 1, 'a keyboard activation after the cancelled long press toggles');
    } finally { t.mock.timers.reset(); o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: right click opens the menu (and the browser menu is held back); O opens it, S toggles; the first item toggles, closes it and announces; a phone gets a plain line', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    const o = await openOverlay(world);
    try {
      const q = (s) => o.overlay.querySelector(s);
      const btn = q('.drive-output');
      const cm = new Event('contextmenu', { bubbles: true, cancelable: true });
      btn.dispatchEvent(cm);
      await settle();
      assert.equal(cm.defaultPrevented, true);
      assert.ok(q('.drive-output-menu'), 'right click opens the menu');
      const items = [...q('.drive-output-menu').querySelectorAll('[role^="menuitem"]')];
      assert.deepEqual(items.map((b) => b.textContent), [EN.drive.speaker_mute], 'a phone: the one item');
      assert.equal(q('.drive-output-note').textContent, EN.drive.output_phone_note);
      assert.equal(masterOf(world).gain.value, 1, 'opening it does not toggle');
      items[0].click();
      assert.equal(q('.drive-output-menu'), null, 'closed');
      assert.equal(masterOf(world).gain.value, 0);
      assert.equal(await said(o), EN.drive.speaker_off_announce);
      // O opens it; the item now offers Unmute.
      const ok = key('keydown', 'o'); q('.drive-ring').dispatchEvent(ok);
      await settle();
      assert.equal(ok.defaultPrevented, true);
      assert.equal(q('.drive-output-mute').textContent, EN.drive.speaker_unmute);
      q('.drive-output-mute').click();
      assert.equal(masterOf(world).gain.value, 1);
      // S toggles from anywhere; not with a modifier, not in the text box.
      const sk = key('keydown', 's'); q('.drive-ring').dispatchEvent(sk);
      assert.equal(sk.defaultPrevented, true);
      assert.equal(masterOf(world).gain.value, 0);
      for (const extra of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }, { isComposing: true }]) q('.drive-ring').dispatchEvent(key('keydown', 'S', extra));
      assert.equal(masterOf(world).gain.value, 0, 'modifiers do nothing');
      q('.drive-type').click();
      const inbox = q('.drive-compose-input');
      const typed = key('keydown', 's'); inbox.dispatchEvent(typed);
      assert.equal(typed.defaultPrevented, false, 's is a letter in the box');
      assert.equal(masterOf(world).gain.value, 0);
      assert.equal(o.ws.frames('stop_playback').length, 0);
    } finally { o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: with an output choice the menu lists Mute speaker first, then the devices; a new voice chat starts unmuted', dom, async () => {
  const world = fakeAudioWorld();
  world.globals.AudioContext.prototype.setSinkId = async () => {};
  await withDom(async () => {
    const o = await openOverlay(world, { devices: [{ kind: 'audiooutput', deviceId: 'default', label: 'Default' }, { kind: 'audiooutput', deviceId: 'sp1', label: 'Speakers (Realtek)' }] });
    try {
      const btn = o.overlay.querySelector('.drive-output');
      openMenu(btn); await settle();
      const items = [...o.overlay.querySelectorAll('[role^="menuitem"]')];
      assert.equal(items[0].textContent, EN.drive.speaker_mute);
      assert.equal(items.length, 3);
      assert.equal(o.overlay.querySelector('.drive-output-note'), null, 'no phone line where the browser can pick');
      items[0].click();
      assert.equal(masterOf(world).gain.value, 0);
    } finally { o.d.close({ quiet: true }); o.restore(); }
    // The mute does not persist: the next voice chat is on.
    const base = world.gains.length;
    const o2 = await openOverlay(world);
    try {
      assert.equal(world.gains[base + 1].gain.value, 1, 'its own master gain is open');
      const btn2 = o2.overlay.querySelector('.drive-output');
      assert.equal(btn2.dataset.muted, '0');
      assert.equal(btn2.textContent, EN.drive.output);
    } finally { o2.d.close({ quiet: true }); o2.restore(); }
  }, world.globals);
});

// ------------------------- the call screen: shortcuts, tooltips, Mute = mic only ---

/** Right click on the Speaker button: its options menu. */
/** A click from a pointer (detail 1), as opposed to a key's activation (detail 0). */
const ptrClick = (btn) => btn.dispatchEvent(Object.assign(new Event('click', { bubbles: true, cancelable: true }), { detail: 1 }));
const openMenu = (btn) => btn.dispatchEvent(new Event('contextmenu', { bubbles: true, cancelable: true }));
const key = (type, k, extra = {}) => new KeyboardEvent(type, { key: k, code: k === ' ' ? 'Space' : `Key${String(k).toUpperCase()}`, bubbles: true, cancelable: true, ...extra });
/** Press and release `k` on `target`: the two events, so a test can read both default actions. */
function press(target, k, extra = {}) {
  const down = key('keydown', k, extra);
  target.dispatchEvent(down);
  const up = key('keyup', k, extra);
  target.dispatchEvent(up);
  return { down, up };
}
/** The last enabled/disabled the overlay told the mic worklet. */
const micEnabled = (world) => world.mic.port.posted.filter((m) => m && 'enabled' in m).at(-1).enabled;
const FRAME_TYPES = (frames) => frames.map((f) => f.type).filter((x) => x !== 'heard' && x !== 'ping');

test('overlay: Space mutes from any round button, Undo and the gear — and neither the keydown nor the keyup activates the focused button', dom, async () => {
  const world = fakeAudioWorld();
  world.globals.AudioContext.prototype.setSinkId = async () => {};
  await withDom(async () => {
    const o = await openOverlay(world, { devices: [{ kind: 'audiooutput', deviceId: 'default', label: 'Default' }] });
    try {
      o.ws.msg({ type: 'transcript', text: 'Never mind that.', merged: false, message_id: 'u-9' });
      const q = (s) => o.overlay.querySelector(s);
      const targets = ['.drive-pause', '.drive-type', '.drive-output', '.drive-end', '.drive-undo', '.drive-gear', '.drive-ring'];
      for (const sel of targets) {
        const btn = q(sel);
        assert.equal(btn.hidden, false, `${sel} is on screen`);
        const before = o.ws.sent.length;
        const wasMuted = q('.drive-pause').dataset.muted === '1';
        const { down, up } = press(btn, ' ');
        assert.equal(down.defaultPrevented, true, `${sel}: keydown held back`);
        assert.equal(up.defaultPrevented, true, `${sel}: keyup held back (a button clicks on Space's keyup)`);
        assert.deepEqual(FRAME_TYPES(o.ws.sent.slice(before)), [wasMuted ? 'start' : 'pause'], sel);
        assert.equal(q('.drive-pause').dataset.muted, wasMuted ? '0' : '1', `${sel}: Space flipped the microphone`);
        assert.equal(q('.drive-compose').hidden, true, `${sel}: the Type button did not run`);
        assert.equal(q('.drive-sheet'), null, `${sel}: the gear did not open the sheet`);
        assert.equal(q('.drive-output-menu'), null, `${sel}: the Output menu did not open`);
        assert.equal(q('.drive-undo').hidden, false, `${sel}: Undo did not run`);
        assert.equal(o.ws.frames('undo').length, 0);
        assert.ok(document.querySelector('.drive-overlay'), `${sel}: still on the call`);
      }
      // Enter still presses the button it is on.
      const enter = key('keydown', 'Enter');
      q('.drive-type').dispatchEvent(enter);
      assert.equal(enter.defaultPrevented, false);
    } finally { o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: Space is left alone in the text box, on its Send button, with a modifier, over the sheet or the Output menu and when stopped; a held key is one toggle', dom, async () => {
  const world = fakeAudioWorld();
  world.globals.AudioContext.prototype.setSinkId = async () => {};
  await withDom(async () => {
    const o = await openOverlay(world, { devices: [{ kind: 'audiooutput', deviceId: 'default', label: 'Default' }] });
    try {
      const q = (s) => o.overlay.querySelector(s);
      // The text box: Space is a space.
      q('.drive-type').click();
      assert.equal(o.ws.sent.at(-1).type, 'pause');
      const input = q('.drive-compose-input');
      const typedSpace = key('keydown', ' ');
      input.dispatchEvent(typedSpace);
      assert.equal(typedSpace.defaultPrevented, false);
      assert.equal(q('.drive-pause').dataset.muted, '1', 'still muted, not toggled');
      // The box's own Send keeps Space (it sends).
      const send = q('.drive-compose-send');
      const sp = press(send, ' ');
      assert.equal(sp.down.defaultPrevented, false);
      assert.equal(sp.up.defaultPrevented, false);
      // Modifiers (Ctrl+Space is the OS / IME), an IME in progress.
      const n1 = o.ws.sent.length;
      const ring = q('.drive-ring');
      assert.equal(press(ring, ' ', { ctrlKey: true }).down.defaultPrevented, false);
      assert.equal(press(ring, ' ', { altKey: true }).down.defaultPrevented, false);
      assert.equal(press(ring, ' ', { metaKey: true }).down.defaultPrevented, false);
      ring.dispatchEvent(key('keydown', ' ', { isComposing: true }));
      assert.equal(o.ws.sent.length, n1);
      // Unmute, then a held key: not activated, and one toggle only.
      ring.dispatchEvent(key('keydown', ' '));
      assert.equal(q('.drive-pause').dataset.muted, '0');
      const held = key('keydown', ' ', { repeat: true });
      ring.dispatchEvent(held);
      assert.equal(held.defaultPrevented, true, 'a repeat never activates the button either');
      assert.equal(q('.drive-pause').dataset.muted, '0', 'but it does not flutter the microphone');
      // The Output menu is open: Space picks the row it is on.
      openMenu(q('.drive-output'));
      await settle();
      const row = q('[role="menuitemradio"]');
      assert.ok(row, 'the menu is open');
      const n2 = o.ws.sent.length;
      assert.equal(press(row, ' ').down.defaultPrevented, false);
      assert.equal(press(q('.drive-output'), ' ').down.defaultPrevented, false, 'nor from the button under an open menu');
      assert.equal(o.ws.sent.length, n2);
      row.click();                                                   // picking a row closes the menu
      await settle();
      assert.equal(q('.drive-output-menu'), null);
      // The sheet is open: nothing here.
      q('.drive-gear').click();
      await settle();
      assert.ok(q('.drive-sheet'), 'the sheet is open');
      const n3 = o.ws.sent.length;
      assert.equal(press(q('.drive-sheet'), ' ').down.defaultPrevented, false);
      assert.equal(o.ws.sent.length, n3);
      o.overlay.dispatchEvent(key('keydown', 'Escape'));             // Esc closes the sheet only
      await settle();
      assert.equal(q('.drive-sheet'), null);
      // Stopped: Try again keeps the native Space.
      o.ws.drop(1013, 'busy');
      assert.equal(o.overlay.dataset.state, 'stopped');
      const n4 = o.ws.sent.length;
      assert.equal(press(q('.drive-pause'), ' ').down.defaultPrevented, false);
      assert.equal(press(ring, ' ').up.defaultPrevented, false);
      assert.equal(o.ws.sent.length, n4);
    } finally { o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: T opens and closes the text box (muting first), O the Output menu, U takes back the last words; never while typing, with a modifier or while composing', dom, async () => {
  const world = fakeAudioWorld();
  world.globals.AudioContext.prototype.setSinkId = async () => {};
  await withDom(async () => {
    const o = await openOverlay(world, { devices: [
      { kind: 'audiooutput', deviceId: 'default', label: 'Default' },
      { kind: 'audiooutput', deviceId: 'sp1', label: 'Speakers (Realtek)' },
    ] });
    try {
      const q = (s) => o.overlay.querySelector(s);
      const ring = q('.drive-ring');
      const compose = q('.drive-compose');
      // T: the Type button's job.
      const t1 = key('keydown', 't');
      ring.dispatchEvent(t1);
      assert.equal(t1.defaultPrevented, true, 'the letter does not land in the box it just opened');
      assert.equal(compose.hidden, false);
      assert.equal(o.ws.sent.at(-1).type, 'pause', 'muted first');
      assert.equal(document.activeElement, q('.drive-compose-input'));
      // A t, T, o, u or U typed in the box is a letter.
      const input = q('.drive-compose-input');
      const n = o.ws.sent.length;
      for (const k of ['t', 'T', 'o', 'u', 'U']) {
        const ev = key('keydown', k);
        input.dispatchEvent(ev);
        assert.equal(ev.defaultPrevented, false, `${k} is a letter in the box`);
      }
      assert.equal(compose.hidden, false);
      assert.equal(q('.drive-output-menu'), null);
      assert.equal(o.ws.sent.length, n);
      // Esc closes the box; T from the picture opens it again, T from another button closes it.
      input.dispatchEvent(key('keydown', 'Escape'));
      assert.equal(compose.hidden, true);
      ring.dispatchEvent(key('keydown', 'T'));
      assert.equal(compose.hidden, false);
      q('.drive-end').dispatchEvent(key('keydown', 't'));
      assert.equal(compose.hidden, true, 'T again, from another button: the box goes away');
      assert.equal(q('.drive-type').getAttribute('aria-pressed'), 'false');
      // Modifiers and composition: nothing.
      const before = o.ws.sent.length;
      for (const extra of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }, { isComposing: true }]) {
        for (const k of ['t', 'o', 'u']) {
          const ev = key('keydown', k, extra);
          ring.dispatchEvent(ev);
          assert.equal(ev.defaultPrevented, false, `${k} ${JSON.stringify(extra)}`);
        }
      }
      assert.equal(compose.hidden, true);
      assert.equal(q('.drive-output-menu'), null);
      assert.equal(o.ws.sent.length, before);
      // O: the Output menu (and the same key on the button closes it).
      const o1 = key('keydown', 'o');
      ring.dispatchEvent(o1);
      assert.equal(o1.defaultPrevented, true);
      await settle();
      assert.ok(q('.drive-output-menu'), 'O opens the menu');
      q('.drive-output').dispatchEvent(key('keydown', 'O'));
      assert.equal(q('.drive-output-menu'), null, 'O again closes it');
      // U: Undo, from a button too.
      o.ws.msg({ type: 'transcript', text: 'Never mind that.', merged: false, message_id: 'u-3' });
      q('.drive-gear').dispatchEvent(key('keydown', 'u'));
      assert.equal(o.ws.frames('undo').at(-1).message_id, 'u-3');
    } finally { o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: T, O and S do nothing when their buttons are not there (nothing when stopped)', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    const o = await openOverlay(world);
    try {
      const q = (s) => o.overlay.querySelector(s);
      assert.equal(q('.drive-output').hidden, false, 'the Speaker button is on a phone too');
      o.ws.drop(1013, 'busy');
      assert.equal(o.overlay.dataset.state, 'stopped');
      const tk = key('keydown', 't');
      q('.drive-ring').dispatchEvent(tk);
      assert.equal(tk.defaultPrevented, false);
      assert.equal(q('.drive-compose').hidden, true);
      assert.equal(q('.drive-output').hidden, true);
      for (const k of ['o', 's']) {
        const ev = key('keydown', k);
        q('.drive-ring').dispatchEvent(ev);
        assert.equal(ev.defaultPrevented, false, k);
      }
      assert.equal(q('.drive-output-menu'), null);
    } finally { o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: every round button and Undo carry a "<label> (<key>)" tooltip and aria-keyshortcuts, no native title; Try again / Back to chat have none', dom, async () => {
  const world = fakeAudioWorld();
  world.globals.AudioContext.prototype.setSinkId = async () => {};
  await withDom(async () => {
    const o = await openOverlay(world, { devices: [{ kind: 'audiooutput', deviceId: 'default', label: 'Default' }, { kind: 'audiooutput', deviceId: 'bt1', label: 'Headphones (Bluetooth)' }] });
    try {
      const q = (s) => o.overlay.querySelector(s);
      const tip = (sel) => q(sel).dataset.tip;
      const keys = (sel) => q(sel).getAttribute('aria-keyshortcuts');
      assert.equal(EN.drive.tip_shortcut, '{label} ({key})');
      assert.equal(EN.drive.key_space, 'Space');
      assert.equal(EN.drive.key_esc, 'Esc');
      assert.equal(tip('.drive-pause'), 'Mute (Space)');
      assert.equal(tip('.drive-type'), 'Type (T)');
      assert.equal(tip('.drive-output'), 'Mute speaker (S). Hold or press O for options');
      assert.equal(tip('.drive-end'), 'Hang up (Esc)');
      assert.deepEqual(['.drive-pause', '.drive-type', '.drive-output', '.drive-end'].map(keys), ['Space', 'T', 'S O', 'Escape']);
      // Mute and Unmute swap; the tooltip follows the button's word.
      q('.drive-pause').click();
      assert.equal(tip('.drive-pause'), 'Unmute (Space)');
      assert.equal(keys('.drive-pause'), 'Space');
      press(q('.drive-ring'), ' ');
      assert.equal(tip('.drive-pause'), 'Mute (Space)');
      // The Output tooltip keeps the plain word although the button names the route.
      openMenu(q('.drive-output'));                    // the menu reads the device list…
      await settle();
      q('.drive-output').dispatchEvent(key('keydown', 'O'));   // …and closes again
      saveDriveSettings(globalThis.localStorage, { sinkId: 'bt1' });
      assert.equal(q('.drive-output').textContent, EN.drive.output_bluetooth);
      assert.equal(tip('.drive-output'), 'Mute speaker (S). Hold or press O for options');
      saveDriveSettings(globalThis.localStorage, { sinkId: '' });
      // Undo: the word without its countdown.
      assert.equal(q('.drive-undo').hasAttribute('data-tip'), false);
      o.ws.msg({ type: 'transcript', text: 'Hello there', merged: false, message_id: 'u-1' });
      assert.equal(tip('.drive-undo'), 'Undo (U)');
      assert.equal(keys('.drive-undo'), 'U');
      assert.match(q('.drive-undo').textContent, /Undo \(\d+ s\)/, 'the visible label still counts down');
      // No native tooltip on top of the custom one; the aria-labels are as they were.
      for (const sel of ['.drive-pause', '.drive-type', '.drive-output', '.drive-end', '.drive-undo']) assert.equal(q(sel).hasAttribute('title'), false, sel);
      assert.equal(q('.drive-type').getAttribute('aria-label'), EN.drive.type_input_aria);
      // Stopped: Try again / Back to chat have no key, so no tooltip.
      o.ws.drop(1013, 'busy');
      assert.equal(o.overlay.dataset.state, 'stopped');
      for (const sel of ['.drive-pause', '.drive-end']) {
        assert.equal(q(sel).hasAttribute('data-tip'), false, `${sel} has no tooltip when stopped`);
        assert.equal(q(sel).hasAttribute('aria-keyshortcuts'), false, sel);
      }
      assert.equal(q('.drive-pause').textContent, EN.drive.try_again);
    } finally { o.d.close({ quiet: true }); o.restore(); saveDriveSettings(globalThis.localStorage, { sinkId: '' }); }
  }, world.globals);
});

test('voice.css: the tooltip shows on hover and keyboard focus, is hidden on touch, and has a forced-colours and a reduced-motion answer', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../../src/dispatch_voice/static/voice.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.match(css, /\.drive-road, \.drive-undo \{ position: relative; \}/);
  assert.match(css, /\[data-tip\]::after \{[^}]*content: attr\(data-tip\)[^}]*bottom: calc\(100% \+ 6px\)[^}]*left: 50%[^}]*translateX\(-50%\)[^}]*white-space: nowrap[^}]*pointer-events: none/);
  assert.match(css, /\[data-tip\]:hover::after, \.drive-overlay \[data-tip\]:focus-visible::after \{ opacity: 1; visibility: visible; \}/);
  assert.match(css, /@media \(hover: none\) \{\s*\.drive-overlay \[data-tip\]::after \{ display: none; \}/);
  assert.match(css, /@media \(forced-colors: active\) \{[^@]*\[data-tip\]::after \{[^}]*CanvasText/);
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\) \{\s*\.drive-overlay \[data-tip\]::after \{ transition/);
});

test('overlay: the live caption never shows "null" — the first words (tail only) read as just the words, then committed + tail', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    const o = await openOverlay(world);
    try {
      const you = o.overlay.querySelector('.drive-you');
      o.ws.msg({ type: 'partial', committed: '', tail: 'a', stable: 0, t: 0.2 });
      assert.equal(you.textContent, 'a');
      assert.equal(you.querySelector('.drive-committed'), null);
      assert.equal(you.querySelector('.drive-tail').textContent, 'a');
      o.ws.msg({ type: 'partial', committed: 'hello', tail: 'a', stable: 1, t: 0.4 });
      assert.equal(you.textContent, 'hello a');
      assert.equal(you.querySelector('.drive-committed').textContent, 'hello');
      assert.equal(you.querySelector('.drive-tail').textContent, 'a');
      o.ws.msg({ type: 'partial', committed: 'hello a', tail: '', stable: 2, t: 0.6 });
      assert.equal(you.textContent, 'hello a');
      assert.equal(you.querySelector('.drive-tail'), null);
      o.ws.msg({ type: 'partial', committed: '', tail: '', stable: 2, t: 0.8 });
      assert.equal(you.textContent, '');
      assert.doesNotMatch(you.textContent, /null/);
    } finally { o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

/** Spy on every gain node the overlay makes: what touched its AudioParam (the duck gain). */
function watchGains(world) {
  const touched = [];
  const proto = world.globals.AudioContext.prototype;
  const make = proto.createGain;
  let made = 0;
  proto.createGain = function createGain() {
    const g = make.call(this);
    if (made++ > 0) return g;                       // the first is the duck gain; the rest are earcons
    for (const m of ['setTargetAtTime', 'setValueAtTime', 'cancelScheduledValues', 'exponentialRampToValueAtTime']) {
      const orig = g.gain[m].bind(g.gain);
      g.gain[m] = (...a) => { touched.push(m); return orig(...a); };
    }
    return g;
  };
  return { touched };
}

for (const how of ['the Mute button', 'Space on the picture', 'Space on Hang up']) {
  test(`overlay: Mute (${how}) while a reply plays pauses only the microphone — one \`pause\`, the reply goes on, "Muted — still speaking", then "Muted"`, dom, async () => {
    const world = fakeAudioWorld();
    const watch = watchGains(world);
    await withDom(async () => {
      const o = await openOverlay(world);
      try {
        o.ws.msg({ type: 'ready', proto: 3, sid: 'aaaa', sample_rate_in: 16000 });
        o.ws.msg({ type: 'state', state: 'speaking' });
        sayWithAudio(o.ws, { seq: 1, text: 'A long answer that keeps going.', ms: 1000 });
        world.render(200);
        assert.equal(o.word(), EN.drive.state_speaking);
        const player = world.players[0];
        const sentBefore = o.ws.sent.length;
        const playerBefore = player.port.posted.length;
        const gainsBefore = watch.touched.length;
        if (how === 'the Mute button') o.overlay.querySelector('.drive-pause').click();
        else if (how === 'Space on the picture') press(o.overlay.querySelector('.drive-ring'), ' ');
        else press(o.overlay.querySelector('.drive-end'), ' ');
        assert.deepEqual(FRAME_TYPES(o.ws.sent.slice(sentBefore)), ['pause'], 'exactly one frame, and not a stop_playback / cancel / barge_in');
        for (const bad of ['stop_playback', 'cancel', 'barge_in', 'flush']) assert.equal(o.ws.frames(bad).length, 0, bad);
        // The player is untouched: no pause, flush, reset, gain; the duck gain node saw nothing.
        const posts = player.port.posted.slice(playerBefore).map((m) => m && m.type);
        assert.deepEqual(posts.filter((x) => ['pause', 'flush', 'reset', 'gain', 'end'].includes(x)), []);
        assert.equal(player.core.paused, false);
        assert.equal(watch.touched.length, gainsBefore, 'the duck gain was not touched');
        // Still audible: the next quanta carry the reply.
        const out = new Float32Array(128);
        player.core.render(out);
        assert.ok(out.some((v) => v !== 0), 'the reply is still coming out');
        // The mic worklet was told to stop capturing.
        assert.equal(micEnabled(world), false);
        assert.equal(o.overlay.dataset.state, 'paused');
        assert.equal(o.word(), EN.drive.paused_speaking);
        assert.equal(o.overlay.querySelector('.drive-pause').dataset.muted, '1');
        // The reply plays out; the server says it is done: the plain word.
        world.render(1500);
        await settle();
        o.ws.msg({ type: 'state', state: 'paused' });
        assert.equal(o.word(), EN.drive.state_paused);
        // Unmute: `start`, the microphone back, listening again.
        o.overlay.querySelector('.drive-pause').click();
        assert.equal(o.ws.sent.at(-1).type, 'start');
        assert.equal(micEnabled(world), true);
        o.ws.msg({ type: 'state', state: 'listening' });
        assert.equal(o.overlay.dataset.state, 'listening');
        assert.equal(o.word(), EN.drive.state_listening);
      } finally { o.d.close({ quiet: true }); o.restore(); }
    }, world.globals);
  });
}

test('overlay: the picture tap in `listening` mutes with one `pause` and nothing else; a tap on the muted screen unmutes with `start`', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    const o = await openOverlay(world);
    try {
      o.ws.msg({ type: 'state', state: 'listening' });
      const n = o.ws.sent.length;
      o.overlay.querySelector('.drive-ring').click();
      assert.deepEqual(FRAME_TYPES(o.ws.sent.slice(n)), ['pause']);
      assert.equal(o.overlay.dataset.state, 'paused');
      assert.equal(o.word(), EN.drive.state_paused);
      o.ws.msg({ type: 'state', state: 'paused' });
      o.overlay.querySelector('.drive-ring').click();
      assert.equal(o.ws.sent.at(-1).type, 'start');
      assert.equal(o.overlay.dataset.state, 'listening');
    } finally { o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: Mute while the phone voice is reading a reply does not cancel the utterance', dom, async (t) => {
  const world = fakeAudioWorld();
  const synth = fakeSynth([{ voiceURI: 'v-en', name: 'English', lang: 'en-US', localService: true, default: true }]);
  await withDom(async () => {
    localStorage.setItem('dispatch-drive', JSON.stringify({ v: 3, firstRunOpens: 3 }));
    t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 5_000_000 });
    const o = await openOverlay(world);
    try {
      o.ws.msg({ type: 'ready', proto: 3, sid: 'aaaa', sample_rate_in: 16000, codec_in: 'pcm16', codec_out: 'pcm16' });
      o.ws.msg({ type: 'state', state: 'speaking' });
      o.ws.msg({ type: 'say', gen: 0, seq: 1, text: 'This sentence is late.', kind: 'reply', message_id: 'm1', t: 1 });
      advance(t, 6500, 250);
      assert.deepEqual(synth.spoken.map((u) => u.text), ['This sentence is late.'], 'the phone voice has the sentence');
      synth.start();
      advance(t, 300, 250);
      const cancels = synth.cancels;
      const n = o.ws.sent.length;
      press(o.overlay.querySelector('.drive-pause'), ' ');
      advance(t, 300, 100);
      assert.equal(o.overlay.dataset.state, 'paused');
      assert.equal(synth.cancels, cancels, 'the utterance was not cancelled');
      assert.ok(synth.current, 'and is still being spoken');
      assert.deepEqual(FRAME_TYPES(o.ws.sent.slice(n)).filter((x) => x !== 'link'), ['pause']);
      assert.equal(o.word(), EN.drive.paused_speaking);
      synth.end();
      advance(t, 300, 100);
      o.ws.msg({ type: 'say_end', gen: 0, seq: 1 });
      o.ws.msg({ type: 'state', state: 'paused' });
      advance(t, 300, 100);
      assert.equal(o.word(), EN.drive.state_paused);
      assert.equal(synth.cancels, cancels);
    } finally { t.mock.timers.reset(); o.d.close({ quiet: true }); o.restore(); }
  }, { ...world.globals, speechSynthesis: synth, SpeechSynthesisUtterance: FakeUtterance, performance: mockPerf() });
});

test('overlay: typing acts like a muted microphone, the reply is spoken as usual — one `pause`, `typed` on Enter, the player untouched, "Muted — still speaking" then "Muted"', dom, async () => {
  const world = fakeAudioWorld();
  const watch = watchGains(world);
  await withDom(async () => {
    const o = await openOverlay(world);
    try {
      o.ws.msg({ type: 'ready', proto: 3, sid: 'aaaa', sample_rate_in: 16000 });
      await settle();
      const playerBefore = world.players[0].port.posted.length;   // a new session resets the player once; nothing after that may
      const n = o.ws.sent.length;
      o.overlay.querySelector('.drive-type').click();
      const input = o.overlay.querySelector('.drive-compose-input');
      assert.deepEqual(FRAME_TYPES(o.ws.sent.slice(n)), ['pause'], 'opening the box mutes once');
      assert.equal(micEnabled(world), false);
      input.value = 'what is on today?';
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      assert.deepEqual(o.ws.frames('typed'), [{ type: 'typed', text: 'what is on today?' }]);
      o.ws.msg({ type: 'transcript', text: 'what is on today?', typed: true, message_id: 'u-1', merged: false });
      o.ws.msg({ type: 'state', state: 'thinking' });
      assert.equal(o.overlay.dataset.state, 'paused');
      // The reply arrives and plays in full.
      o.ws.msg({ type: 'state', state: 'speaking' });
      sayWithAudio(o.ws, { seq: 1, text: 'Nothing until three.', mid: 'm-1', ms: 800 });
      world.render(200);
      const player = world.players[0];
      assert.equal(player.core.paused, false);
      assert.equal(o.word(), EN.drive.paused_speaking, 'muted, still speaking');
      assert.equal(o.overlay.querySelector('.drive-type').getAttribute('aria-pressed'), 'true');
      assert.equal(o.ws.frames('stop_playback').length + o.ws.frames('cancel').length, 0);
      assert.deepEqual(player.port.posted.slice(playerBefore).map((m) => m && m.type).filter((x) => ['pause', 'flush', 'reset', 'gain'].includes(x)), []);
      assert.equal(watch.touched.length, 0, 'the duck gain is untouched');
      const out = new Float32Array(128);
      player.core.render(out);
      assert.ok(out.some((v) => v !== 0), 'audible');
      // Over: the mic stays muted.
      world.render(1500);
      await settle();
      o.ws.msg({ type: 'state', state: 'paused' });
      assert.equal(o.word(), EN.drive.state_paused);
      assert.equal(o.overlay.querySelector('.drive-pause').dataset.muted, '1');
      assert.equal(o.ws.frames('start').length, 1, 'no `start` since the first one: the mic stayed off');
    } finally { o.d.close({ quiet: true }); o.restore(); }
  }, world.globals);
});

test('overlay: a typed turn read by the phone voice is not cancelled either', dom, async (t) => {
  const world = fakeAudioWorld();
  const synth = fakeSynth([{ voiceURI: 'v-en', name: 'English', lang: 'en-US', localService: true, default: true }]);
  await withDom(async () => {
    localStorage.setItem('dispatch-drive', JSON.stringify({ v: 3, firstRunOpens: 3 }));
    t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 5_000_000 });
    const o = await openOverlay(world);
    try {
      o.ws.msg({ type: 'ready', proto: 3, sid: 'aaaa', sample_rate_in: 16000, codec_in: 'pcm16', codec_out: 'pcm16' });
      const cancels = synth.cancels;                       // whatever the open itself did
      o.overlay.querySelector('.drive-type').click();
      const input = o.overlay.querySelector('.drive-compose-input');
      input.value = 'hello';
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      assert.equal(o.ws.frames('typed').length, 1);
      o.ws.msg({ type: 'state', state: 'speaking' });
      o.ws.msg({ type: 'say', gen: 0, seq: 1, text: 'Hi, typed friend.', kind: 'reply', message_id: 'm1', t: 1 });
      advance(t, 6500, 250);
      assert.deepEqual(synth.spoken.map((u) => u.text), ['Hi, typed friend.']);
      synth.start();
      advance(t, 300, 250);
      assert.equal(synth.cancels, cancels, 'typing and the reply cancelled nothing');
      assert.ok(synth.current);
      assert.equal(o.word(), EN.drive.paused_speaking);
      synth.end();
      advance(t, 300, 100);
      o.ws.msg({ type: 'say_end', gen: 0, seq: 1 });
      o.ws.msg({ type: 'state', state: 'paused' });
      advance(t, 300, 100);
      assert.equal(o.word(), EN.drive.state_paused);
      assert.equal(synth.cancels, cancels);
    } finally { t.mock.timers.reset(); o.d.close({ quiet: true }); o.restore(); }
  }, { ...world.globals, speechSynthesis: synth, SpeechSynthesisUtterance: FakeUtterance, performance: mockPerf() });
});

test('overlay: with "Type instead of talking" on, the box stays out and the mic stays muted after a reply', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    saveDriveSettings(globalThis.localStorage, { typedInput: true, firstRunOpens: 3 });
    const o = await openOverlay(world);
    try {
      o.ws.msg({ type: 'ready', proto: 3, sid: 'aaaa', sample_rate_in: 16000 });
      const compose = o.overlay.querySelector('.drive-compose');
      assert.equal(compose.hidden, false);
      assert.equal(o.overlay.dataset.state, 'paused');
      const input = o.overlay.querySelector('.drive-compose-input');
      input.value = 'tell me a story';
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      assert.equal(o.ws.frames('typed').length, 1);
      o.ws.msg({ type: 'state', state: 'speaking' });
      sayWithAudio(o.ws, { seq: 1, text: 'Once upon a time.', mid: 'm-1', ms: 600 });
      world.render(200);
      assert.equal(world.players[0].core.paused, false);
      assert.equal(o.word(), EN.drive.paused_speaking);
      world.render(1200);
      await settle();
      const starts = o.ws.frames('start').length;
      o.ws.msg({ type: 'state', state: 'listening' });
      assert.equal(o.overlay.dataset.state, 'paused', 'the server says listening; the screen is still a muted microphone');
      assert.equal(o.word(), EN.drive.state_paused);
      assert.equal(compose.hidden, false, 'the box is still out');
      assert.equal(o.overlay.querySelector('.drive-pause').dataset.muted, '1');
      assert.equal(o.ws.frames('start').length, starts, 'no `start` was sent');
      assert.equal(micEnabled(world), false);
    } finally { o.d.close({ quiet: true }); o.restore(); saveDriveSettings(globalThis.localStorage, { typedInput: false }); }
  }, world.globals);
});

// ---- the character in the ring (drive-stage.js) -----------------------------

/** A shell core that already has the parts, recording what the overlay tells its character. */
function recordingStage(win, calls) {
  const stage = (host, options) => {
    calls.push(['stage', options.avatar, options.still, options.ring]);
    const bot = { ready: Promise.resolve(true), on() {}, audio: (node) => { calls.push(['audio', node]); return false; }, lips() {} };
    for (const m of ['state', 'level', 'hear', 'stop', 'destroy']) bot[m] = (...a) => calls.push([m, ...a]);
    return bot;
  };
  stage.rigs = { frog: {}, owl: {} };
  win.UIComponents = { node() {}, t() {}, part() {}, safeUrl() {}, stage, lips: () => ({ read() {} }) };
}

const PICTURE = { getAvatar: () => ({ src: '/static/avatars/nova.png', letter: 'S' }), stageIdentify: async () => null };

test('characterState: the page\'s state word, and \'auto\' while a reply is heard', () => {
  assert.equal(characterState({ state: 'listening' }), 'listening');
  assert.equal(characterState({ state: 'speaking' }), 'auto');
  assert.equal(characterState({ state: 'paused', wordKey: 'drive.paused_speaking' }), 'auto');
  assert.equal(characterState({ state: 'paused', wordKey: 'drive.state_paused' }), 'paused');
  assert.equal(characterState({ state: 'speaking' }, { silent: true }), 'speaking');
  assert.equal(characterState({ state: 'offline' }), 'offline');
});

test('overlay: the character gets the states, the mic level, the reply level, stop on interrupt and destroy on close', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async (win) => {
    const calls = [];
    recordingStage(win, calls);
    const o = await openOverlay(world, { ctx: PICTURE });
    const of = (name) => calls.filter((c) => c[0] === name);
    try {
      assert.deepEqual(of('stage'), [['stage', '/static/avatars/nova.png', '/static/avatars/nova.png', false]]);
      assert.equal(of('audio')[0][1], world.gains[0], 'the character is given the reply\'s own node, before the speaker mute');
      const ring = o.overlay.querySelector('.drive-ring');
      assert.ok(ring.querySelector('.drive-stage[data-live]'));
      assert.equal(ring.querySelector('.drive-face').hidden, true);

      o.ws.msg({ type: 'state', state: 'listening' });
      assert.equal(of('state').at(-1)[1], 'listening');
      world.mic.port.onmessage({ data: { level: 0.1 } });
      assert.ok(Math.abs(of('hear').at(-1)[1] - 0.6) < 1e-6);
      o.ws.msg({ type: 'state', state: 'thinking' });
      assert.equal(of('state').at(-1)[1], 'thinking');
      o.ws.msg({ type: 'state', state: 'speaking' });
      assert.equal(of('state').at(-1)[1], 'auto');
      o.ws.msg({ type: 'ready', proto: 3, sid: 'aaaa', sample_rate_in: 16000 });
      o.ws.msg({ type: 'state', state: 'speaking' });
      sayWithAudio(o.ws, { ms: 600 });
      await settle();
      world.render(500);
      assert.ok(of('level').length > 0 && of('level').at(-1)[1] > 0, 'the player\'s level reaches the character');
      assert.equal(of('stop').length, 0);
      ring.click();
      assert.equal(of('stop').length, 1, 'the tap interrupts, and the character stops talking');
      assert.equal(o.ws.frames('stop_playback').length, 1);
      assert.equal(of('destroy').length, 0);
    } finally {
      o.d.close();
      o.restore();
    }
    assert.equal(of('destroy').length, 1);
  }, world.globals);
});

test('overlay: the rig and the shell\'s loadStage from getAvatar reach the character', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async (win) => {
    const calls = [];
    recordingStage(win, calls);
    let loads = 0;
    const o = await openOverlay(world, {
      ctx: {
        ...PICTURE,
        getAvatar: () => ({
          src: '', letter: 'S', rig: { kind: 'animal', source: 'pack', name: 'owl' },
          loadStage: async () => { loads += 1; return win.UIComponents; },
        }),
      },
    });
    try {
      assert.equal(loads, 1);
      assert.deepEqual(calls.filter((c) => c[0] === 'stage'), [['stage', win.UIComponents.stage.rigs.owl, '', false]]);
    } finally {
      o.d.close();
      o.restore();
    }
  }, world.globals);
});

test('overlay: without a ThemeForge core the picture and the ring are as they were, and the tap still works', dom, async () => {
  const world = fakeAudioWorld();
  await withDom(async () => {
    const said = [];
    const { warn } = console;
    console.warn = (...a) => said.push(a.join(' '));
    let o;
    try {
      o = await openOverlay(world, { ctx: PICTURE });
      const ring = o.overlay.querySelector('.drive-ring');
      assert.equal(ring.querySelector('.drive-stage'), null);
      assert.equal(ring.querySelector('img.drive-face').hidden, false);
      o.ws.msg({ type: 'state', state: 'listening' });
      ring.click();
      assert.equal(o.overlay.dataset.state, 'paused');
      assert.equal(said.filter((s) => s.startsWith('voice: no character')).length, 1);
    } finally {
      console.warn = warn;
      o?.d.close();
      o?.restore();
    }
  }, world.globals);
});
