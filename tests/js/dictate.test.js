// The microphone in the message box (static/dictate.js): the wire, a line that breaks while
// someone speaks, and when the button is there. The button itself is ThemeForge's part `voice`,
// tested there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { domSkip } from './_require-dom.js';
import { HAS_DOM, fakeShell, withDom } from './_shell-fake.js';
import { bindShell } from '../../src/dispatch_voice/static/shell.js';

const dom = { skip: domSkip(HAS_DOM ? false : 'jsdom is not installed (npm install)') };
const D = await import('../../src/dispatch_voice/static/dictate.js');
const pieces = (...lengths) => ({ async *[Symbol.asyncIterator]() { for (const n of lengths) yield new Int16Array(n); } });
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

/** A socket that answers what the test says; `sockets` has every one made. */
function wire(answer) {
  const sockets = [];
  class WS {
    constructor(url) { this.url = url; this.sent = []; sockets.push(this); setTimeout(() => { if (this.onopen) this.onopen(); }); }
    send(m) { this.sent.push(m); answer(this, m, sockets.length); }
    say(o) { this.onmessage({ data: JSON.stringify(o) }); }
    close() { if (!this.gone) { this.gone = true; setTimeout(() => this.onclose({ code: 1000, reason: '' })); } }
    drop(code, reason = '') { this.gone = true; this.onclose({ code, reason }); }
  }
  return { WS, sockets };
}
const all = async (it) => { const out = []; for await (const x of it) out.push(x); return out; };
const run = (w) => (url, sound, o) => D.recognise(url, sound, { ...o, WS: w.WS });
const make = (w) => D.recogniser(() => 't1', { run: run(w), url: () => 'wss://x/ws/voice-dictate/t1' });

test('sound goes out in tenths of a second, words come back, the final ones end it', async () => {
  const told = [];
  const w = wire((s, m) => { if (typeof m === 'string') { s.say({ type: 'quiet', ms: 320 }); s.say({ type: 'words', text: 'one' }); s.say({ type: 'final', text: 'one two' }); } });
  const got = await all(make(w)(pieces(320, 320, 320, 320, 320, 320), { signal: new AbortController().signal, still: (ms) => told.push(ms) }));
  assert.deepEqual(got, ['one', 'one two']); assert.deepEqual(told, [320]);
  assert.deepEqual(w.sockets[0].sent.map((m) => m.byteLength || m), [3200, 640, '{"type":"end"}']);
  assert.equal(w.sockets[0].gone, true);
});

test('a line that breaks while someone speaks: all of the recording is heard again', async () => {
  const w = wire((s, m, n) => { if (n === 1) s.drop(1006); else if (typeof m === 'string') s.say({ type: 'final', text: 'whole' }); });
  assert.deepEqual(await all(make(w)(pieces(1600, 1600), { signal: new AbortController().signal })), ['whole']);
  assert.deepEqual(w.sockets[1].sent.map((m) => m.byteLength || m), [3200, 3200, '{"type":"end"}']);
});

test('switched off or busy is said at once, in the words of the voice chat', dom, () => withDom(async () => {
  const w = wire((s) => s.drop(1013, 'Voice is turned off in Settings › Voice'));
  let error; try { await all(make(w)(pieces(1600), { signal: new AbortController().signal })); } catch (e) { error = e; }
  assert.equal(error.code, 1013); assert.equal(w.sockets.length, 1);
  bindShell(fakeShell().shell);
  assert.match(D.failedWords(error), /turned off/i);
  assert.match(D.failedWords({ code: 1013, reason: 'Voice-dictate is busy on this server' }), /busy/i);
  assert.equal(D.failedWords({ code: 1011 }), '');
  assert.equal(D.dictateUrl({ protocol: 'https:', host: 'x' }, 'a b'), 'wss://x/ws/voice-dictate/a%20b');
}));

test('cancelled: the socket closes and no second one opens', async () => {
  const w = wire(() => {}), stop = new AbortController();
  const p = all(make(w)(pieces(1600), { signal: stop.signal })).catch(() => 'over'); await tick(5); stop.abort();
  assert.equal(await p, 'over'); assert.equal(w.sockets.length, 1); assert.equal(w.sockets[0].gone, true);
});

test('the button: only with speech on and a chat open, away during a call, ended by another chat', dom, () => withDom(async () => {
  const drafts = [], fake = fakeShell({ thread: { id: 'a' } });
  let thread = { id: 'a' }, given = null; const calls = [];
  const slots = { button: document.createElement('div'), above: document.createElement('div') }; document.body.append(slots.button, slots.above);
  const shell = { ...fake.shell, activeThread: () => thread, composer: {
    field: () => document.createElement('textarea'), addAction: (n) => { slots.button.append(n); return () => n.remove(); }, addBar: (n) => { slots.above.append(n); return () => n.remove(); },
    editDraft: (id, change) => drafts.push([id, change('old')]) } };
  bindShell(shell);
  const voice = { state: 'idle', disabled: false, stop() { calls.push('stop'); this.state = 'working'; }, destroy() { calls.push('destroy'); } };
  const part = Object.assign((field, o) => { given = o; return voice; }, { sums: { glue: (a, b) => `${a} ${b}` } });
  const d = D.createDictation(shell, { load: async () => part });
  d.refresh(false); await tick(); assert.equal(d.voice, null, 'nothing is loaded while it is off');
  d.refresh(true); await tick();
  const slot = slots.button.firstChild; assert.equal(slot.hidden, false); assert.equal(voice.disabled, false);
  document.body.classList.add('drive-open'); await tick(5); assert.equal(voice.disabled, true);
  document.body.classList.remove('drive-open'); await tick(5); assert.equal(voice.disabled, false);
  voice.state = 'listening'; thread = { id: 'b' }; d.refresh(true); assert.deepEqual(calls, ['stop']);
  assert.equal(given.chat(), 'b'); given.elsewhere('new', 'a'); assert.deepEqual(drafts, [['a', 'old new']]); assert.equal(fake.log.toasts.length, 1);
  thread = null; d.refresh(true); assert.equal(slot.hidden, true); assert.equal(voice.disabled, true);
  d.dispose(); assert.equal(slots.button.childElementCount + slots.above.childElementCount, 0); assert.equal(calls.pop(), 'destroy');
  assert.equal(D.createDictation({}).voice, null, 'a DisPatch without the place');
}));
