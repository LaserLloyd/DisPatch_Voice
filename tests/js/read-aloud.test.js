// The speaker button in the chat header (static/read-aloud.js): what goes to the voice, what is
// heard in which order, and what silences it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { domSkip } from './_require-dom.js';
import { HAS_DOM, fakeShell, withDom } from './_shell-fake.js';
import { bindShell } from '../../src/dispatch_voice/static/shell.js';

const dom = { skip: domSkip(HAS_DOM ? false : 'jsdom is not installed (npm install)') };
const R = await import('../../src/dispatch_voice/static/read-aloud.js');
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

/** The button in a page with a chat, a voice that answers when the test says so, and a clock of its own. */
async function desk(run, { mouth = true } = {}) {
  await withDom(async (win) => {
    const sockets = [];
    class WS {
      constructor(url) { this.url = url; this.sent = []; sockets.push(this); setTimeout(() => this.onopen()); }
      send(m) { this.sent.push(JSON.parse(m)); }
      close() { this.gone = true; }
      say(text, pause = 0) { this.onmessage({ data: JSON.stringify({ type: 'say', text, rate: 24000, pause_ms: pause }) }); this.onmessage({ data: new Int16Array(2400).buffer }); }
      done() { this.onmessage({ data: '{"type":"done"}' }); this.onclose({ code: 1000, reason: '' }); }
      get text() { return this.sent.filter((f) => f.type === 'text').map((f) => f.text).join(''); }
    }
    const sources = [];
    const ac = {
      state: 'running', currentTime: 0, sampleRate: 48000, destination: {}, close: async () => {},
      createGain: () => ({ gain: { setTargetAtTime() {} }, connect() {} }),
      createBuffer: (_c, n, rate) => ({ duration: n / rate, getChannelData: () => new Float32Array(n) }),
      createBufferSource() { const s = { connect() {}, start(at) { s.at = at; }, stop() { s.cut = true; } }; sources.push(s); return s; },
    };
    const said = [];
    let listener = null;
    let chat = { id: 'c1' };
    const shell = {
      ...fakeShell({ lang: 'en' }).shell,
      activeThread: () => chat,
      chatHeader: { addAction(node) { win.document.body.append(node); return () => node.remove(); } },
      replies: {
        listen(fn) { listener = fn; return () => { listener = null; }; },
        aloud: (on) => { said.aloud = on; }, hasMouth: () => mouth,
        speak: (plan) => said.push(plan), silent: () => said.push('silent'),
      },
    };
    const prev = bindShell(shell);
    const core = { hearing: () => ({ hear: async () => [[0, 'aa']], destroy() {} }) };
    const store = new Map();
    const make = () => R.createReadAloud(shell, {
      doc: win.document, load: async () => core, WS, makeContext: () => ac,
      storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
    });
    const reader = make();
    reader.refresh(true);
    const button = win.document.getElementById('read-btn');
    try {
      await run({ win, sockets, sources, said, button, reader, core, tell: (...a) => listener(...a), open(id) { chat = id && { id }; reader.refresh(true); } });
    } finally { reader.dispose(); bindShell(prev); }
  });
}

test('off until pressed; then the reply goes to the voice as it comes and is heard in order', dom, () => desk(async (d) => {
  d.tell('start', 'r0');
  assert.equal(d.sockets.length, 0, 'nothing is read before he asks for it');
  assert.equal(d.button.dataset.state, 'off');
  d.button.click();
  assert.equal(d.button.getAttribute('aria-pressed'), 'true');
  assert.equal(d.said.aloud, true);

  d.tell('turn');
  d.tell('start', 'r1');
  assert.equal(d.button.dataset.state, 'loading');
  d.tell('delta', 'r1', 'One is ', false);
  d.tell('delta', 'r1', 'One is here. Two', true);
  d.tell('delta', 'r1', ' is there.', false);
  d.tell('streamDone', 'r1', 'm1');
  d.tell('reply', { id: 'm1', content: 'One is here. Two is there.' });
  await tick(5);
  assert.equal(d.sockets.length, 1, 'one reply, one socket, opened while the bot thinks');
  assert.match(d.sockets[0].url, /\/ws\/voice-read\/c1$/);
  assert.equal(d.sockets[0].text, 'One is here. Two is there.');
  assert.deepEqual(d.sockets[0].sent.at(-1), { type: 'end' });

  d.sockets[0].say('One is here.');
  d.sockets[0].say('Two is there.', 400);
  d.sockets[0].done();
  await tick(50);
  assert.equal(d.button.dataset.state, 'speaking');
  assert.ok(Math.abs(d.sources[1].at - d.sources[0].at - 0.1 - 0.4) < 1e-6, 'the pause of what was left out');
  assert.deepEqual(d.said.filter((x) => x.visemes)[0], { visemes: [[0, 'aa']] });
  d.sources[0].onended();
  d.sources[1].onended();
  assert.equal(d.button.dataset.state, 'on');
  assert.equal(d.said.at(-1), 'silent');
}));

for (const [what, act] of [
  ['Stop', (d) => d.tell('stopped')], ['a new message', (d) => d.tell('sent')], ['another chat', (d) => d.open('c2')],
  ['the button', (d) => d.button.click()], ['a voice chat', (d) => d.win.document.body.classList.add('drive-open')],
]) {
  test(`${what} silences it at once`, dom, () => desk(async (d) => {
    d.button.click();
    d.tell('start', 'r1');
    await tick(1);
    d.sockets[0].say('One is here.');
    await tick(5);
    act(d);
    await tick(1);
    assert.equal(d.sources[0].cut, true);
    assert.equal(d.sockets[0].gone, true);
    assert.equal(d.said.at(-1), 'silent');
    d.tell('delta', 'r1', 'More of it.', false);
    assert.equal(d.sockets.length, 1, 'the rest of that reply is not read');
  }));
}

test('remembered for each chat', dom, () => desk(async (d) => {
  d.button.click();
  d.open('c2');
  assert.equal(d.button.dataset.state, 'off');
  d.open('c1');
  assert.equal(d.button.dataset.state, 'on');
}));

test('a voice that fails: the button says so, the text moves the mouth again, the next message tries anew', dom, () => desk(async (d) => {
  d.button.click();
  d.tell('start', 'r1');
  d.sockets[0].onclose({ code: 1011, reason: 'the voice failed' });
  assert.equal(d.button.dataset.state, 'failed');
  assert.equal(d.said.aloud, false);
  d.tell('sent');
  assert.equal(d.button.dataset.state, 'on');
}));

test('a turn without a word lets the voice go again; a second reply waits for the first', dom, () => desk(async (d) => {
  d.button.click();
  d.tell('turn');
  d.tell('settle');
  assert.equal(d.sockets[0].gone, true);
  d.tell('start', 'r1');
  d.tell('start', 'r2');
  await tick(1);
  d.sockets[2].say('Second.');
  await tick(5);
  assert.equal(d.sources.length, 0);
  d.sockets[1].say('First.');
  d.sockets[1].done();
  await tick(5);
  d.sources[0].onended();
  await tick(5);
  assert.equal(d.sources.length, 2);
}));

test('without the network the mouth reads the sound', dom, () => desk(async (d) => {
  d.core.hearing = () => ({ hear: async () => { throw new Error('404'); }, destroy() {} });
  const { warn } = console;
  console.warn = () => {};
  try {
    d.button.click();
    d.tell('start', 'r1');
    await tick(1);
    d.sockets[0].say('One is here.');
    await tick(50);
  } finally { console.warn = warn; }
  assert.ok(d.said.find((x) => x.node));
}));

test('reasoning inside the text is not read', () => {
  const core = { splitThinking: () => [{ kind: 'think', text: 'hm' }, { kind: 'text', text: 'Yes.' }] };
  assert.equal(R.answerOf('<think>hm</think>Yes.', core), 'Yes.');
});
