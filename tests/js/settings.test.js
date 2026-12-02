// Voice chat settings (owner: track T7): the device blob and its migration
// (C-§F.3), the `start` frame (C-§C.3), Settings → Voice (SPEC §7.1: 19 rows
// in 6 groups + a collapsed Status), the quick sheet (§7.3), the Bots-tab
// Bots-tab pill (§7.4, a link to Voices per character since 1.6.0) and the add-on's locale bundles (C-§E.3, the rename).

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { domSkip } from './_require-dom.js';
import { HAS_DOM, LOCALES, STATIC, fakeFetch, fakeShell, loadBundle, settle, withDom } from './_shell-fake.js';

import {
  DRIVE_KEY, LEGACY_PATIENCE_KEY, DRIVE_DEFAULTS, BLOB_VERSION, loadDriveSettings, saveDriveSettings,
  normalizeDriveSettings, onDriveSettings, startPayload, cursorFrom, clampSpeed, parseVoice, voiceName,
  voiceOptions, engineLine, voiceTabState, setupSteps, phoneVoiceRowMode, hasPhoneVoice, rpOptions,
  narratorOptions, sessionLines, mountDriveSettings, buildQuickSheet, botVoicePill, setBotVoice,
  RP_MODES, VOICE_REPO_URL, mergeInto, saveErrorText, followUpValue, focusCharacter,
} from '../../src/dispatch_voice/static/drive-settings.js';
import { bindShell } from '../../src/dispatch_voice/static/shell.js';

const dom = { skip: domSkip(HAS_DOM ? false : 'jsdom is not installed (npm install)') };

function memStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    map: m,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
}

// ------------------------------------------------------------ the blob ---

test('blob: defaults on a fresh device carry the v3 keys (F.3)', () => {
  const s = loadDriveSettings(memStorage());
  for (const [k, v] of Object.entries(DRIVE_DEFAULTS)) assert.deepEqual(s[k], v, k);
  assert.equal(s.reactions, 'sometimes');
  assert.equal(s.slowLink, 'phone');
  assert.equal(s.hangupQuietMin, 15);
  assert.equal(s.firstRunOpens, 0);
  assert.equal(s.followUp, null, "null = the bot's own default");
  assert.equal(s.v, BLOB_VERSION);
});

test('blob: an r1/2.1 blob migrates — acks → reactions, backchannels → often, partials folded, followUp:true → bot default', () => {
  const st = memStorage({ [DRIVE_KEY]: JSON.stringify({ acks: 'often', patience: 'patient', partials: false, followUp: true, captions: true }) });
  const s = loadDriveSettings(st);
  assert.equal(s.reactions, 'often');
  assert.equal(s.patience, 'patient');
  assert.equal(s.followUp, null);
  assert.equal('partials' in s, false);
  assert.equal('acks' in s, false);
  // Rewritten once in the v3 layout, so a later explicit true survives.
  const saved = JSON.parse(st.getItem(DRIVE_KEY));
  assert.equal(saved.v, BLOB_VERSION);
  assert.equal(saveDriveSettings(st, { followUp: true }).followUp, true);
  assert.equal(loadDriveSettings(st).followUp, true);

  assert.equal(normalizeDriveSettings({ acks: 'sometimes', backchannels: true }).reactions, 'often');
  assert.equal(normalizeDriveSettings({ acks: 'off', backchannels: true }).reactions, 'off');
  assert.equal(normalizeDriveSettings({ followUp: false }).followUp, false, 'an old "off" is a real choice');
});

test('blob: the 2.1.0 patience key migrates into the blob once and is removed', () => {
  const st = memStorage({ [LEGACY_PATIENCE_KEY]: 'quick' });
  assert.equal(loadDriveSettings(st).patience, 'quick');
  assert.equal(st.getItem(LEGACY_PATIENCE_KEY), null);
  assert.equal(JSON.parse(st.getItem(DRIVE_KEY)).patience, 'quick');
});

test('blob: junk falls back per key; a throwing storage still loads', () => {
  const s = normalizeDriveSettings({
    patience: 'forever', reactions: 'always', slowLink: 'pigeon', hangupQuietMin: 7, firstRunOpens: -3,
    learned: { probeMs: 'x' }, phoneVoice: 'v'.repeat(300), bargeIn: 'yes',
  });
  assert.equal(s.patience, 'normal');
  assert.equal(s.reactions, 'sometimes');
  assert.equal(s.slowLink, 'phone');
  assert.equal(s.hangupQuietMin, 15);
  assert.equal(s.firstRunOpens, 0);
  assert.equal(s.learned, null);
  assert.equal(s.phoneVoice, '');
  assert.equal(s.bargeIn, true);
  assert.deepEqual(normalizeDriveSettings({ learned: { probeMs: 250.4, holdMs: 900 } }).learned, { probeMs: 250, holdMs: 900 });
  const bad = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  assert.equal(loadDriveSettings(bad).patience, 'normal');
});

test('blob: a change notifies listeners (the open voice chat re-sends start)', () => {
  const st = memStorage();
  const seen = [];
  const off = onDriveSettings((s) => seen.push(s.reactions));
  saveDriveSettings(st, { reactions: 'often' });
  off();
  saveDriveSettings(st, { reactions: 'off' });
  assert.deepEqual(seen, ['often']);
});

// ------------------------------------------------------------ start ---

test('1.5.0: Interrupt sensitivity defaults to normal, keeps low/normal/high, drops junk, and rides in start', () => {
  assert.equal(DRIVE_DEFAULTS.interruptSensitivity, 'normal');
  assert.equal(normalizeDriveSettings({}).interruptSensitivity, 'normal', 'a pre-1.5 blob gets the new default');
  for (const v of ['low', 'normal', 'high']) {
    assert.equal(normalizeDriveSettings({ interruptSensitivity: v }).interruptSensitivity, v);
    assert.equal(startPayload({ interruptSensitivity: v }).interrupt_sensitivity, v);
  }
  for (const junk of ['loud', 3, null, true]) {
    assert.equal(normalizeDriveSettings({ interruptSensitivity: junk }).interruptSensitivity, 'normal');
  }
  assert.equal(startPayload({}).interrupt_sensitivity, 'normal');
});

test('start: Reactions maps to start.acks and rt.backchannels (only "often")', () => {
  for (const [reactions, bc] of [['off', false], ['sometimes', false], ['often', true]]) {
    const f = startPayload({ reactions });
    assert.equal(f.acks, reactions);
    assert.equal(f.rt.backchannels, bc, reactions);
  }
});

test('start: carries exactly the C.3 fields; follow_up only when this device chose', () => {
  const f = startPayload({ ...DRIVE_DEFAULTS, captions: false, slowLink: 'text' }, 'm-2', ['m-2', 'm-1']);
  assert.deepEqual(Object.keys(f).sort(),
    ['acks', 'after', 'after_ids', 'barge_in', 'interrupt_sensitivity', 'patience', 'reply_style', 'rt', 'slow_link', 'type'].sort());
  assert.equal(f.type, 'start');
  assert.equal(f.slow_link, 'text');
  assert.deepEqual(f.rt, { partials: false, backchannels: false, optimistic_duck: true });
  assert.equal(startPayload({ followUp: false }).follow_up, false);
  assert.equal(startPayload({ followUp: true }).follow_up, true);
  assert.equal('follow_up' in startPayload({}), false, "absent = the bot's default applies");
  const g = startPayload({}, null, null, { cursor: { stream: 's-1', from: 3200 }, after_partial: { message_id: 'm', sentences: 2 }, junk: 1 });
  assert.deepEqual(g.cursor, { stream: 's-1', from: 3200 });
  assert.deepEqual(g.after_partial, { message_id: 'm', sentences: 2 });
  assert.equal('junk' in g, false);
  assert.equal(startPayload({}, null, Array.from({ length: 12 }, (_, i) => `m${i}`)).after_ids.length, 8);
});

test('start: the learned pause seeds the server; the lab\'s Reset is a one-shot learned_reset (T7a-6, T3s3-1)', () => {
  assert.equal('learned' in startPayload({}).rt, false, 'nothing learned: nothing sent');
  assert.deepEqual(startPayload({ learned: { probeMs: 300, holdMs: 750 } }).rt.learned, { probe_ms: 300, hold_ms: 750 });
  const r = startPayload({ learned: { probeMs: 300, holdMs: 750 }, learnedReset: true }).rt;
  assert.equal(r.learned_reset, true);
  assert.equal('learned' in r, false, 'a reset never re-seeds the value it forgets');
  assert.equal(normalizeDriveSettings({ learnedReset: true }).learnedReset, true);
  assert.equal(normalizeDriveSettings({ learnedReset: 'yes' }).learnedReset, false);
});

test('cursorFrom = max(lastRxOff, lastTranscriptUpto, lastEotUpto) (C.5 #10)', () => {
  assert.equal(cursorFrom({ lastRxOff: 16000, lastTranscriptUpto: 24000, lastEotUpto: 20000 }), 24000);
  assert.equal(cursorFrom({ lastRxOff: 32000 }), 32000);
  assert.equal(cursorFrom({ lastRxOff: NaN }), 0);
  assert.equal(cursorFrom(), 0);
  // The offsets are a u32 sample clock: 100 samples after the wrap is later than 2³² − 296.
  assert.equal(cursorFrom({ lastRxOff: 4294967000, lastEotUpto: 100 }), 100);
});

// ------------------------------------------------------------ helpers ---

test('speed clamps to 0.8–1.3 on a 0.05 grid; voice values keep the saved one visible', () => {
  assert.equal(clampSpeed(2), 1.3);
  assert.equal(clampSpeed(0.1), 0.8);
  assert.equal(clampSpeed('1.07'), 1.05);
  assert.equal(clampSpeed('x'), 1);
  assert.deepEqual(parseVoice('builtin:af'), { kind: 'builtin', id: 'af' });
  const st = { profiles: [{ id: 'p1', name: 'Robin' }, { id: 'stock', name: 'x' }], stock_voice: 'stock', builtin_voices: [{ id: 'af', name: 'Heart' }], default_voice: 'p1' };
  const opts = voiceOptions(st, { withDefault: true, current: 'gone' });
  assert.equal(opts[0].value, '');
  assert.ok(opts.some((o) => o.value === 'gone' && o.group === 'missing'));
  assert.equal(voiceName(st, 'stock'), 'drive.voice_stock');
  assert.ok(narratorOptions(st, 'gone').find((o) => o.value === 'gone').label.endsWith('drive.narrator_missing'));
  assert.equal(narratorOptions(st)[0].value, '');
  assert.deepEqual(rpOptions().map((o) => o.value), RP_MODES);
  assert.deepEqual(rpOptions({ withServerDefault: true }).map((o) => o.value), ['', ...RP_MODES]);
});

test('voiceTabState: none / forced / off / setup / on', () => {
  assert.equal(voiceTabState(null), 'none');
  assert.equal(voiceTabState({ forced: 'off' }), 'forced');
  assert.equal(voiceTabState({ switch: false, enabled: false }), 'off');
  assert.equal(voiceTabState({ switch: true, enabled: false, missing: ['model x'] }), 'setup');
  assert.equal(voiceTabState({ switch: true, enabled: true, missing: [] }), 'on');
});

test('setupSteps: the add-on\'s own commands (reinstall at the exact release tag, fetch-models, doctor)', () => {
  const cmds = (m) => setupSteps(m).map((s) => s.cmd);
  assert.deepEqual(cmds([]), []);
  assert.deepEqual(cmds(['model parakeet-tdt-0.6b-v2']), ['.venv/bin/dispatch-voice fetch-models', '.venv/bin/dispatch-voice doctor']);
  const pkg = cmds(['python package onnx-asr']);
  assert.equal(pkg[0], `uv pip install --python .venv/bin/python "dispatch-voice @ git+${VOICE_REPO_URL}@v1.6.2"`);
  assert.equal(VOICE_REPO_URL, 'https://github.com/LaserLloyd/DisPatch_Voice');
  assert.ok(cmds(['MINIMAX_API_KEY missing']).includes('MINIMAX_API_KEY=…'));
  for (const s of setupSteps(['python package x', 'model y'])) assert.doesNotMatch(s.cmd, /--group voice|app\.voice/);
});

test('phone voice row: hidden unless the slow-link choice is a phone one; Android gets the hint, desktop a picker', () => {
  const desktop = [{ name: 'Alex', lang: 'en-US', localService: true, voiceURI: 'a' }, { name: 'Cloud', lang: 'en-US', localService: false, voiceURI: 'c' }];
  const android = [{ name: 'English', lang: 'en_US', localService: true, voiceURI: 'x' }];
  assert.equal(phoneVoiceRowMode('wait', { voices: desktop }), 'hidden');
  assert.equal(phoneVoiceRowMode('text', { voices: desktop }), 'hidden');
  assert.equal(phoneVoiceRowMode('phone', { voices: desktop, lang: 'en' }), 'picker');
  assert.equal(phoneVoiceRowMode('always_phone', { voices: android, lang: 'en', android: true }), 'android');
  assert.equal(phoneVoiceRowMode('phone', { voices: [], lang: 'en' }), 'none');
  assert.equal(phoneVoiceRowMode('phone', { voices: [desktop[1]], lang: 'en' }), 'none', 'desktop: only offline voices count');
  assert.equal(hasPhoneVoice(android, 'en', { android: true }), true);
  assert.equal(hasPhoneVoice(desktop, 'de'), false);
});

test('Status lines: sessions open and the power hold, in words', () => {
  assert.deepEqual(sessionLines({ sessions: { open: 1, max: 3 }, power_hold: 'held' }),
    ['drive.sessions_open', 'drive.power_held']);
  assert.deepEqual(sessionLines({}), []);
  assert.match(engineLine({ tts: 'auto', stock_voice: 's', smart_turn: true, rt: { stt: 'parakeet' } }), /drive\.engine_stt/);
});

// ---------------------------------------------------- the rename / locales ---

const PLURAL = new Set(['zero', 'one', 'two', 'few', 'many', 'other']);
function flat(o, p = '') {
  return Object.entries(o).flatMap(([k, v]) => {
    if (k === '$meta') return [];
    const isPlural = v && typeof v === 'object' && Object.keys(v).every((c) => PLURAL.has(c));
    return v && typeof v === 'object' && !isPlural ? flat(v, `${p}${k}.`) : [[`${p}${k}`, v]];
  });
}

test('rename: no en value says "Drive mode" or uses "drive" as a noun; namespaces are drive/voices/vtools only', () => {
  const en = loadBundle('en');
  assert.deepEqual(Object.keys(en).filter((k) => k !== '$meta').sort(), ['drive', 'voices', 'vtools']);
  for (const [k, v] of flat(en)) {
    assert.doesNotMatch(String(v), /Drive mode/i, k);
    assert.doesNotMatch(String(v), /\bdrive\b/i, k);
  }
  assert.equal(en.drive.title, 'Voice chat');
  assert.equal(en.drive.end, 'Hang up');
  assert.equal(en.drive.ended, 'Voice chat ended.');
  assert.equal(en.drive.button, 'Voice chat');
  assert.equal(en.drive.button_aria, 'Voice chat (hands-free)');
});

test('rename: no locale keeps the old localised mode names (C-§E.3)', () => {
  const OLD = {
    de: /Fahrmodus|Fahrt|Fahrbildschirm|Fahreinstellung/, es: /conducción|trayecto/i, fr: /conduite|trajet/i,
    pt: /condução|viagem/i, ja: /ドライブ/, zh: /驾驶/, ar: /القيادة/,
  };
  const NEW = { de: 'Sprachchat', es: 'Chat de voz', fr: 'Chat vocal', pt: 'Chat de voz', ja: '音声チャット', zh: '语音聊天', ar: 'الدردشة الصوتية' };
  for (const [lang, re] of Object.entries(OLD)) {
    const b = loadBundle(lang);
    for (const [k, v] of flat(b)) assert.doesNotMatch(String(v), re, `${lang}:${k}`);
    assert.equal(b.drive.title, NEW[lang], lang);
  }
});

test('every literal key the client uses exists in all 8 bundles (dynamic families too)', () => {
  const langs = readdirSync(LOCALES).filter((n) => n.endsWith('.json')).map((n) => n.slice(0, -5));
  assert.equal(langs.length, 8);
  const used = new Set();
  for (const f of readdirSync(STATIC).filter((n) => n.endsWith('.js'))) {
    const src = readFileSync(join(STATIC, f), 'utf8');
    for (const m of src.matchAll(/'((?:drive|vtools|voices)\.[a-z0-9_]+)'/g)) used.add(m[1]);
  }
  for (const s of ['connecting', 'listening', 'hearing', 'transcribing', 'thinking', 'speaking', 'paused', 'offline', 'waiting', 'stopped', 'locked']) used.add(`drive.state_${s}`);
  for (const s of ['off', 'low', 'medium']) used.add(`drive.thinking_${s}`);
  for (const s of ['quick', 'normal', 'patient']) used.add(`drive.patience_${s}`);
  for (const s of ['short', 'normal', 'longer']) used.add(`drive.reply_${s}`);
  for (const s of ['off', 'sometimes', 'often']) used.add(`drive.acks_${s}`);
  for (const s of RP_MODES) used.add(`drive.rp_${s}`);
  for (const s of ['parakeet', 'moonshine']) used.add(`vtools.stt_${s}`);
  for (const s of ["auto", "chatterbox", "minimax"]) used.add(`drive.tts_${s}`);
  for (const lang of langs) {
    const keys = new Set(flat(loadBundle(lang)).map(([k]) => k));
    const missing = [...used].filter((k) => !keys.has(k));
    assert.deepEqual(missing, [], `${lang} is missing keys`);
  }
});

// -------------------------------------------------------- Settings → Voice ---

const ON_STATUS = () => ({
  enabled: true, switch: true, forced: null, missing: [],
  default_voice: 'p1', speed: 1, stock_voice: 'stock', tts: 'auto', smart_turn: true,
  profiles: [{ id: 'p1', name: 'Robin' }, { id: 'stock', name: 'Stock' }],
  builtin_voices: [{ id: 'af_heart', name: 'Heart' }],
  plugins: { cloning: { installed: true, ready: true } },
  rp_speech: 'dialogue_narrator', narrator_voice: '', expressive_tags: true, voice_turn_thinking: 'off',
  sessions: { open: 1, max: 3 }, power_hold: 'held', rt: { stt: 'parakeet' },
});

/** The pane's sections and drop-downs in order, each with its visible rows (`.ui-setting[id]`). */
function rowsOf(host) {
  return [...host.querySelectorAll(':scope > section.dev-group, :scope > details.settings-sub')].map((g) => ({
    id: g.id, rows: [...g.querySelectorAll('.ui-setting[id]')].filter((r) => !r.hidden && !r.closest('[hidden]')).map((r) => r.id),
  }));
}

/** Pick a value in a select and fire change. */
function pick(sel, v) { sel.value = v; sel.dispatchEvent(new Event('change')); }

test('Settings → Voice (1.7.0): intro, band, the Voice chat card, then the drop-downs in order, Status last', dom, () => withDom(async () => {
  const { shell } = fakeShell();
  const prev = bindShell(shell);
  try {
    localStorage.setItem('dispatch-drive', JSON.stringify({ v: 3, slowLink: 'phone' }));
    const host = document.createElement('div');
    document.body.append(host);
    const voices = [{ name: 'Alex', lang: 'en-US', localService: true, voiceURI: 'alex' }];
    mountDriveSettings(host, { admin: true, status: ON_STATUS(), cloning: true, bots: () => [], voices, android: false, setEnabled: async () => true });
    assert.equal(host.firstElementChild.id, 'drive-intro');
    assert.ok(host.firstElementChild.classList.contains('set-intro'));
    const band = host.children[1];
    assert.equal(band.id, 'drive-band');
    assert.ok(band.classList.contains('set-band'));
    assert.equal(band.dataset.state, 'ok');
    const groups = rowsOf(host);
    assert.deepEqual(groups.map((g) => g.id), ['drive-group-switch', 'drive-group-stt', 'drive-group-tts', 'drive-group-listening',
      'drive-group-voices', 'drive-group-characters', 'drive-group-models', 'drive-group-replies', 'drive-group-connection',
      'drive-group-device', 'drive-group-status']);
    const byId = Object.fromEntries(groups.map((g) => [g.id, g.rows]));
    assert.deepEqual(byId['drive-group-switch'], ['drive-switch', 'drive-input-mode', 'drive-default-voice', 'drive-speed', 'drive-mic',
      'drive-speaker', 'drive-mic-test-row']);
    assert.deepEqual(byId['drive-group-stt'].slice(0, 2), ['drive-stt-provider-row', 'drive-stt-engine-row']);
    assert.deepEqual(byId['drive-group-tts'].slice(0, 4), ['drive-tts-provider-row', 'drive-tts-engine-row', 'drive-rp', 'drive-narrator']);
    assert.deepEqual(byId['drive-group-listening'], ['drive-patience', 'drive-barge-in', 'drive-interrupt-sensitivity']);
    assert.deepEqual(byId['drive-group-voices'], ['drive-manage-voices']);
    assert.deepEqual(byId['drive-group-replies'], ['drive-reply-length', 'drive-follow-up', 'drive-reactions', 'drive-tones',
      'drive-thinking', 'drive-expressive', 'drive-show-timings']);
    assert.deepEqual(byId['drive-group-connection'], ['drive-slow', 'drive-phone-voice']);
    assert.deepEqual(byId['drive-group-device'], ['drive-screen-on', 'drive-captions', 'drive-hangup-quiet']);
    assert.deepEqual(byId['drive-group-status'], ['drive-engine', 'drive-sessions']);
    // Every drop-down is a closed `details.settings-sub` with a one-line hint; Status is read-only.
    for (const d of host.querySelectorAll(':scope > details.settings-sub')) {
      assert.equal(d.open, false, d.id);
      assert.ok(d.querySelector(':scope > summary .settings-sub-hint').textContent.length > 0, `${d.id} has a hint`);
    }
    assert.equal(host.querySelector('#drive-group-status').querySelectorAll('input, select, button').length, 0, 'Status is read-only');
    assert.match(host.querySelector('#drive-sessions').textContent, /1 of 3 open/);
    // The section hint says the engines are English-only (H3); titles carry no numbering.
    assert.match(host.querySelector('#drive-group-switch > .dev-group-hint').textContent, /English only/);
    assert.equal(host.querySelector('#drive-group-switch > .dev-group-title').textContent, 'Voice chat');
    for (const s of host.querySelectorAll('summary > span:first-child')) assert.doesNotMatch(s.textContent, /^\d\./);
    // One rendering per control: switches, standard selects, no segmented groups, no legacy look.
    assert.equal(host.querySelectorAll('.drive-seg, .dev-switch, .lang-select, .dev-row').length, 0);
    for (const sel of host.querySelectorAll('select')) assert.ok(sel.classList.contains('ui-select'), sel.id);
    for (const cb of host.querySelectorAll('input[type="checkbox"]')) assert.equal(cb.getAttribute('role'), 'switch', cb.id);
    for (const c of host.querySelectorAll('.ui-settings')) assert.ok(c.querySelectorAll('.btn-primary').length <= 1);
    assert.doesNotMatch(host.textContent, /\bDrive\b/);
  } finally { bindShell(prev); }
}));

test('Settings → Voice: device rows save to the blob and change what start sends', dom, () => withDom(async () => {
  const { shell } = fakeShell();
  const prev = bindShell(shell);
  try {
    const host = document.createElement('div');
    document.body.append(host);
    mountDriveSettings(host, { admin: true, status: ON_STATUS(), bots: () => [], voices: [], android: false });
    pick(host.querySelector('#drive-reactions select'), 'often');
    let s = JSON.parse(localStorage.getItem('dispatch-drive'));
    assert.equal(s.reactions, 'often');
    let f = startPayload(s);
    assert.equal(f.acks, 'often');
    assert.equal(f.rt.backchannels, true);
    pick(host.querySelector('#drive-reactions select'), 'off');
    f = startPayload(JSON.parse(localStorage.getItem('dispatch-drive')));
    assert.equal(f.acks, 'off');
    assert.equal(f.rt.backchannels, false);
    pick(host.querySelector('#drive-hangup-quiet select'), '30');
    assert.equal(JSON.parse(localStorage.getItem('dispatch-drive')).hangupQuietMin, 30);
    pick(host.querySelector('#drive-hangup-quiet select'), '0');
    assert.equal(JSON.parse(localStorage.getItem('dispatch-drive')).hangupQuietMin, 0);
    const cap = host.querySelector('#drive-captions input');
    cap.checked = false; cap.dispatchEvent(new Event('change'));
    assert.equal(startPayload(JSON.parse(localStorage.getItem('dispatch-drive'))).rt.partials, false, 'captions carry the partials');
  } finally { bindShell(prev); }
}));

test('Settings → Voice: the Phone voice row follows the slow-link choice; Android shows the hint, not a picker', dom, () => withDom(async () => {
  const { shell } = fakeShell();
  const prev = bindShell(shell);
  try {
    const host = document.createElement('div');
    document.body.append(host);
    const desk = [{ name: 'Alex', lang: 'en-US', localService: true, voiceURI: 'alex' }];
    mountDriveSettings(host, { admin: true, status: ON_STATUS(), bots: () => [], voices: desk, android: false });
    assert.ok(host.querySelector('#drive-phone-voice select'), 'desktop: a picker');
    assert.equal(host.querySelector('#drive-phone-voice select option[value="alex"]').textContent,
      'Alex — English (United States)', 'no nested parentheses (review-T7b L2)');
    pick(host.querySelector('#drive-slow select'), 'wait');
    assert.equal(host.querySelector('#drive-phone-voice'), null, 'Wait: no phone voice row');
    pick(host.querySelector('#drive-slow select'), 'always_phone');
    assert.ok(host.querySelector('#drive-phone-voice'));
    assert.match(host.querySelector('#drive-slow').textContent, /Fastest replies/);
    pick(host.querySelector('#drive-phone-voice select'), 'alex');
    assert.equal(JSON.parse(localStorage.getItem('dispatch-drive')).phoneVoice, 'alex');

    const host2 = document.createElement('div');
    document.body.append(host2);
    localStorage.setItem('dispatch-drive', JSON.stringify({ v: 3, slowLink: 'phone' }));
    mountDriveSettings(host2, { admin: true, status: ON_STATUS(), bots: () => [], voices: [{ name: 'English', lang: 'en_US', localService: true, voiceURI: 'x' }], android: true });
    const pr = host2.querySelector('#drive-phone-voice');
    assert.equal(pr.querySelector('select'), null, 'Android: no picker');
    assert.match(pr.textContent, /Text-to-speech output/);

    const host3 = document.createElement('div');
    document.body.append(host3);
    mountDriveSettings(host3, { admin: true, status: ON_STATUS(), bots: () => [], voices: [], android: false });
    assert.match(host3.querySelector('#drive-phone-voice').textContent, /no offline voice/);
  } finally { bindShell(prev); }
}));

test('Settings → Voice: the narrator row shows only for "dialogue + narrator"; role-play saves to the server', dom, async () => {
  const fetch = fakeFetch({ 'PATCH /api/voice/settings': (req) => req.body });
  await withDom(async () => {
    const { shell } = fakeShell();
    const prev = bindShell(shell);
    try {
      const host = document.createElement('div');
      document.body.append(host);
      mountDriveSettings(host, { admin: true, status: { ...ON_STATUS(), rp_speech: 'all' }, bots: () => [], voices: [] });
      assert.equal(host.querySelector('#drive-narrator').hidden, true);
      const rp = host.querySelector('#drive-rp select');
      rp.value = 'dialogue_narrator'; rp.dispatchEvent(new Event('change'));
      await settle();
      assert.deepEqual(fetch.calls.at(-1), { method: 'PATCH', path: '/api/voice/settings', search: '', body: { rp_speech: 'dialogue_narrator' } });
      assert.equal(host.querySelector('#drive-narrator').hidden, false);
    } finally { bindShell(prev); }
  }, { fetch });
});

test('Settings → Voice: off shows the switch card; setup lists what is missing with the commands; failure offers Try again', dom, () => withDom(async () => {
  const { shell } = fakeShell();
  const prev = bindShell(shell);
  try {
    const host = document.createElement('div');
    document.body.append(host);
    mountDriveSettings(host, { admin: true, status: { enabled: false, switch: false, missing: [] } });
    assert.deepEqual(rowsOf(host).map((g) => g.id), ['drive-group-switch']);
    assert.ok(host.querySelector('#drive-switch-input'));
    assert.equal(host.querySelector('#drive-band').dataset.state, 'info');
    mountDriveSettings(host, { admin: true, status: { enabled: false, switch: true, missing: ['model parakeet-tdt-0.6b-v2'] } });
    assert.match(host.querySelector('#drive-setup').textContent, /fetch-models/);
    assert.equal(host.querySelector('#drive-band').dataset.state, 'warn');
    host.querySelector('#drive-band-go').click();
    assert.equal(host.querySelector('#drive-group-models').open, true, 'the band opens the drop-down with the fix');
    mountDriveSettings(host, { admin: true, status: { forced: 'off' } });
    const sw = host.querySelector('#drive-switch-input');
    assert.equal(sw.disabled, true, 'forced: the switch is shown, locked');
    assert.match(host.querySelector('#drive-switch .ui-setting__label').textContent, /Set by environment \(DISPATCH_VOICE\)/);
    let retried = 0;
    mountDriveSettings(host, { admin: true, status: null, retry: () => { retried += 1; } });
    assert.equal(host.querySelector('#drive-status-failed').dataset.state, 'bad');
    host.querySelector('#drive-status-retry').click();
    assert.equal(retried, 1);
    mountDriveSettings(host, { admin: true, status: null, loading: true });
    assert.ok(host.querySelector('.vtool-loading'));
  } finally { bindShell(prev); }
}));

// ----------------------------------------------------------- quick sheet ---

test('quick sheet: "{bot}\'s voice" PUTs this bot in the full roster (order kept), never the server default', dom, async () => {
  const roster = [{ id: 'a', name: 'A', voice: '' }, { id: 'nova', name: 'Nova', voice: '' }, { id: 'c', name: 'C', voice: 'p1' }];
  const fetch = fakeFetch({
    'GET /api/bots/all': { bots: roster },
    'PUT /api/bots/order': (req) => ({ bots: roster.map((b) => ({ ...b, voice: b.id === 'nova' ? 'p1' : b.voice })) }),
  });
  await withDom(async () => {
    const { shell } = fakeShell();
    const prev = bindShell(shell);
    try {
      const bot = { id: 'nova', name: 'Nova', voice: '' };
      const sheet = buildQuickSheet({ status: ON_STATUS(), bot, voices: [], android: false, lang: 'en', notify: () => {} });
      document.body.append(sheet);
      assert.match(sheet.textContent, /Nova’s voice/);
      const sel = sheet.querySelector('#drive-sheet-voice');
      sel.value = 'p1'; sel.dispatchEvent(new Event('change'));
      await settle(10);
      const put = fetch.calls.find((c) => c.method === 'PUT');
      assert.ok(put, 'PUT /api/bots/order');
      assert.deepEqual(put.body, { bots: [{ id: 'a', order: 0 }, { id: 'nova', order: 1, voice: 'p1' }, { id: 'c', order: 2 }] });
      assert.equal(fetch.calls.some((c) => c.path === '/api/voice/settings'), false, 'the server default is untouched');
      assert.equal(bot.voice, 'p1');
      // Six road rows (Type instead of talking since 1.2.0) + the voice row + All settings.
      assert.equal(sheet.querySelectorAll('.dev-group-body > .dev-row').length, 9);   // 1.5.0: + Interrupt sensitivity
      assert.ok(sheet.querySelector('#drive-sheet-typed input.dev-switch'));
      assert.ok(sheet.querySelector('#drive-sheet-all'));
    } finally { bindShell(prev); }
  }, { fetch });
});

test('quick sheet on a locked device (1.3.3): device settings only — no bot voice, no All settings', dom, () => withDom(async () => {
  const { shell } = fakeShell({ locked: true });
  const prev = bindShell(shell);
  try {
    const bot = { id: 'alpha', name: 'Alpha', voice: '', safe: true };
    const sheet = buildQuickSheet({ status: ON_STATUS(), bot, voices: [], android: false, lang: 'en',
      locked: true, onAllSettings: () => {} });
    assert.equal(sheet.querySelector('#drive-sheet-voice'), null, 'the bot voice writes server state');
    assert.equal(sheet.querySelector('#drive-sheet-all'), null, 'Settings are unlocked-only');
    assert.ok(sheet.querySelector('#drive-sheet-typed input.dev-switch'));
    assert.ok(sheet.querySelector('#drive-sheet-interrupt'), 'a device setting, like Pause before replying (1.5.0)');
    assert.equal(sheet.querySelectorAll('.dev-group-body > .dev-row').length, 7);
  } finally { bindShell(prev); }
}));

test('quick sheet for a Member (DisPatch 3.0): no bot voice row (character editing), All settings stays', dom, () => withDom(async () => {
  const { shell } = fakeShell({ perms: ['use_voice'] });
  const prev = bindShell(shell);
  try {
    const bot = { id: 'nova', name: 'Nova', voice: '' };
    const sheet = buildQuickSheet({ status: ON_STATUS(), bot, voices: [], android: false, lang: 'en',
      canSetBotVoice: false, onAllSettings: () => {} });
    assert.equal(sheet.querySelector('#drive-sheet-voice'), null);
    assert.ok(sheet.querySelector('#drive-sheet-all'), 'a Member has Settings -> Voice');
    assert.ok(sheet.querySelector('#drive-sheet-interrupt'));
  } finally { bindShell(prev); }
}));

test('mountDriveSettings for a Member (admin: false): voice off says so, nothing to switch', dom, () => withDom(async () => {
  const { shell } = fakeShell({ perms: ['use_voice'] });
  const prev = bindShell(shell);
  try {
    const host = document.createElement('div');
    mountDriveSettings(host, { status: { ...ON_STATUS(), enabled: false, switch: false }, admin: false });
    assert.ok(host.querySelector('#drive-band'));
    assert.match(host.textContent, /An Admin can turn it on/);
    assert.equal(host.querySelector('#drive-switch-input'), null);
    assert.equal(host.querySelector('#drive-patience'), null, 'no device rows while voice is off');
  } finally { bindShell(prev); }
}));

test('mountDriveSettings for a Member with voice on: the same anatomy, device settings only', dom, () => withDom(async () => {
  const { shell } = fakeShell({ perms: ['use_voice'] });
  const prev = bindShell(shell);
  try {
    const host = document.createElement('div');
    mountDriveSettings(host, { status: ON_STATUS(), admin: false, voices: [], android: false });
    assert.deepEqual(rowsOf(host).map((g) => g.id), ['drive-group-switch', 'drive-group-listening', 'drive-group-replies',
      'drive-group-connection', 'drive-group-device']);
    assert.deepEqual(rowsOf(host)[0].rows, ['drive-input-mode', 'drive-mic', 'drive-speaker', 'drive-mic-test-row']);
    for (const id of ['drive-switch', 'drive-default-voice', 'drive-thinking', 'drive-expressive', 'drive-group-stt', 'drive-group-status']) {
      assert.equal(host.querySelector(`#${id}`), null, `${id}: Admin only`);
    }
  } finally { bindShell(prev); }
}));

test('speaker row: greyed by the setSinkId capability, never by the window width', dom, () => withDom(async () => {
  const { shell } = fakeShell({ perms: ['use_voice'] });
  const prev = bindShell({ ...shell, isMobile: () => true });   // a narrow window: must not decide it
  const prevAC = globalThis.AudioContext;
  try {
    const mount = () => {
      const host = document.createElement('div');
      mountDriveSettings(host, { status: ON_STATUS(), admin: false, voices: [], android: false });
      return host.querySelector('#drive-speaker');
    };
    globalThis.AudioContext = class {};           // no setSinkId
    let r = mount();
    assert.ok(r.classList.contains('drive-greyed'));
    assert.ok(r.querySelector('select').disabled);
    globalThis.AudioContext = class { setSinkId() {} };
    r = mount();
    assert.equal(r.classList.contains('drive-greyed'), false, 'setSinkId present: the speaker can be chosen');
    assert.equal(r.querySelector('select').disabled, false);
    await settle(5);
  } finally { globalThis.AudioContext = prevAC; bindShell(prev); }
}));

test('quick sheet: "Phone voice" is offered only when this device has one', dom, () => withDom(async () => {
  const { shell } = fakeShell();
  const prev = bindShell(shell);
  try {
    const vals = (sheet) => [...sheet.querySelectorAll('#drive-sheet-slow .drive-seg-btn')].map((b) => b.dataset.value);
    const none = buildQuickSheet({ status: ON_STATUS(), bot: null, voices: [], android: false, lang: 'en' });
    assert.deepEqual(vals(none), ['wait', 'text']);
    const some = buildQuickSheet({ status: ON_STATUS(), bot: null, voices: [{ name: 'A', lang: 'en-US', localService: true, voiceURI: 'a' }], android: false, lang: 'en' });
    assert.deepEqual(vals(some), ['phone', 'wait', 'text']);
  } finally { bindShell(prev); }
}));

test('setBotVoice refuses an unknown bot', async () => {
  const saved = globalThis.fetch;
  globalThis.fetch = fakeFetch({ 'GET /api/bots/all': { bots: [{ id: 'a' }] } });
  try { await assert.rejects(setBotVoice('zz', 'p1')); } finally { globalThis.fetch = saved; }
});

// ------------------------------------------------- Bots pill and characters ---

test('Bots pill (1.6.0): shows the voice and is a link to Voices per character; no popover', dom, () => withDom(async () => {
  const { shell } = fakeShell();
  const prev = bindShell(shell);
  try {
    const opened = [];
    const pill = botVoicePill({ id: 'atlas', name: 'Atlas', voice: 'p1', voice_rp: '' }, ON_STATUS(), () => {},
      { openCharacter: (id) => opened.push(id) });
    document.body.append(pill);
    const btn = pill.querySelector('.bm-voice-pill');
    assert.match(btn.textContent, /Robin/);
    assert.equal(btn.hasAttribute('aria-haspopup'), false);
    assert.equal(btn.hasAttribute('aria-expanded'), false);
    btn.click();
    assert.deepEqual(opened, ['atlas']);
    assert.equal(pill.querySelector('.bm-voice-pop'), null, 'nothing opens in place');
    const unset = botVoicePill({ id: 'b', name: 'B', voice: '', voice_rp: '' }, ON_STATUS(), () => {});
    assert.equal(unset.querySelector('.bm-voice-pill').classList.contains('on'), false);
    unset.querySelector('.bm-voice-pill').click();   // no handler: harmless
  } finally { bindShell(prev); }
}));

const CHAR_BOTS = () => [{ id: 'atlas', name: 'Atlas', voice: '', voice_rp: '', visible: true }];

test('Voices per character (older host): voice and role-play text through the roster route, the flags to voice.yaml', dom, async () => {
  const roster = [{ id: 'atlas', name: 'Atlas', voice: '', voice_rp: '' }, { id: 'zed', name: 'Zed', voice: 'p1', voice_rp: '' }];
  const fetch = fakeFetch({
    'PATCH /api/voice/settings': (req) => req.body,
    'GET /api/bots/all': { bots: roster },
    'PUT /api/bots/order': (req) => ({ bots: req.body.bots }),
  });
  await withDom(async () => {
    const { shell } = fakeShell();
    const prev = bindShell(shell);
    try {
      const host = document.createElement('div');
      document.body.append(host);
      const st = { ...ON_STATUS(), bots: { atlas: { backchannel: false, follow_up: true } } };
      mountDriveSettings(host, { admin: true, status: st, bots: () => CHAR_BOTS(), voices: [], android: false, setRoster: () => {} });
      const card = host.querySelector('#drive-char-atlas');
      assert.ok(card, 'one drop-down per character');
      assert.ok(card.classList.contains('set-more'));
      assert.equal(host.querySelector('#drive-group-characters').contains(card), true);
      pick(card.querySelector('#drive-char-atlas-voice select'), 'p1');
      await settle();
      let put = fetch.calls.find((c) => c.method === 'PUT');
      assert.deepEqual(put.body.bots, [{ id: 'atlas', order: 0, voice: 'p1' }, { id: 'zed', order: 1 }]);
      pick(card.querySelector('#drive-char-atlas-rp select'), 'skip_actions');
      await settle();
      put = fetch.calls.filter((c) => c.method === 'PUT')[1];
      assert.deepEqual(put.body.bots[0], { id: 'atlas', order: 0, voice_rp: 'skip_actions' });
      const bc = card.querySelector('#drive-char-atlas-bc input[role="switch"]');
      bc.checked = true; bc.dispatchEvent(new Event('change'));
      await settle();
      assert.deepEqual(fetch.calls.find((c) => c.method === 'PATCH').body, { bots: { atlas: { backchannel: true } } });
    } finally { bindShell(prev); }
  }, { fetch });
});

test('Voices per character: with the per-character route only that character is sent (no roster rewrite)', dom, async () => {
  const fetch = fakeFetch({ 'PATCH /api/characters/atlas': (req) => ({ id: 'atlas', ...req.body }) });
  await withDom(async () => {
    const { shell } = fakeShell();
    const prev = bindShell(shell);
    try {
      const host = document.createElement('div');
      document.body.append(host);
      const patched = [];
      mountDriveSettings(host, { admin: true, status: ON_STATUS(), bots: () => CHAR_BOTS(), voices: [], android: false, characterRoute: true,
        patchBot: (id, f) => patched.push([id, f]) });
      pick(host.querySelector('#drive-char-atlas-voice select'), 'p1');
      await settle();
      assert.deepEqual(fetch.calls.map((c) => `${c.method} ${c.path}`), ['PATCH /api/characters/atlas']);
      assert.deepEqual(fetch.calls[0].body, { voice: 'p1' });
      assert.deepEqual(patched, [['atlas', { voice: 'p1' }]]);
    } finally { bindShell(prev); }
  }, { fetch });
});

test('Voices per character: on a host with the character slot it is one line and a link to Characters', dom, () => withDom(async () => {
  const { shell } = fakeShell();
  const prev = bindShell(shell);
  try {
    const host = document.createElement('div');
    let opened = 0;
    mountDriveSettings(host, { admin: true, status: ON_STATUS(), bots: () => CHAR_BOTS(), voices: [], android: false, characterSlot: true,
      openCharacters: () => { opened += 1; } });
    const g = host.querySelector('#drive-group-characters');
    assert.equal(g.querySelector('#drive-char-atlas'), null);
    assert.deepEqual([...g.querySelectorAll('.ui-setting[id]')].map((r) => r.id), ['drive-characters-moved']);
    g.querySelector('#drive-open-characters').click();
    assert.equal(opened, 1);
  } finally { bindShell(prev); }
}));

test('Voices per character: "Voice on locked devices" starts on Same as standard, saves at once, and clears with ""', dom, async () => {
  const fetch = fakeFetch({ 'PATCH /api/voice/settings': (req) => req.body });
  await withDom(async () => {
    const { shell } = fakeShell();
    const prev = bindShell(shell);
    try {
      const host = document.createElement('div');
      document.body.append(host);
      const st = { ...ON_STATUS(), bots: { atlas: { backchannel: false, follow_up: true } } };
      mountDriveSettings(host, { admin: true, status: st, bots: () => CHAR_BOTS(), voices: [], android: false });
      const row = host.querySelector('#drive-char-atlas-locked');
      const sel = row.querySelector('select');
      assert.ok(sel, 'the picker is in the character card');
      assert.equal(sel.value, '', 'default: Same as standard');
      assert.equal(sel.options[0].value, '');
      assert.equal(sel.options[0].textContent, EN_LOCKED_SAME);
      assert.ok(sel.options.length > 2, 'then the normal voice list');
      assert.ok(row.querySelector('.drive-preview'), 'with a preview button');
      sel.value = 'p1'; sel.dispatchEvent(new Event('change'));
      await settle();
      assert.deepEqual(fetch.calls[0].body, { bots: { atlas: { locked_voice: 'p1' } } });
      sel.value = ''; sel.dispatchEvent(new Event('change'));
      await settle();
      assert.deepEqual(fetch.calls[1].body, { bots: { atlas: { locked_voice: '' } } });
    } finally { bindShell(prev); }
  }, { fetch });
});

test('Voices per character: a saved locked voice is shown selected; focusCharacter opens the card', dom, () => withDom(async () => {
  const { shell } = fakeShell();
  const prev = bindShell(shell);
  try {
    const host = document.createElement('div');
    document.body.append(host);
    const st = { ...ON_STATUS(), bots: { atlas: { locked_voice: 'p1' } } };
    mountDriveSettings(host, { admin: true, status: st, bots: () => CHAR_BOTS(), voices: [], android: false });
    assert.equal(host.querySelector('#drive-char-atlas-locked select').value, 'p1');
    const card = host.querySelector('#drive-char-atlas');
    assert.equal(card.open, false);
    assert.equal(focusCharacter(host, 'atlas'), true);
    assert.equal(card.open, true, 'the pill lands on an open card');
    assert.equal(focusCharacter(host, 'nobody'), false);
  } finally { bindShell(prev); }
}));

// ------------------------------------------------------ review fixes ---

const EN = loadBundle('en');
const EN_LOCKED_SAME = 'Same as standard';

test('Settings → Voice: Follow-up is three-state — the bot\'s default, On, Off (review L4)', dom, () => withDom(async () => {
  const { shell } = fakeShell();
  const prev = bindShell(shell);
  try {
    const host = document.createElement('div');
    document.body.append(host);
    mountDriveSettings(host, { admin: true, status: ON_STATUS(), bots: () => [], voices: [] });
    const sel = host.querySelector('#drive-follow-up select');
    assert.deepEqual([...sel.options].map((o) => o.textContent),
      [EN.drive.follow_up_bot, EN.drive.follow_up_on, EN.drive.follow_up_off]);
    assert.equal(sel.value, 'bot', 'a fresh device follows the bot');
    pick(sel, 'off');
    assert.equal(JSON.parse(localStorage.getItem('dispatch-drive')).followUp, false);
    assert.equal(startPayload(JSON.parse(localStorage.getItem('dispatch-drive'))).follow_up, false);
    pick(sel, 'bot');
    assert.equal(JSON.parse(localStorage.getItem('dispatch-drive')).followUp, null, 'back to the bot\'s default');
    assert.equal('follow_up' in startPayload(JSON.parse(localStorage.getItem('dispatch-drive'))), false);
    assert.equal(followUpValue(true), 'on');
    assert.equal(followUpValue(undefined), 'bot');
  } finally { bindShell(prev); }
}));

test('Settings → Voice: a save merges only what was sent into the status (deep), then asks for a re-read (review L3)', dom, async () => {
  // The real PATCH answers with the settings view, not the status shape.
  const fetch = fakeFetch({ 'PATCH /api/voice/settings': () => ({ enabled: true, rt: { power_hold: 'performance' }, opus: 'auto', rp_speech: 'dialogue_narrator' }) });
  await withDom(async () => {
    const { shell } = fakeShell();
    const prev = bindShell(shell);
    try {
      const host = document.createElement('div');
      document.body.append(host);
      const st = { ...ON_STATUS(), rp_speech: 'all', opus: true, rt: { stt: 'parakeet', decoder_prompt_s: 6 } };
      let saved = 0;
      mountDriveSettings(host, { admin: true, status: st, bots: () => [], voices: [], saved: () => { saved += 1; } });
      const rp = host.querySelector('#drive-rp select');
      rp.value = 'dialogue_narrator'; rp.dispatchEvent(new Event('change'));
      await settle();
      assert.equal(st.rp_speech, 'dialogue_narrator');
      assert.equal(st.opus, true, 'the settings-view opus did not overwrite the status one');
      assert.deepEqual(st.rt, { stt: 'parakeet', decoder_prompt_s: 6 });
      assert.equal(saved, 1);
    } finally { bindShell(prev); }
  }, { fetch });
  const t = { rt: { stt: 'parakeet', decoder_prompt_s: 6 }, a: 1 };
  mergeInto(t, { rt: { stt_engine: 'moonshine' }, b: [1], __proto__: { x: 1 } });
  assert.deepEqual(t, { rt: { stt: 'parakeet', decoder_prompt_s: 6, stt_engine: 'moonshine' }, a: 1, b: [1] });
});

test('save errors name the server\'s reason for a refusal, cut to length (review L7)', dom, () => withDom(async () => {
  const { shell } = fakeShell();
  const prev = bindShell(shell);
  try {
    const err = (status, message) => Object.assign(new Error(message), { status });
    assert.equal(saveErrorText(err(422, 'Unknown setting: rp_speech')), `${EN.drive.err_save} (Unknown setting: rp_speech)`);
    assert.equal(saveErrorText(err(500, 'boom')), EN.drive.err_save, 'a crash is not explained');
    assert.equal(saveErrorText(err(422, '422')), EN.drive.err_save);
    assert.equal(saveErrorText(null), EN.drive.err_save);
    assert.ok(saveErrorText(err(400, 'x'.repeat(500))).length < EN.drive.err_save.length + 150);
  } finally { bindShell(prev); }
}));

test('phone voice labels spell the region out: "English (United States)" (SPEC §5.4)', async () => {
  const { langLabel } = await import('../../src/dispatch_voice/static/drive-settings.js');
  assert.equal(langLabel('en_US', 'en'), 'English (United States)');
  assert.equal(langLabel('en-GB', 'en'), 'English (United Kingdom)');
});

// ------------------------------------------------ final-review fixes ---

test('engine line: short sentences, a named engine, no middle dots (FR-ux L6)', () => {
  const line = engineLine({ tts: 'auto', stock_voice: 's', smart_turn: true, rt: { stt: 'parakeet' } });
  assert.doesNotMatch(line, /·/);
  assert.match(line, /drive\.engine_turn_on drive\.engine_stt/);
});

test('Settings → Voice: every control is named and described by its hint; server-wide rows say so (FR-ux L7, L8)', dom, () => withDom(async () => {
  const { shell } = fakeShell();
  const prev = bindShell(shell);
  try {
    const host = document.createElement('div');
    document.body.append(host);
    mountDriveSettings(host, { admin: true, status: ON_STATUS(), cloning: true, bots: () => [], voices: [], android: false, setEnabled: async () => true });
    const controls = [...host.querySelectorAll('.ui-setting__control > input, .ui-setting__control > select')];
    assert.ok(controls.length >= 15);
    for (const c of controls) {
      const row = c.closest('.ui-setting');
      assert.ok(c.getAttribute('aria-label') || row.querySelector(`label[for="${c.id}"]`), `${row.id}: named`);
      const hint = row.querySelector(':scope > .ui-setting__text > .ui-setting__desc');
      if (!hint || c !== row.querySelector('.ui-setting__control > :is(input, select)')) continue;
      assert.equal(c.getAttribute('aria-describedby'), hint.id, `${row.id}: described by its hint`);
    }
    const EN = loadBundle('en');
    assert.match(host.querySelector('#drive-thinking .ui-setting__desc').textContent, new RegExp(EN.drive.group_server_hint));
    assert.equal(host.querySelector('#drive-group-tts > summary .settings-sub-hint').textContent, EN.drive.group_tts_hint);
  } finally { bindShell(prev); }
}));

test('quick sheet: without a phone voice the slow-link row shows what will really happen (FR-ux L4)', dom, () => withDom(async () => {
  const { shell } = fakeShell();
  const prev = bindShell(shell);
  try {
    const chosen = (sheet) => sheet.querySelector('#drive-sheet-slow .drive-seg-btn[aria-checked="true"]').dataset.value;
    for (const stored of ['phone', 'always_phone', 'text']) {
      localStorage.setItem('dispatch-drive', JSON.stringify({ v: 3, slowLink: stored }));
      const sheet = buildQuickSheet({ status: ON_STATUS(), bot: null, voices: [], android: false, lang: 'en' });
      assert.equal(chosen(sheet), 'text', `${stored} with no phone voice routes to text`);
      const note = [...sheet.querySelectorAll('#drive-sheet-slow .dev-row-hint')].map((n) => n.textContent);
      assert.equal(note.includes(loadBundle('en').drive.link_no_phone_voice), stored !== 'text');
    }
    localStorage.setItem('dispatch-drive', JSON.stringify({ v: 3, slowLink: 'wait' }));
    assert.equal(chosen(buildQuickSheet({ status: ON_STATUS(), bot: null, voices: [], android: false, lang: 'en' })), 'wait');
  } finally { bindShell(prev); }
}));

// ------------------------------------------------- DisPatch 4.0 wording ---

const ROSTER_40 = () => [{ id: 'nova', name: 'Nova', voice: '', voice_rp: '', visible: true },
  { id: 'echo', name: 'Echo', voice: 'p1', voice_rp: '', visible: true }];

test('Settings → Voice wording: no 3.x places (Bots tab, Owner, locked devices) on any host', dom, () => withDom(async () => {
  const { shell } = fakeShell();
  const prev = bindShell(shell);
  try {
    for (const host_profiles of [false, true]) {
      const host = document.createElement('div');
      document.body.append(host);
      mountDriveSettings(host, { admin: true, status: { ...ON_STATUS(), host_profiles }, bots: () => ROSTER_40(), voices: [], android: false });
      const hint = host.querySelector('#drive-default-voice .ui-setting__desc').textContent;
      assert.match(hint, /Used by Nova/);
      assert.doesNotMatch(host.textContent, /Bots tab/, `host_profiles=${host_profiles}`);
      assert.match(hint, /Voices per character/);
      if (host_profiles) {
        assert.match(hint, /Settings → Characters/);
        assert.match(hint, /My bots/);
        assert.equal(host.querySelector('#drive-char-nova-locked'), null, '4.0 has no locked devices: no locked-voice picker');
        assert.doesNotMatch(host.textContent, /locked devices/i);
      } else {
        assert.ok(host.querySelector('#drive-char-nova-locked'), 'an older host keeps the locked-voice picker');
      }
      host.remove();
    }
    const none = document.createElement('div');
    mountDriveSettings(none, { admin: true, status: { ...ON_STATUS(), host_profiles: true },
      bots: () => [{ id: 'echo', name: 'Echo', voice: 'p1', voice_rp: '', visible: true }], voices: [], android: false });
    const h2 = none.querySelector('#drive-default-voice .ui-setting__desc').textContent;
    assert.match(h2, /Not in use right now/);
    assert.doesNotMatch(h2, /Bots tab/);
    assert.match(h2, /Settings → Characters/);
    const slot = document.createElement('div');
    mountDriveSettings(slot, { admin: true, status: ON_STATUS(), bots: () => ROSTER_40(), voices: [], android: false, characterSlot: true });
    assert.match(slot.querySelector('#drive-default-voice .ui-setting__desc').textContent, /Used by Nova\. .*Settings → Characters\./);
  } finally { bindShell(prev); }
}));

test('Settings → Voice for a non-Admin: "an Admin", no Owner role; on 4.0 it says where your own bots\' voices are', dom, () => withDom(async () => {
  const { shell } = fakeShell({ perms: ['use_voice'] });
  const prev = bindShell(shell);
  try {
    for (const host_profiles of [false, true]) {
      const host = document.createElement('div');
      mountDriveSettings(host, { status: { ...ON_STATUS(), enabled: false, switch: false, host_profiles }, admin: false });
      assert.doesNotMatch(host.textContent, /Owner/);
      assert.match(host.textContent, /An Admin can turn it on/);
      assert.equal(/My bots/.test(host.textContent), host_profiles);
    }
  } finally { bindShell(prev); }
}));

// --------------------------------------- per-character route and Details row ---

test('setBotVoice with the per-character route sends that character only', async () => {
  const saved = globalThis.fetch;
  globalThis.fetch = fakeFetch({ 'PATCH /api/characters/nova': (req) => req.body });
  try {
    assert.deepEqual(await setBotVoice('nova', 'p1', { characterRoute: true }), []);
    assert.deepEqual(globalThis.fetch.calls.map((c) => [c.method, c.path, c.body]), [['PATCH', '/api/characters/nova', { voice: 'p1' }]]);
  } finally { globalThis.fetch = saved; }
});

test('characterDetailsRow: greyed with the reason while voice is off; role-play goes through onChange', dom, () => withDom(async () => {
  const { shell } = fakeShell();
  const prev = bindShell(shell);
  try {
    const { characterDetailsRow } = await import('../../src/dispatch_voice/static/drive-settings.js');
    const off = characterDetailsRow({ id: 'atlas', name: 'Atlas', voice: '' }, ON_STATUS(), async () => {}, { voiceOn: false });
    assert.equal(off.querySelector('#drive-detail-atlas-voice').disabled, true);
    assert.match(off.querySelector('.ui-setting__label .drive-reason').textContent, /Voice chat is off/);
    const sent = [];
    const on = characterDetailsRow({ id: 'atlas', name: 'Atlas', voice: '', voice_rp: '' }, ON_STATUS(), async (p) => { sent.push(p); });
    document.body.append(on);
    const rp = on.querySelector('#drive-detail-atlas-rp');
    rp.value = 'dialogue'; rp.dispatchEvent(new Event('change'));
    await settle();
    assert.deepEqual(sent, [{ voice_rp: 'dialogue' }]);
    const failing = characterDetailsRow({ id: 'atlas', name: 'Atlas', voice: '' }, ON_STATUS(), async () => { throw Object.assign(new Error('x'), { status: 500 }); });
    const v = failing.querySelector('#drive-detail-atlas-voice');
    v.value = 'p1'; v.dispatchEvent(new Event('change'));
    await settle();
    assert.equal(v.value, '', 'a refused save puts the old value back');
    assert.ok(failing.querySelector('.ui-error'), 'and says so on the row');
  } finally { bindShell(prev); }
}));

test('the intro sits flush on a host with the Settings builders (its pane has the gutter), not on an older one', dom, () => withDom(async () => {
  const { fallbackKit, BUILDERS } = await import('../../src/dispatch_voice/static/ui-kit.js');
  const { shell } = fakeShell();
  const intro = (sh) => {
    const prev = bindShell(sh);
    try {
      const host = document.createElement('div');
      mountDriveSettings(host, { admin: true, status: ON_STATUS(), bots: () => [], voices: [], android: false });
      return host.querySelector('#drive-intro');
    } finally { bindShell(prev); }
  };
  assert.equal(intro(shell).classList.contains('drive-intro-flush'), false, 'older host: the intro keeps its own gutter');
  const ui = Object.fromEntries(BUILDERS.map((b) => [b, fallbackKit[b]]));
  assert.equal(intro({ ...shell, ui }).classList.contains('drive-intro-flush'), true);
  await settle(5);
}));
