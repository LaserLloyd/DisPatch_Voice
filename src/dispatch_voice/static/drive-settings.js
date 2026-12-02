// Voice chat settings: what can be changed, and where it is stored.
// Owner: track T7. Contracts: C-§E.2 (`drive-settings.js`), C-§F.3 (the
// device blob and its migration), C-§C.3 (`start`), SPEC §7.1–§7.3.
//
// Three scopes, kept apart on purpose (docs/voice-chat/client.md, "Settings"):
//   device  one JSON blob in localStorage (`dispatch-drive`), sent to the
//           server on every WS `start` frame and re-sent when it changes;
//   server  the install's voice settings (the switch, voices, role-play
//           text, thinking), GET/PATCH /api/voice/settings — unlocked tier
//           only, like every /api/voice route;
//   bot     `bots[].voice` and `bots[].voice_rp` (DisPatch stores them, the
//           add-on validates), and the per-bot conversation defaults in
//           voice.yaml `bots.<id>` (backchannel opt-in, follow-up default).
//
// The pure half (load/migrate/normalise, the start payload, voice labels,
// setup steps) is exported for tests/js/settings.test.js. The DOM half builds
// three surfaces that must look like the rest of DisPatch: Settings → Voice
// (19 rows in 6 groups + a collapsed Status, SPEC §7.1), the voice chat
// screen's quick sheet (§7.3) and the Bots-tab voice popover (§7.4). All of
// it is the Settings modal's own .dev-group / .dev-row markup.
//
// Internal names keep the old "drive" word on purpose (the blob key, the
// i18n namespace, CSS classes): renaming them would drop every device's
// settings for no visible gain. Users only ever read "voice chat".

const Q = new URL(import.meta.url).search;
const { el, railIcon, iconPaths, t, has, listFormat, language, sentences } = await import(`./shell.js${Q}`);
const { pickVoice, ringCursorFrom } = await import(`./bridge.js${Q}`);
const sections = await import(`./voice-sections.js${Q}`);
const uiKit = await import(`./ui-kit.js${Q}`);

export const DRIVE_KEY = 'dispatch-drive';
export const LEGACY_PATIENCE_KEY = 'dispatch-drive-patience';
/** Blob layout version: 3 = the voice chat v3 keys (F.3). Older blobs migrate. */
export const BLOB_VERSION = 3;
export const PATIENCE_PRESETS = ['quick', 'normal', 'patient'];
/** 1.5.0: how sure the server must be that speech over a reply is you (rt/interrupt.py). */
export const INTERRUPT_SENSITIVITIES = ['low', 'normal', 'high'];
export const REPLY_STYLES = ['short', 'normal', 'longer'];
export const THINKING_LEVELS = ['off', 'low', 'medium'];
export const REACTIONS = ['off', 'sometimes', 'often'];
export const SLOW_LINK = ['phone', 'wait', 'text', 'always_phone'];
export const HANGUP_QUIET_MIN = [5, 15, 30, 0];
export const RP_MODES = ['all', 'skip_actions', 'dialogue', 'dialogue_narrator'];
export const SPEED_MIN = 0.8;
export const SPEED_MAX = 1.3;
/** Where DisPatch Voice is published (the install hints point here). */
export const VOICE_REPO_URL = 'https://github.com/LaserLloyd/DisPatch_Voice';

export const DRIVE_DEFAULTS = Object.freeze({
  patience: 'normal',      // how long the server waits after you stop talking
  bargeIn: true,           // talking over a reply stops it
  interruptSensitivity: 'normal', // 1.5.0: low | normal | high (high = the 1.4.0 rules)
  autoListen: true,        // false = push-to-talk: pause after every reply
  sounds: true,            // the Tones row: earcons (heard you / ready / error)
  replyStyle: 'normal',    // short | normal | longer
  followUp: null,          // null = the bot's own default; true/false = this device's choice
  screenOn: true,          // Screen Wake Lock while voice chat is open
  micId: '',               // '' = system default
  sinkId: '',              // '' = system default (setSinkId browsers only)
  captions: true,          // words while you speak + the reply, on the voice chat screen
  typedInput: false,       // 1.2.0: replies spoken, you type — the chat opens muted with the text box out
  showTimings: false,      // Voice lab: latency numbers on the voice chat screen
  reactions: 'sometimes',  // acks (sometimes) + mm-hm for opted-in bots (often)
  slowLink: 'phone',       // when the connection is slow: phone | wait | text | always_phone
  phoneVoice: '',          // voiceURI of the phone voice ('' = pick by language)
  optimisticDuck: true,    // lower the reply the moment you start talking
  learned: null,           // {probeMs, holdMs} the server learned for this device
  learnedReset: false,     // one-shot: the Voice lab's Reset, sent as start.rt.learned_reset
  hangupQuietMin: 15,      // 5 | 15 | 30 | 0 (never)
  firstRunOpens: 0,        // the first-run hint shows while < 3
});

const BOOL_KEYS = ['bargeIn', 'autoListen', 'sounds', 'screenOn', 'captions', 'showTimings', 'optimisticDuck',
  'learnedReset', 'typedInput'];

function clampInt(v, lo, hi) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null;
}

/**
 * Any stored value → a complete, valid settings object. Junk falls back per
 * key. Old blobs migrate (F.3): `acks` → `reactions`, `backchannels: true`
 * with acks on → "often", `partials` folds into `captions`, and a pre-v3
 * `followUp: true` (the old default, indistinguishable from a choice) becomes
 * null so the bot's own default applies.
 */
export function normalizeDriveSettings(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const out = { ...DRIVE_DEFAULTS };
  const old = r.v !== BLOB_VERSION;
  if (PATIENCE_PRESETS.includes(r.patience)) out.patience = r.patience;
  if (INTERRUPT_SENSITIVITIES.includes(r.interruptSensitivity)) out.interruptSensitivity = r.interruptSensitivity;
  if (REPLY_STYLES.includes(r.replyStyle)) out.replyStyle = r.replyStyle;
  for (const k of BOOL_KEYS) if (typeof r[k] === 'boolean') out[k] = r[k];
  for (const k of ['micId', 'sinkId', 'phoneVoice']) {
    if (typeof r[k] === 'string' && r[k].length <= 256) out[k] = r[k];
  }
  if (typeof r.followUp === 'boolean') out.followUp = (old && r.followUp === true) ? null : r.followUp;
  if (REACTIONS.includes(r.reactions)) out.reactions = r.reactions;
  else if (REACTIONS.includes(r.acks)) {
    out.reactions = r.acks;
    if (r.backchannels === true && r.acks !== 'off') out.reactions = 'often';
  }
  if (SLOW_LINK.includes(r.slowLink)) out.slowLink = r.slowLink;
  if (HANGUP_QUIET_MIN.includes(r.hangupQuietMin)) out.hangupQuietMin = r.hangupQuietMin;
  const opens = clampInt(r.firstRunOpens, 0, 1000);
  if (opens != null) out.firstRunOpens = opens;
  const l = r.learned;
  if (l && typeof l === 'object') {
    const probeMs = clampInt(l.probeMs, 0, 10000);
    const holdMs = clampInt(l.holdMs, 0, 10000);
    if (probeMs != null && holdMs != null) out.learned = { probeMs, holdMs };
  }
  out.v = BLOB_VERSION;
  return out;
}

/**
 * Read the device settings. 2.1.0 stored only the patience preset, under its
 * own key; that value is carried into the blob once and the old key removed.
 * An old-layout blob is rewritten in the v3 layout on first read.
 */
export function loadDriveSettings(storage) {
  let parsed = null;
  try {
    const raw = storage && storage.getItem(DRIVE_KEY);
    if (raw) parsed = JSON.parse(raw);
  } catch { parsed = null; }
  if (parsed && typeof parsed === 'object') {
    const s = normalizeDriveSettings(parsed);
    if (parsed.v !== BLOB_VERSION) {
      try { storage.setItem(DRIVE_KEY, JSON.stringify(s)); } catch { /* private mode */ }
    }
    return s;
  }
  let legacy = null;
  try { legacy = storage && storage.getItem(LEGACY_PATIENCE_KEY); } catch { legacy = null; }
  const s = normalizeDriveSettings(PATIENCE_PRESETS.includes(legacy) ? { patience: legacy } : {});
  if (legacy != null) {
    try {
      storage.setItem(DRIVE_KEY, JSON.stringify(s));
      storage.removeItem(LEGACY_PATIENCE_KEY);
    } catch { /* private mode: migrate again next time */ }
  }
  return s;
}

const listeners = new Set();

/** Merge a change into the stored settings, tell every listener, return the result. */
export function saveDriveSettings(storage, patch) {
  const next = normalizeDriveSettings({ ...loadDriveSettings(storage), ...(patch || {}), v: BLOB_VERSION });
  try { storage && storage.setItem(DRIVE_KEY, JSON.stringify(next)); } catch { /* private mode */ }
  for (const fn of [...listeners]) { try { fn(next); } catch { /* a listener's problem */ } }
  return next;
}

/** Subscribe to device-setting changes (the open voice chat re-sends `start`). */
export function onDriveSettings(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * The WS `start` frame for these settings (C-§C.3). `after` is the newest
 * reply the listener heard; `afterIds` the recent ones, newest first.
 * `extra` carries the per-connection fields (`cursor`, `after_partial`).
 * `follow_up` is sent only when this device chose; otherwise the bot's own
 * default applies (absent keys keep their value on the server).
 */
export function startPayload(s, after = null, afterIds = null, extra = null) {
  const v = normalizeDriveSettings({ ...(s || {}), v: BLOB_VERSION });
  const frame = {
    type: 'start',
    patience: v.patience,
    barge_in: v.bargeIn,
    interrupt_sensitivity: v.interruptSensitivity,
    reply_style: v.replyStyle,
    acks: v.reactions,
    slow_link: v.slowLink,
    rt: {
      partials: v.captions,
      backchannels: v.reactions === 'often',
      optimistic_duck: v.optimisticDuck,
    },
  };
  // Learned endpointing (SPEC §4.3, Amendment T3s3-1): the server keeps the learned
  // pause per device and its value wins; this device's copy seeds a server that has
  // none (a restart). The Voice lab's Reset is a one-shot `learned_reset` that makes
  // the server forget too (Amendment T7a-6); drive.js clears it once it is sent.
  if (v.learnedReset) frame.rt.learned_reset = true;
  else if (v.learned) frame.rt.learned = { probe_ms: v.learned.probeMs, hold_ms: v.learned.holdMs };
  if (typeof v.followUp === 'boolean') frame.follow_up = v.followUp;
  let ids = Array.isArray(afterIds) ? afterIds.slice() : [];
  if (extra && extra.after_partial && extra.resume && typeof extra.resume === 'object') {
    // Resuming a cut reply (review-T7b H1): the session speaks only replies stored
    // AFTER `after`, so `after` is the user row that reply answers — or, unknown,
    // the newest reply heard in full — and the cut reply's ids are left out.
    const skip = new Set(Array.isArray(extra.resume.skip) ? extra.resume.skip : []);
    ids = ids.filter((id) => !skip.has(id));
    after = extra.resume.after || (after && !skip.has(after) ? after : ids[0]) || null;
  }
  if (after) frame.after = after;
  if (ids.length) frame.after_ids = ids.slice(0, 8);
  if (extra && typeof extra === 'object') {
    if (extra.cursor && typeof extra.cursor === 'object') frame.cursor = extra.cursor;
    if (extra.after_partial && typeof extra.after_partial === 'object') frame.after_partial = extra.after_partial;
  }
  return frame;
}

/**
 * The uplink offset a reconnect resumes from (C.5 #10, hardening M3): the
 * highest of what the server acknowledged and the two transcript offsets.
 * Delegates to the ring's wrap-aware version (the offsets are a u32 sample
 * clock, Amendment T8-1); the plain max is the fallback.
 */
export function cursorFrom(offsets = {}) {
  if (ringCursorFrom) return ringCursorFrom(offsets);
  const { lastRxOff = 0, lastTranscriptUpto = 0, lastEotUpto = 0 } = offsets || {};
  const ok = (x) => (Number.isFinite(x) && x >= 0 ? x : 0);
  return Math.max(ok(lastRxOff), ok(lastTranscriptUpto), ok(lastEotUpto));
}

/** Clamp a speaking speed to the server's range, on a 0.05 grid. */
export function clampSpeed(x) {
  const v = Number(x);
  if (!Number.isFinite(v)) return 1;
  return Math.round(Math.min(SPEED_MAX, Math.max(SPEED_MIN, v)) * 20) / 20;
}

// ------------------------------------------------------------ server API --

async function voiceJson(url, opts = {}) {
  const r = await fetch(url, { credentials: 'same-origin', ...opts });
  if (!r.ok) {
    let detail = r.statusText;
    try { const b = await r.json(); detail = (b && (b.detail || b.error)) || detail; } catch { /* not json */ }
    if (detail && typeof detail === 'object') {
      try { detail = JSON.stringify(detail); } catch { detail = String(detail); }
    }
    const err = new Error(String(detail || r.status));
    err.status = r.status;
    throw err;
  }
  return r.status === 204 ? null : r.json();
}

const jsonBody = (method, body) => ({
  method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});

export const voiceStatus = () => voiceJson('/api/voice/status');
/** A locked device's view (1.3.3, DisPatch ≥ 2.3.4): `/api/voice/*` stays
 *  unlocked-only, so the add-on's `locked_status` in its `/api/extensions`
 *  row says whether voice is on. `{enabled, ready, locked: true}` or null. */
export async function lockedVoiceStatus() {
  const body = await voiceJson('/api/extensions');
  const row = ((body && body.extensions) || []).find((e) => e && e.id === 'voice');
  const st = row && row.locked_status;
  if (!st || typeof st !== 'object') return null;
  return { enabled: st.enabled === true, ready: st.ready !== false, locked: true };
}
export const voiceLab = () => voiceJson('/api/voice/lab');
export const voiceSettings = () => voiceJson('/api/voice/settings');
export const patchVoiceSettings = (patch) => voiceJson('/api/voice/settings', jsonBody('PATCH', patch));
/** The voice profile store (moved from /api/voices in v3, no alias — C-§D). */
export const PROFILES_API = '/api/voice/profiles';
export { voiceJson };

/**
 * Save one bot's voice now (the quick sheet's "{bot}'s voice" row). PUT
 * /api/bots/order keeps the order of the bots it is sent and appends the
 * rest, so the whole roster goes, in its current order, with `voice` set on
 * this bot only (every other field absent = unchanged). Returns the roster
 * the server answered with. With `characterRoute` (a DisPatch with PATCH /api/characters/{id})
 * only this character is sent and [] comes back.
 */
export async function setBotVoice(botId, voice, { characterRoute = false } = {}) {
  if (characterRoute) {
    // DisPatch 4.2+: one character, nothing else rewritten.
    await voiceJson(`/api/characters/${encodeURIComponent(botId)}`, jsonBody('PATCH', { voice: voice || '' }));
    return [];
  }
  const r = await voiceJson('/api/bots/all');
  const bots = Array.isArray(r) ? r : (r && r.bots) || [];
  if (!bots.some((b) => b && b.id === botId)) throw new Error('unknown bot');
  const payload = bots.map((b, i) => (b.id === botId ? { id: b.id, order: i, voice: voice || '' } : { id: b.id, order: i }));
  const out = await voiceJson('/api/bots/order', jsonBody('PUT', { bots: payload }));
  return (out && out.bots) || [];
}

// ---------------------------------------------------------- voice labels --

/** "builtin:af_heart" → {kind:'builtin', id:'af_heart'}; anything else is a profile id. */
export function parseVoice(v) {
  const s = String(v || '');
  if (!s) return { kind: 'default', id: '' };
  if (s.startsWith('builtin:')) return { kind: 'builtin', id: s.slice(8) };
  return { kind: 'profile', id: s };
}

/** The select value for a built-in voice; `builtin:<id>` and a bare id mean the same. */
export function builtinValue(id) {
  const s = String(id || '');
  return s.startsWith('builtin:') ? s : `builtin:${s}`;
}

/** Deep-merge plain objects (`{rt: {stt_engine}}` must not drop the rest of `rt`). */
export function mergeInto(target, patch) {
  if (!target || !patch || typeof patch !== 'object') return target;
  for (const [k, v] of Object.entries(patch)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    const cur = target[k];
    if (v && typeof v === 'object' && !Array.isArray(v) && cur && typeof cur === 'object' && !Array.isArray(cur)) mergeInto(cur, v);
    else target[k] = v;
  }
  return target;
}

/**
 * "Couldn't save that setting." plus the server's reason for a refusal it
 * explained (a 400/409/422 `detail`), so an older server's "Unknown setting"
 * is visible (review L7). Long validation dumps are cut.
 */
export function saveErrorText(e) {
  const base = t('drive.err_save');
  const st = e && e.status;
  const msg = e && typeof e.message === 'string' ? e.message.trim() : '';
  if (!(st === 400 || st === 409 || st === 422) || !msg || msg === String(st)) return base;
  return `${base} (${msg.length > 140 ? `${msg.slice(0, 139)}…` : msg})`;
}

/** A readable name for a voice value, from /api/voice/status. */
export function voiceName(status, value) {
  const p = parseVoice(value);
  const st = status || {};
  if (p.kind === 'profile') {
    if (st.stock_voice && p.id === st.stock_voice) return t('drive.voice_stock');
    const hit = (st.profiles || []).find((x) => x.id === p.id);
    return hit ? hit.name : p.id;
  }
  if (p.kind === 'builtin') {
    const hit = (st.builtin_voices || []).find((x) => builtinValue(x.id) === builtinValue(p.id));
    return t('drive.voice_builtin', { name: hit ? (hit.name || p.id) : p.id });
  }
  return '';
}

/**
 * Options for a voice <select>: cloned voices first, then the built-in ones.
 * `withDefault` adds the per-bot "Use the default" entry. The current value
 * is always present, even when the server no longer lists it (group
 * 'missing'), so a select never silently shows another voice than the saved one.
 */
export function voiceOptions(status, { withDefault = false, current = '', placeholder = false } = {}) {
  const st = status || {};
  const out = [];
  if (placeholder && !current) out.push({ value: '', label: t('drive.voice_pick'), group: 'none' });
  if (withDefault) {
    const def = st.default_voice ? voiceName(st, st.default_voice) : '';
    out.push({ value: '', label: def ? t('drive.voice_use_default_named', { name: def }) : t('drive.voice_use_default') });
  }
  for (const p of st.profiles || []) {
    // A profile's own clone belongs to that profile's bots (chosen in My bots), never to the
    // household pickers here: the server would refuse it for a household bot.
    if (p.household === false) continue;
    const stock = !!st.stock_voice && p.id === st.stock_voice;
    out.push({ value: p.id, label: stock ? t('drive.voice_stock') : p.name, group: stock ? 'stock' : 'profile' });
  }
  for (const b of st.builtin_voices || []) {
    out.push({ value: builtinValue(b.id), label: t('drive.voice_builtin', { name: b.name || b.id }), group: 'builtin' });
  }
  if (current && !out.some((o) => o.value === current)) {
    out.push({ value: current, label: voiceName(st, current) || current, group: 'missing' });
  }
  return out;
}

/** Role-play text options; `withServerDefault` adds the per-bot "Server default" entry. */
export function rpOptions({ withServerDefault = false } = {}) {
  const out = withServerDefault ? [{ value: '', label: t('drive.rp_server_default') }] : [];
  for (const m of RP_MODES) out.push({ value: m, label: t(`drive.rp_${m}`) });
  return out;
}

/** The narrator select: "" = the default narrator, then every voice; a missing one says so. */
export function narratorOptions(status, current = '') {
  const opts = [{ value: '', label: t('drive.narrator_default') }]
    .concat(voiceOptions(status, { current }).map((o) => (
      o.group === 'missing' ? { ...o, label: `${o.label} ${t('drive.narrator_missing')}` } : o)));
  return opts;
}

// --------------------------------------------------------- phone voice ---

/** Android? (Chrome Android lists one speech entry per locale — feasibility H2.) */
export function isAndroid(ua = (globalThis.navigator && navigator.userAgent) || '') {
  return /Android/i.test(String(ua || ''));
}

/** The speech engine's voices, waiting briefly for Chrome's async list. */
export function phoneVoices(synth = globalThis.speechSynthesis, waitMs = 400) {
  return new Promise((resolve) => {
    if (!synth || typeof synth.getVoices !== 'function') { resolve([]); return; }
    let list = [];
    try { list = synth.getVoices() || []; } catch { list = []; }
    if (list.length) { resolve(list); return; }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      try { synth.removeEventListener && synth.removeEventListener('voiceschanged', finish); } catch { /* old engine */ }
      let l = [];
      try { l = synth.getVoices() || []; } catch { l = []; }
      resolve(l);
    };
    try { synth.addEventListener && synth.addEventListener('voiceschanged', finish); } catch { /* old engine */ }
    setTimeout(finish, waitMs);
  });
}

/** "English (United States)" for "en-US", in the UI language (SPEC §5.4: labels from `lang`). */
export function langLabel(lang, uiLang = language()) {
  const tag = String(lang || '').replace(/_/g, '-');
  try {
    // 'standard' spells the region out ("English (United States)", not "American English").
    const dn = new Intl.DisplayNames([uiLang || 'en'], { type: 'language', languageDisplay: 'standard' });
    return dn.of(tag) || tag;
  } catch { return tag; }
}

/** The phone voices worth offering for the UI language (desktop: local only). */
export function phoneVoiceChoices(voices, lang = language(), { android = isAndroid() } = {}) {
  const primary = String(lang || 'en').toLowerCase().split(/[-_]/)[0];
  return (voices || []).filter((v) => v
    && (android || v.localService === true)
    && String(v.lang || '').toLowerCase().replace(/_/g, '-').split('-')[0] === primary);
}

/**
 * What the Phone voice row shows: 'hidden' (slow-link setting is not a phone
 * one), 'none' (no usable voice: the device falls back to text), 'android'
 * (the hint naming Android's own TTS setting — the page cannot choose) or
 * 'picker' (desktop: a select of offline voices).
 */
export function phoneVoiceRowMode(slowLink, { android = false, voices = [], lang = 'en' } = {}) {
  if (slowLink !== 'phone' && slowLink !== 'always_phone') return 'hidden';
  if (!pickVoice(voices, lang, '', { android })) return 'none';
  return android ? 'android' : 'picker';
}

/** Does this device have a phone voice at all (the quick sheet offers "Phone voice" only then)? */
export function hasPhoneVoice(voices, lang = 'en', { android = false } = {}) {
  return !!pickVoice(voices, lang, '', { android });
}

/** Speak the sample sentence with a phone voice (▶ on the Phone voice row). */
export function speakSample(voice, synth = globalThis.speechSynthesis) {
  if (!synth || typeof globalThis.SpeechSynthesisUtterance !== 'function') return false;
  try {
    synth.cancel();
    const u = new SpeechSynthesisUtterance(t('drive.phone_voice_sample'));
    if (voice) { u.voice = voice; u.lang = voice.lang; }
    synth.speak(u);
    return true;
  } catch { return false; }
}

// ------------------------------------------------------------- preview ---

let previewAudio = null;
let previewUrl = null;
let previewBtn = null;

function stopPreview() {
  if (previewAudio) { try { previewAudio.pause(); } catch { /* gone */ } }
  if (previewUrl) { try { URL.revokeObjectURL(previewUrl); } catch { /* gone */ } }
  if (previewBtn) { previewBtn.setAttribute('aria-pressed', 'false'); previewBtn.classList.remove('busy'); }
  previewAudio = null; previewUrl = null; previewBtn = null;
}

/** ▶ a short sample of `voice` (a profile id or builtin:<id>); a second tap stops it. */
export async function playPreview(voice, btn, onError) {
  if (previewBtn && previewBtn === btn) { stopPreview(); return; }
  stopPreview();
  if (!voice) return;
  previewBtn = btn || null;
  if (btn) { btn.setAttribute('aria-pressed', 'true'); btn.classList.add('busy'); }
  try {
    const r = await fetch(`/api/voice/preview?voice=${encodeURIComponent(voice)}`, { credentials: 'same-origin' });
    if (!r.ok) throw new Error(String(r.status));
    if (previewBtn !== btn) return;
    previewUrl = URL.createObjectURL(await r.blob());
    previewAudio = new Audio(previewUrl);
    if (btn) btn.classList.remove('busy');
    previewAudio.onended = () => { if (previewBtn === btn) stopPreview(); };
    await previewAudio.play();
  } catch {
    if (previewBtn === btn) stopPreview();
    if (onError) onError(t('drive.err_preview'));
  }
}

// ------------------------------------------------------------ controls ---

export const PLAY_ICON = ['M8 5.5v13l10.5-6.5Z'];
export const MIC_ICON = [
  'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Z',
  'M19 11a7 7 0 0 1-14 0',
  'M12 18v3',
];

let rowSeq = 0;
/**
 * One settings row: name + hint on the start side, controls on the end. Each
 * control is described by the row's hint (`aria-describedby`), so a screen
 * reader hears "Turn this off if…" too, not only the name (FR-ux L8).
 */
export function row(title, hint, controls = [], { id, block = false } = {}) {
  const hintId = hint ? `${id || `drive-row-${++rowSeq}`}-hint` : null;
  const text = el('span', { class: 'dev-row-text' }, [
    el('strong', { text: title, id: id ? `${id}-label` : null }),
    hint ? el('span', { class: 'dev-row-hint', text: hint, id: hintId }) : null,
  ]);
  if (hintId) {
    for (const c of controls) {
      if (!c || typeof c.matches !== 'function' || c.hasAttribute('aria-describedby')) continue;
      if (c.matches('input, select, [role="radiogroup"]')) c.setAttribute('aria-describedby', hintId);
    }
  }
  return el('div', { class: 'dev-row drive-row' + (block ? ' drive-row-block' : ''), id }, [text, ...controls]);
}

/** A second hint line under a row's first. */
function addHint(r, text, extraClass = '') {
  if (!text) return;
  r.querySelector('.dev-row-text').append(el('span', { class: 'dev-row-hint drive-note' + (extraClass ? ` ${extraClass}` : ''), text }));
}

/** On/off switch: the Device tab's switch, as a plain checkbox. */
export function switchInput(checked, label, onChange) {
  const cb = el('input', { type: 'checkbox', class: 'dev-switch', 'aria-label': label });
  cb.checked = !!checked;
  cb.addEventListener('change', () => onChange(cb.checked));
  return cb;
}

/** Segmented control (radio group) — one choice of a few. */
export function segmented(label, options, value, onChange) {
  const box = el('div', { class: 'drive-seg', role: 'radiogroup', 'aria-label': label });
  const btns = options.map((o) => {
    const b = el('button', { type: 'button', role: 'radio', class: 'drive-seg-btn', text: o.label, dataset: { value: String(o.value) } });
    b.addEventListener('click', () => { set(String(o.value)); onChange(o.value); });
    return b;
  });
  function set(v) {
    btns.forEach((b) => {
      const on = b.dataset.value === String(v);
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
    });
  }
  box.addEventListener('keydown', (e) => {
    const keys = ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'];
    if (!keys.includes(e.key)) return;
    e.preventDefault();
    const rtl = document.documentElement.dir === 'rtl';
    const fwd = e.key === 'ArrowDown' || e.key === (rtl ? 'ArrowLeft' : 'ArrowRight');
    const cur = btns.findIndex((b) => b.getAttribute('aria-checked') === 'true');
    const next = btns[(cur + (fwd ? 1 : btns.length - 1)) % btns.length];
    next.click(); next.focus();
  });
  box.append(...btns);
  set(value);
  box.setValue = set;
  return box;
}

/** A <select> in the Device tab's style. */
export function selectInput(label, options, value, onChange) {
  const sel = el('select', { class: 'lang-select drive-select', 'aria-label': label });
  fillSelect(sel, options, value);
  sel.addEventListener('change', () => onChange(sel.value));
  return sel;
}

export function fillSelect(sel, options, value) {
  sel.replaceChildren(...options.map((o) => {
    const opt = el('option', { value: o.value, text: o.label });
    if (o.value === value) opt.selected = true;
    return opt;
  }));
  sel.value = value;
}

/** ▶ preview button for whatever the paired select shows. */
export function previewButton(getVoice, onError) {
  const b = el('button', {
    type: 'button', class: 'icon-btn drive-preview', title: t('drive.preview'),
    'aria-label': t('drive.preview'), 'aria-pressed': 'false',
  }, [railIcon(PLAY_ICON)]);
  b.addEventListener('click', () => playPreview(getVoice(), b, onError));
  return b;
}

const patienceOptions = () => PATIENCE_PRESETS.map((v) => ({ value: v, label: t(`drive.patience_${v}`) }));
const sensitivityOptions = () => INTERRUPT_SENSITIVITIES.map((v) => ({ value: v, label: t(`drive.interrupt_${v}`) }));
/** The "Interrupt sensitivity" row (1.5.0): how sure the server must be that speech over a reply is you. */
function sensitivityRow(s, set, { id = 'drive-interrupt-sensitivity' } = {}) {
  return row(t('drive.interrupt_sensitivity'), t('drive.interrupt_sensitivity_hint'),
    [segmented(t('drive.interrupt_sensitivity'), sensitivityOptions(), s.interruptSensitivity,
      (v) => set({ interruptSensitivity: v }))], { block: true, id });
}
const replyOptions = () => REPLY_STYLES.map((v) => ({ value: v, label: t(`drive.reply_${v}`) }));
const reactionOptions = () => REACTIONS.map((v) => ({ value: v, label: t(`drive.acks_${v}`) }));
/** Follow-up is three-state (Amendment T7a-4): the bot's default, or this device's On/Off. */
const followUpOptions = () => ['bot', 'on', 'off'].map((v) => ({ value: v, label: t(`drive.follow_up_${v}`) }));
export const followUpValue = (f) => (f === true ? 'on' : f === false ? 'off' : 'bot');
const SLOW_KEYS = { phone: 'drive.slow_phone', wait: 'drive.slow_wait', text: 'drive.slow_text', always_phone: 'drive.slow_always' };
export const slowLinkOptions = (values = SLOW_LINK) => values.map((v) => ({ value: v, label: t(SLOW_KEYS[v]) }));
const hangupOptions = () => HANGUP_QUIET_MIN.map((m) => ({
  value: m, label: m ? t('drive.hangup_min', { n: m }) : t('drive.hangup_never'),
}));

/** Microphone / speaker choices. Labels need mic permission; before that they are blank. */
export async function deviceOptions(kind) {
  const out = [{ value: '', label: t('drive.device_default') }];
  try {
    const devs = await navigator.mediaDevices.enumerateDevices();
    let n = 0;
    for (const d of devs) {
      if (d.kind !== kind || !d.deviceId || d.deviceId === 'default' || d.deviceId === 'communications') continue;
      n += 1;
      out.push({ value: d.deviceId, label: d.label || t(kind === 'audioinput' ? 'drive.mic_n' : 'drive.speaker_n', { n }) });
    }
  } catch { /* no mediaDevices (http, old browser) */ }
  return out;
}

export function canPickSpeaker() {
  const AC = globalThis.AudioContext;
  return !!(AC && AC.prototype && 'setSinkId' in AC.prototype);
}

function storage() { return globalThis.localStorage; }

/**
 * "Type instead of talking" (1.2.0): replies are still spoken; the voice chat opens
 * with the microphone muted and the text box out (a headset, a quiet room). The
 * quick sheet and Settings › Listening show the same row.
 */
function typedInputRow(s, set, { id = 'drive-typed-input' } = {}) {
  return row(t('drive.typed_input'), t('drive.typed_input_hint'),
    [switchInput(s.typedInput, t('drive.typed_input'), (v) => set({ typedInput: v }))], { id });
}

function micRow(s, set) {
  const micSel = selectInput(t('drive.mic'), [{ value: '', label: t('drive.device_default') }], s.micId, (v) => set({ micId: v }));
  deviceOptions('audioinput').then((o) => fillSelect(micSel, o, o.some((x) => x.value === s.micId) ? s.micId : ''));
  return row(t('drive.mic'), t('drive.mic_hint'), [micSel], { id: 'drive-mic' });
}

// --------------------------------------------------------- quick sheet ---

/**
 * The overlay gear's bottom sheet (SPEC §7.3): only what changes on the
 * road, 56 px rows, applied at once (the voice chat re-sends `start` through
 * onDriveSettings). The voice row sets THIS thread's bot voice — never the
 * server-wide default, which stays in Settings › Voices (experience M8).
 *
 * opts: { status, bot, onClose, onAllSettings, notify, setBotVoice(botId, v),
 *         voices: speechSynthesis voices (for "Phone voice"), android, lang }
 */
export function buildQuickSheet({
  status, bot, onClose, onAllSettings, notify, setBotVoice: saveBotVoice = setBotVoice,
  voices = [], android = isAndroid(), lang = language(), locked = false, canSetBotVoice = true,
}) {
  const s = loadDriveSettings(storage());
  const set = (patch) => saveDriveSettings(storage(), patch);
  const st = status || {};
  const body = el('div', { class: 'dev-group-body drive-sheet-body' });

  if (!locked && canSetBotVoice && bot && bot.id && voiceOptions(st).length) {
    let cur = typeof bot.voice === 'string' ? bot.voice : '';
    const sel = selectInput(t('drive.voice_of', { bot: bot.name || '' }),
      voiceOptions(st, { withDefault: true, current: cur }), cur, async (v) => {
        try {
          await saveBotVoice(bot.id, v);
          cur = v;
          bot.voice = v;
        } catch (e) {
          fillSelect(sel, voiceOptions(st, { withDefault: true, current: cur }), cur);
          if (notify) notify(saveErrorText(e));
        }
      });
    sel.id = 'drive-sheet-voice';
    const preview = previewButton(() => sel.value || st.default_voice || '', notify);
    body.append(row(t('drive.voice_of', { bot: bot.name || '' }), t('drive.voice_sheet_hint'), [sel, preview], { id: 'drive-sheet-voice-row' }));
  }
  body.append(
    row(t('drive.patience'), t('drive.patience_hint'),
      [segmented(t('drive.patience'), patienceOptions(), s.patience, (v) => set({ patience: v }))], { block: true }),
    row(t('drive.barge_in'), t('drive.barge_in_hint'),
      [switchInput(s.bargeIn, t('drive.barge_in'), (v) => set({ bargeIn: v }))]),
    sensitivityRow(s, set, { id: 'drive-sheet-interrupt' }),
    typedInputRow(s, set, { id: 'drive-sheet-typed' }),
    row(t('drive.reply_length'), t('drive.reply_length_hint'),
      [segmented(t('drive.reply_length'), replyOptions(), s.replyStyle, (v) => set({ replyStyle: v }))], { block: true }),
  );
  // "Phone voice" only when this device has one; "Always…" is Settings-only
  // (SPEC §15 #9) unless it is what this device already chose.
  const phone = hasPhoneVoice(voices, lang, { android });
  const values = [phone ? 'phone' : null, 'wait', 'text', phone && s.slowLink === 'always_phone' ? 'always_phone' : null].filter(Boolean);
  // What the device will actually do: without a phone voice, "Phone voice" and
  // "Always use the phone's voice" both fall back to text (drive-audio
  // localPath), so that is what is highlighted, with the reason under it
  // (FR-ux L4: it used to highlight Wait while the engine routed to text).
  const slowVal = values.includes(s.slowLink) ? s.slowLink : (s.slowLink === 'wait' ? 'wait' : 'text');
  const slowRow = row(t('drive.slow_link'), t('drive.slow_link_hint'),
    [segmented(t('drive.slow_link'), slowLinkOptions(values), slowVal, (v) => set({ slowLink: v }))],
    { block: true, id: 'drive-sheet-slow' });
  if (!phone && (s.slowLink === 'phone' || s.slowLink === 'always_phone')) addHint(slowRow, t('drive.link_no_phone_voice'));
  body.append(slowRow);
  body.append(micRow(s, set));

  const all = el('button', { type: 'button', class: 'dev-row drive-row drive-row-link', id: 'drive-sheet-all' }, [
    el('span', { class: 'dev-row-text' }, [
      el('strong', { text: t('drive.all_settings') }),
      el('span', { class: 'dev-row-hint', text: t('drive.all_settings_hint') }),
    ]),
    railIcon(iconPaths('forward')),
  ]);
  all.addEventListener('click', () => onAllSettings && onAllSettings());
  if (!locked) body.append(all);

  const title = el('h2', { class: 'drive-sheet-title', id: 'drive-sheet-title', text: t('drive.sheet_title') });
  const closeBtn = el('button', {
    type: 'button', class: 'icon-btn ghost drive-sheet-close', 'aria-label': t('drive.close'),
  }, [railIcon(iconPaths('close'))]);
  closeBtn.addEventListener('click', () => onClose && onClose());
  return el('div', {
    class: 'drive-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'drive-sheet-title',
  }, [el('div', { class: 'drive-sheet-head' }, [title, closeBtn]), body]);
}


// ------------------------------------------------------ Settings → Voice --
//
// Drawn with DisPatch's Settings builders (UI-STANDARD.md): `shell.ui` on a DisPatch that has
// them, the add-on's own copies (ui-kit.js, the same markup) on an older one.

/** The builders this page draws with. */
const K = () => uiKit.kit();

/** Does the host hand add-ons its Settings builders (`shell.ui`, DisPatch 4.3)? */
export function hostHasUi(shell) { return uiKit.hasShellUi(shell); }

/**
 * One standard row (`.ui-setting`, UI-STANDARD 2) with `id` on the row. The first control is
 * the one the label names (`label for`) and the hint describes (`aria-describedby`): it keeps
 * its own id, or gets `<id>-input`.
 */
export function srow(id, label, hint, controls, { badges = null } = {}) {
  const list = [].concat(controls || []).filter(Boolean);
  const f = list[0];
  if (f && /^(INPUT|SELECT|TEXTAREA)$/.test(f.tagName) && !f.id && id) f.id = `${id}-input`;
  const r = K().row({ label, hint, control: list, badges });
  if (id) r.id = id;
  return r;
}

/** A neutral chip on a row's label ("Set by environment", "Needs a restart"). */
export function badge(text) {
  return K().pill(null, text);
}

const GREY_CONTROLS = '.ui-setting__control :is(input, select, button, textarea)';

/**
 * A row that does not apply right now stays visible: its controls are disabled and the reason
 * sits on its label as a badge (UI-STANDARD 2, 9). `reason` null lifts it again (only the
 * controls this disabled come back; one the environment decides stays locked).
 */
export function setGrey(r, reason) {
  if (!r) return r;
  for (const b of r.querySelectorAll('.drive-reason')) b.remove();
  for (const c of r.querySelectorAll(GREY_CONTROLS)) {
    if (reason) { if (!c.disabled) { c.disabled = true; c.dataset.greyed = '1'; } }
    else if (c.dataset.greyed) { c.disabled = false; delete c.dataset.greyed; }
  }
  r.classList.toggle('drive-greyed', !!reason);
  if (reason) {
    const b = badge(reason);
    b.classList.add('drive-reason');
    (r.querySelector('.ui-setting__label') || r).append(b);
  }
  return r;
}
export const greyOut = (r, reason) => setGrey(r, reason);

/** A select in the standard look (`select.ui-select`). */
export function uiSelect(id, label, options, value, onChange) {
  const s = el('select', { class: 'ui-select drive-select', id, 'aria-label': label });
  fillSelect(s, options, value);
  if (onChange) s.addEventListener('change', () => onChange(s.value, s));
  return s;
}

/** A switch (`input[role=switch]`, UI-STANDARD 3): one on/off that applies at once. */
export function uiToggle(id, label, checked, onChange) {
  let cb = null;
  cb = K().toggle({ id, label, checked: !!checked, onChange: (v) => onChange && onChange(v, cb) });
  return cb;
}

/** The reason a row's save failed, under it (`.ui-error`); '' clears it. */
export function sayRow(r, text) {
  if (!r) return;
  let e = r.querySelector('.drive-row-error');
  if (!text) { if (e) e.remove(); return; }
  if (!e) {
    e = el('p', { class: 'ui-error drive-row-error', role: 'alert' });
    (r.querySelector('.ui-setting__text') || r).append(e);
  }
  e.textContent = text;
}

/** The row flashes once when it saved (UI-STANDARD 5a). */
export function flash(r) {
  if (!r || !r.classList) return;
  r.classList.remove('settings-flash');
  void r.offsetWidth;
  r.classList.add('settings-flash');
  setTimeout(() => r.classList.remove('settings-flash'), 1700);
}

/**
 * What Settings → Voice shows for this /api/voice/status answer.
 *   'none'    no status (network error): a band and Try again
 *   'forced'  DISPATCH_VOICE=0 on the server: the switch is locked off, the band says so
 *   'off'     the switch is off (the default on a fresh install)
 *   'setup'   the switch is on, but voice can't run yet: what is missing
 *   'on'      voice works: the switch, then the everyday settings
 */
export function voiceTabState(st) {
  if (!st || typeof st !== 'object') return 'none';
  if (st.forced === 'off') return 'forced';
  const on = typeof st.switch === 'boolean' ? st.switch : !!st.enabled;
  if (!on) return 'off';
  const missing = Array.isArray(st.missing) ? st.missing : [];
  return st.enabled && !missing.length ? 'on' : 'setup';
}

/** Where a setup command runs. Literal keys so the i18n scan sees them. */
const WHERE = {
  backend: 'drive.where_backend',
  start: 'drive.where_start',
  plugin: 'drive.where_plugin',
  env: 'drive.where_env',
};

/** The add-on's own commands (shell, never translated). Run in DisPatch's backend folder. */
export const DV_STEPS = Object.freeze({
  install: { where: 'backend', cmd: `uv pip install --python .venv/bin/python "dispatch-voice @ git+${VOICE_REPO_URL}@v1.6.2"` },
  models: { where: 'backend', cmd: '.venv/bin/dispatch-voice fetch-models' },
  doctor: { where: 'backend', cmd: '.venv/bin/dispatch-voice doctor' },
});

/** The commands that fix a /api/voice/status `missing` list, in order: [{where, cmd}]. */
export function setupSteps(missing) {
  const m = (Array.isArray(missing) ? missing : []).map(String);
  const has = (re) => m.some((x) => re.test(x));
  const steps = [];
  // A Python package missing from the add-on's own install: reinstall it
  // (`uv sync` in DisPatch's folder removes the add-on — `doctor` says so).
  if (has(/^python package|^dispatch-voice package|^a text-to-speech engine/)) steps.push(DV_STEPS.install);
  if (has(/^model |^dispatch-voice models|models?\b.*fetch-models/)) steps.push(DV_STEPS.models);
  if (has(/^MINIMAX_API_KEY/)) steps.push({ where: 'env', cmd: 'MINIMAX_API_KEY=…' });
  if (steps.length) steps.push(DV_STEPS.doctor);
  return steps;
}

/** One "what to run" block: a hint line per step and the command as code. */
export function stepsBlock(steps) {
  const box = el('div', { class: 'voice-steps' });
  for (const s of steps || []) {
    box.append(
      el('p', { class: 'dev-row-hint ui-setting__desc voice-step-where', text: t(WHERE[s.where] || WHERE.backend) }),
      el('pre', { class: 'voice-cmd', dir: 'ltr' }, [el('code', { text: s.cmd })]),
    );
  }
  return box;
}

function missingNote(missing) {
  const list = Array.isArray(missing) ? missing.map(String) : [];
  if (!list.length) return null;
  return el('p', { class: 'ui-setting__desc drive-missing', role: 'note' }, [
    el('strong', { text: t('drive.missing_title') }), ' ',
    el('span', { text: listFormat(list) }),
  ]);
}

/** A titled section of the old kit (the tool panes still draw with it). */
export function group(titleKey, rows, { extraClass = '', id = null, hint = null } = {}) {
  return el('section', { class: 'dev-group drive-group' + (extraClass ? ' ' + extraClass : ''), id }, [
    el('h3', { class: 'dev-group-title', text: t(titleKey) }),
    hint ? el('p', { class: 'dev-group-hint', text: hint }) : null,
    el('div', { class: 'dev-group-body' }, rows.filter(Boolean)),
  ]);
}

/**
 * The engines in words, as short sentences: "Your voices, with a built-in
 * fallback. Turn detection on. Speech recognition: Parakeet." (the Status
 * row and the Voice lab). No middle-dot meta string and no raw engine id
 * (FR-ux L6, SPEC §7.5).
 */
export function engineLine(st) {
  const s = st || {};
  const parts = [];
  const tts = String(s.tts || 'auto');
  const stock = s.stock_voice || null;
  const own = (s.profiles || []).filter((p) => p && p.id !== stock);
  const builtin = (s.builtin_voices || []).length > 0;
  const dv = !!(s.voices_ui || stock || (s.extensions || []).includes('dispatch-voice') || s.extension);
  const cloner = tts === 'auto' || tts === 'chatterbox';
  if (tts === 'minimax') parts.push(t('drive.engine_cloud'));
  else if (dv && cloner && builtin) parts.push(t('drive.engine_cloned'));
  else if (dv && cloner && own.length) parts.push(t('drive.engine_cloned_only'));
  else if (dv && cloner) parts.push(t('drive.engine_stock'));
  else parts.push(t('drive.engine_builtin'));
  parts.push(s.smart_turn ? t('drive.engine_turn_on') : t('drive.engine_turn_off'));
  const stt = s.stt || (s.rt && s.rt.stt);
  if (stt) {
    const key = `vtools.stt_${String(stt).replace(/[^a-z0-9_]/gi, '')}`;
    const name = has(key) ? t(key) : String(stt);
    parts.push(t('drive.engine_stt', { name }));
  }
  return parts.join(' ');
}

/** The read-only "Voice chats" lines: sessions open and the power hold (§4.11). */
export function sessionLines(st) {
  const s = st || {};
  const out = [];
  const ses = s.sessions;
  if (ses && Number.isFinite(ses.open) && Number.isFinite(ses.max)) {
    out.push(t('drive.sessions_open', { open: ses.open, max: ses.max }));
  }
  const ph = s.power_hold;
  if (ph === 'held') out.push(t('drive.power_held'));
  else if (ph === 'off') out.push(t('drive.power_off'));
  else if (ph === 'unavailable') out.push(t('drive.power_unavailable'));
  return out;
}

/** Fallback reason codes (host/rig.py REASONS) → the six things an owner can act on. */
const RIG_REASON_GROUPS = Object.freeze({
  missed_pongs: 'no_answer', silence: 'no_answer', closed: 'no_answer', unreachable: 'no_answer',
  lag: 'slow', final_timeout: 'slow', tts_late: 'slow',
  busy: 'busy', rate_limited: 'busy', not_ready: 'busy', vacating: 'busy', lease_lost: 'busy',
  token: 'token', unknown_voice: 'voice', bad_voice: 'voice',
});

/** A fallback reason in words ("the rig was too slow"), or null for none. */
export function rigReason(code) {
  if (!code) return null;
  return t(`vtools.rig_reason_${RIG_REASON_GROUPS[code] || 'error'}`);
}

/** "RTX 3090 (GPU 3)" from `status.rig.gpu`, or '' when unknown. */
function rigGpu(rg) {
  const g = rg && (rg.gpu || (rg.last && rg.last.gpu));
  if (!g || !g.name) return '';
  return Number.isInteger(g.index) ? t('vtools.rig_gpu', { name: String(g.name), index: g.index }) : String(g.name);
}

/**
 * The Settings › Voice status line under "Use the GPU rig when available"
 * (`status.rig.state`); null when there is nothing to add to the switch.
 */
export function rigStatusLine(rg) {
  if (!rg || typeof rg !== 'object') return null;
  const st = rg.state;
  if (st === 'not_configured') return t('drive.rig_not_setup');
  if (st === 'off') return null;
  if (st === 'ready') {
    const name = rg.gpu && rg.gpu.name ? String(rg.gpu.name) : '';
    const line = name ? t('drive.rig_state_ready_on', { gpu: name }) : t('drive.rig_state_ready');
    // An unleased rig serves (its lease mode is off, or StudioForge was away and the card free).
    return rg.lease === 'unleased' ? sentences([line, t('drive.rig_state_unleased')]) : line;
  }
  if (['idle', 'connecting', 'loading', 'busy', 'down', 'cooling', 'misconfigured'].includes(st)) return t(`drive.rig_state_${st}`);
  return null;
}

/**
 * The Voice lab's rig line (ADDON-ENGINE §5), as sentences: "GPU rig: ready on RTX
 * 3090 (GPU 3). First audio p50 140 ms. Partial lag p90 190 ms. 92 % of turns on the
 * rig. Last fallback: none." / "GPU rig: busy, using this computer." / "…
 * misconfigured (token)." / "… off."
 */
export function rigLabLine(rg, fmt = (ms) => `${Math.round(ms)} ms`) {
  if (!rg || typeof rg !== 'object') return t('vtools.rig_prefix', { status: t('vtools.rig_not_setup') });
  const st = rg.state;
  const named = {
    not_configured: 'vtools.rig_not_setup', off: 'vtools.rig_off', idle: 'vtools.rig_idle',
    connecting: 'vtools.rig_connecting', loading: 'vtools.rig_loading', busy: 'vtools.rig_busy', down: 'vtools.rig_down',
    cooling: 'vtools.rig_cooling', misconfigured: 'vtools.rig_misconfigured',
  };
  let head;
  if (st === 'ready') {
    const gpu = rigGpu(rg);
    head = gpu ? t('vtools.rig_ready_on', { gpu }) : t('vtools.rig_ready');
  } else head = t(named[st] || 'vtools.rig_not_setup');
  const parts = [t('vtools.rig_prefix', { status: head })];
  if (st === 'ready' && rg.lease === 'unleased') parts.push(t('vtools.rig_unleased'));
  const m = rg.metrics || {};
  if (st !== 'not_configured' && st !== 'off' && st !== 'misconfigured') {
    if (Number.isFinite(m.ttfa_p50)) parts.push(t('vtools.rig_ttfa', { ms: fmt(m.ttfa_p50) }));
    if (Number.isFinite(m.partial_lag_p90)) parts.push(t('vtools.rig_lag', { ms: fmt(m.partial_lag_p90) }));
    if (Number.isFinite(m.share)) parts.push(t('vtools.rig_share', { pct: m.share }));
    if (Number(m.turns) > 0 || m.last_fallback_reason) {
      parts.push(t('vtools.rig_last_fallback', { reason: rigReason(m.last_fallback_reason) || t('vtools.rig_none') }));
    }
  }
  return sentences(parts);
}

/**
 * "Use the GPU rig when available" (server, voice.yaml `rig.enabled`) with its status line.
 * Disabled, with "Not set up on this computer", until the server has an address and a token.
 * null without a `status.rig` (an older add-on server).
 */
export function rigRow(st, save) {
  const rg = st && st.rig;
  if (!rg || typeof rg !== 'object') return null;
  const configured = !!rg.configured;
  const status = el('p', { class: 'ui-setting__desc drive-note drive-rig-status', id: 'drive-rig-status' });
  const paint = () => {
    const line = rigStatusLine(rg);
    status.textContent = line || '';
    status.hidden = !line;
  };
  const cb = uiToggle('drive-rig-input', t('drive.rig'), configured && !!rg.enabled, async (v) => {
    cb.disabled = true;
    const ok = await save({ rig: { enabled: v } }, { row: r });
    cb.disabled = false;
    if (!ok) { cb.checked = !v; return; }
    rg.enabled = v;
    rg.state = v ? 'idle' : 'off';
    paint();
  });
  const r = srow('drive-rig', t('drive.rig'), t('drive.rig_hint'), [cb]);
  (r.querySelector('.ui-setting__text') || r).append(status);
  if (!configured) setGrey(r, t('drive.rig_not_setup'));
  paint();
  return r;
}

/** The band on top of the pane (UI-STANDARD 1.2): what speech is ready, or what is missing and the next step. */
export function statusBand(st, state, { admin = true, openGroup = null } = {}) {
  const k = K();
  const go = (groupId, key) => (openGroup ? k.button({ id: 'drive-band-go', text: t(key), onClick: () => openGroup(groupId) }) : null);
  let b;
  if (!admin) {
    const on = state === 'on';
    const parts = [t(on ? 'drive.member_on' : 'drive.member_off')];
    if (on) parts.push(t('drive.english_only'));
    if (st && st.host_profiles === true) parts.push(t('drive.my_bots_voice'));
    b = k.band({ state: on ? 'ok' : 'info', text: sentences(parts) });
  } else if (state === 'forced') {
    b = k.band({ state: 'info', text: t('drive.switch_forced_off') });
  } else if (state === 'off') {
    const missing = Array.isArray(st.missing) && st.missing.length;
    b = k.band({ state: 'info', text: t(missing ? 'drive.band_off_missing' : 'drive.band_off') });
  } else if (state === 'setup') {
    const steps = setupSteps(st.missing);
    b = k.band({ state: 'warn', text: t('drive.band_setup'),
      action: steps.includes(DV_STEPS.models) ? go('drive-group-models', 'drive.band_open_models') : null });
  } else {
    const where = { stt_server: 'drive-group-stt', stt_provider: 'drive-group-stt', rig: 'drive-group-stt',
      tts_server: 'drive-group-tts', tts_provider: 'drive-group-tts', models: 'drive-group-models', model_folders: 'drive-group-models' };
    const bad = ((st && st.health) || []).filter((h) => h && h.state && h.state !== 'ok' && h.id !== 'switch');
    const worst = bad.find((h) => h.state === 'down') || bad[0];
    if (worst) {
      b = k.band({ state: worst.state === 'down' ? 'bad' : 'warn',
        text: sentences([t('drive.band_problem'), worst.reason || '', worst.fix ? t('drive.health_fix', { fix: worst.fix }) : '']),
        action: where[worst.id] ? go(where[worst.id], 'drive.band_open') : null });
    } else {
      const prov = (kind) => sections.providerLabel(sections.selectedProvider(st, kind), (st.providers || {}).providers, kind);
      b = k.band({ state: 'ok', text: t('drive.band_ready', { stt: prov('stt'), tts: prov('tts') }) });
    }
  }
  b.id = 'drive-band';
  return b;
}

/** Open one drop-down of the pane and put the keyboard on it (the band's button). */
function openGroupIn(host, id) {
  const d = host.querySelector(`[id="${id}"]`);
  if (!d) return;
  d.open = true;
  const s = d.querySelector(':scope > summary');
  try { (s || d).scrollIntoView({ block: 'start' }); } catch { /* jsdom */ }
  if (s && s.focus) { try { s.focus({ preventScroll: true }); } catch { s.focus(); } }
}

/**
 * Settings → Voice (SPEC §7.1, UI-STANDARD 1). `host` is the pane body. Re-callable: it
 * rebuilds from scratch whenever the status changes.
 *
 * ctx: {
 *   status,                         the last /api/voice/status (null = not loaded / failed)
 *   loading: bool,                  a status request is in flight
 *   admin: bool,                    the voice Admin's page (false = a voice user's)
 *   bots: () => [{id,name,voice?,safe,visible}],
 *   setEnabled(on) → Promise<bool>  save the switch (index.js re-reads status)
 *   cloning: bool, openCloning()    "Manage voices" (the Voice cloning tool)
 *   myVoices(host) → dispose        "My voices" for a profile that may clone
 *   characterSlot: bool             the host shows a character's voice in its Details
 *   characterRoute: bool            the host has PATCH /api/characters/{id}
 *   openCharacters()                Settings → Characters
 *   retry()                         re-read the status (the band's button)
 *   toast(msg, err)
 *   voices, android                 phone voices (tests inject them)
 * }
 */
export function mountDriveSettings(host, ctx) {
  if (!host) return;
  const k = K();
  const st = ctx.status || null;
  const admin = ctx.admin === true;        // fail closed: Admin controls only when the caller says so
  // A DisPatch with the Settings builders gives the whole add-on pane the page gutter, so the
  // intro sits flush at its start edge like the band and the cards; an older one does not.
  const intro = el('p', { class: `set-intro drive-settings-hint${uiKit.hasShellUi() ? ' drive-intro-flush' : ''}`, id: 'drive-intro',
    text: t(admin ? 'drive.settings_hint' : 'drive.member_hint') });
  const state = voiceTabState(st);
  host.paneDispose = null;
  if (state === 'none') {
    if (ctx.loading) {
      host.replaceChildren(intro, el('p', { class: 'set-band vtool-loading', role: 'status', text: t('drive.loading') }));
      return;
    }
    const again = k.button({ id: 'drive-status-retry', text: t('drive.try_again'), onClick: () => ctx.retry && ctx.retry() });
    const b = k.band({ state: 'bad', text: sentences([t('drive.status_failed'), t('drive.status_failed_hint')]), action: again });
    b.id = 'drive-status-failed';
    host.replaceChildren(intro, b);
    return;
  }
  const s = loadDriveSettings(storage());
  const set = (patch) => saveDriveSettings(storage(), patch);
  const notify = (m) => ctx.toast && ctx.toast(m, true);
  /**
   * Save server settings. `row`: where a refusal is shown (else a toast); `onError(msg)` for a
   * form's result line. Only what was sent goes into the status copy (the PATCH answer is the
   * settings view, not the status shape: review L3); the owner then re-reads the status.
   */
  const save = async (patch, { row: r = null, onError = null } = {}) => {
    try {
      await patchVoiceSettings(patch);
    } catch (e) {
      const msg = e && e.status === 404 ? t('drive.err_settings_missing') : saveErrorText(e);
      if (onError) onError(msg); else if (r) sayRow(r, msg); else notify(msg);
      return false;
    }
    if (r) { sayRow(r, ''); flash(r); }
    mergeInto(st, patch);
    if (ctx.saved) ctx.saved();
    return true;
  };
  const H = helpers(notify);
  const disposers = [];
  const parts = [intro, statusBand(st, state, { admin, openGroup: (id) => openGroupIn(host, id) })];
  const on = state === 'on';

  // ---- Voice chat: the card with what people change.
  const main = [];
  if (admin) main.push(switchRow(st, ctx));
  if (on) {
    main.push(sections.inputModeRow(H, s, set));
    if (admin) main.push(...defaultVoiceRows(st, ctx, save, notify));
    main.push(settingsMicRow(s, set), settingsSpeakerRow(s, set));
    const test = sections.micTest(H, s, ctx);
    disposers.push(test.dispose);
    main.push(test);
  }
  if (main.length) {
    parts.push(K().section({ id: 'drive-group-switch', anchor: 'voice-chat', title: t('drive.group_switch'),
      hint: admin ? sentences([t('drive.group_main_hint'), t('drive.english_only')]) : t('drive.group_input_hint') }, k.card(...main)));
  }

  if (admin && state !== 'on') {
    const missing = Array.isArray(st.missing) ? st.missing : [];
    if (state === 'setup' || (state === 'off' && missing.length)) {
      parts.push(needsSection(st, state));
      // Download the models from here instead of a terminal; a remote recogniser or speaker
      // needs no local models: they can be chosen before anything is downloaded.
      const mg = sections.modelsSection(H, st, { ...ctx, openModels: true });
      disposers.push(mg.dispose);
      parts.push(mg);
      if (state === 'setup') {
        const sctx = { ...ctx, voiceRows: [], extensions: null, notify };
        parts.push(sections.sttSection(H, st, save, sctx), sections.ttsSection(H, st, save, sctx));
      }
    }
  } else if (admin) {
    const sctx = { ...ctx, voiceRows: ttsVoiceRows(st, save, notify), extensions: null, notify };
    parts.push(sections.sttSection(H, st, save, sctx), sections.ttsSection(H, st, save, sctx),
      sections.listeningSection(H, s, set));
    const voices = sections.voicesSection(H, ctx, disposers);
    if (voices) parts.push(voices);
    parts.push(sections.charactersSection(H, st, ctx.bots ? ctx.bots() : [], { ...sctx, setRoster: ctx.setRoster || null,
      patchBot: ctx.patchBot || null }));
    const mg = sections.modelsSection(H, st, sctx);
    disposers.push(mg.dispose);
    parts.push(mg, repliesSection(st, s, set, save, true), connectionSection(s, set, ctx), deviceSection(s, set), statusSection(st));
  } else {
    // A voice user (DisPatch 3.0: a Member; 4.0: a User or Basic): this device's settings and
    // their own recorded voices; nothing that changes the server (the server would refuse it).
    if (on) parts.push(sections.listeningSection(H, s, set));
    const voices = sections.voicesSection(H, ctx, disposers);
    if (voices) parts.push(voices);
    if (on) parts.push(repliesSection(st, s, set, save, false), connectionSection(s, set, ctx), deviceSection(s, set));
  }
  host.replaceChildren(...parts);
  host.paneDispose = () => disposers.forEach((fn) => fn && fn());
}

/** The switch: on/off for everyone; locked with a badge when the server's environment decides. */
function switchRow(st, ctx) {
  const forced = st.forced || null;
  const on = forced === 'on' ? true : forced === 'off' ? false : !!st.switch;
  const cb = uiToggle('drive-switch-input', t('drive.switch'), on, async (v) => {
    cb.disabled = true;
    const ok = ctx.setEnabled ? await ctx.setEnabled(v) : false;
    if (!ok) { cb.checked = !v; cb.disabled = false; }
  });
  const hint = forced === 'on' ? t('drive.switch_forced_on') : forced === 'off' ? t('drive.switch_forced_off') : t('drive.switch_hint');
  const r = srow('drive-switch', t('drive.switch'), hint, [cb]);
  if (forced) {
    cb.disabled = true;
    const b = badge(t('drive.set_by_env', { name: 'DISPATCH_VOICE' }));
    b.classList.add('drive-env-badge');
    (r.querySelector('.ui-setting__label') || r).append(b);
  }
  return r;
}

/** While voice is off or not ready: what it needs, with the commands. */
function needsSection(st, state) {
  const missing = Array.isArray(st.missing) ? st.missing : [];
  const r = srow('drive-setup', state === 'off' ? t('drive.needs_title_off') : t('drive.setup_title'),
    state === 'off' ? t('drive.needs_hint_off') : t('drive.setup_hint'), []);
  r.classList.add('drive-row-block');
  const text = r.querySelector('.ui-setting__text') || r;
  const note = missingNote(missing);
  if (note) text.append(note);
  const steps = setupSteps(missing);
  if (steps.length) {
    text.append(stepsBlock(steps), el('p', { class: 'ui-setting__desc drive-setup-fix', text: t('drive.setup_restart') }));
  } else if (missing.length) {
    text.append(el('p', { class: 'ui-setting__desc drive-setup-fix', text: t('drive.setup_docs') }));
  }
  return K().section({ id: 'drive-group-needs', anchor: 'setup', title: t('drive.group_needs') }, K().card(r));
}

/** Default voice (with ▶) and speaking speed: the two voice rows of the main card. */
function defaultVoiceRows(st, ctx, save, notify) {
  if (!voiceOptions(st).length) return [srow('drive-no-voice', t('drive.voice_none'), t('drive.voice_none_hint'), [])];
  const builtins = Array.isArray(st.builtin_voices) ? st.builtin_voices : [];
  const stock = st.stock_voice || null;
  const own = (st.profiles || []).filter((p) => p.id !== stock);
  const opts = () => voiceOptions(st, { current: st.default_voice || '', placeholder: true });
  const sel = uiSelect('drive-default-voice-select', t('drive.default_voice'), opts(), st.default_voice || '', async (v) => {
    if (!v) return;
    if (await save({ default_voice: v }, { row: r })) { fillSelect(sel, opts(), st.default_voice || v); paintSpeed(); }
    else fillSelect(sel, opts(), st.default_voice || '');
  });
  const r = srow('drive-default-voice', t('drive.default_voice'), t('drive.default_voice_hint'), [sel, previewButton(() => sel.value, notify)]);
  // ONE hint line, written from the roster when it is known: who uses the default, or that nobody does.
  const hintEl = r.querySelector('.ui-setting__desc');
  const bots = (ctx.bots ? ctx.bots() : []).filter((b) => b && b.visible !== false);
  if (hintEl && bots.length && bots.every((b) => typeof b.voice === 'string')) {
    const uses = [...new Set(bots.filter((b) => !b.voice).map((b) => b.name))];   // a household copy shares its name
    // A host with the character Details slot: a character's voice is set on the character.
    const where = ctx.characterSlot ? '_characters' : st.host_profiles === true ? '_profiles' : '';
    hintEl.textContent = uses.length ? t(`drive.voice_users${where}`, { names: listFormat(uses) }) : t(`drive.voice_users_none${where}`);
  }
  const note = !own.length ? (builtins.length ? 'drive.voice_builtin_only' : (stock ? 'drive.voice_stock_only' : null)) : null;
  if (note) sections.rowNote(r, el('p', { class: 'ui-setting__desc drive-note', text: t(note) }));

  // Speaking speed: built-in voices only (a cloned or the stock voice speaks at its own pace).
  const speed = el('input', {
    type: 'range', class: 'drive-range', min: String(SPEED_MIN), max: String(SPEED_MAX), step: '0.05',
    'aria-label': t('drive.speed'), id: 'drive-speed-input',
  });
  const out = el('output', { class: 'drive-range-value', for: 'drive-speed-input' });
  const showSpeed = () => {
    const v = clampSpeed(speed.value);
    out.textContent = Math.abs(v - 1) < 0.001 ? t('drive.speed_normal') : t('drive.speed_value', { x: v.toFixed(2) });
  };
  speed.value = String(clampSpeed(st.speed != null ? st.speed : 1));
  showSpeed();
  speed.addEventListener('input', showSpeed);
  speed.addEventListener('change', () => save({ speed: clampSpeed(speed.value) }, { row: speedRow }));
  const speedRow = srow('drive-speed', t('drive.speed'), t('drive.speed_hint'), [speed, out]);
  function paintSpeed() {
    const cloned = parseVoice(sel.value).kind === 'profile';
    const d = speedRow.querySelector('.ui-setting__desc');
    if (d) d.textContent = cloned ? t('drive.speed_hint_cloned') : t('drive.speed_hint');
  }
  paintSpeed();
  sections.labelBadge(speedRow, sections.envBadge(st, 'speed'));
  if (sections.envOf(st, 'speed')) speed.disabled = true;
  // No built-in voice installed: nothing the speed applies to.
  if (!builtins.length) setGrey(speedRow, t('drive.badge_builtin_only'));
  return [r, speedRow];
}

/** Role-play text and the narrator voice (Text to speech). */
function ttsVoiceRows(st, save, notify) {
  const stock = st.stock_voice || null;
  let rpMode = RP_MODES.includes(st.rp_speech) ? st.rp_speech : 'all';
  const narratorSel = uiSelect('drive-narrator-select', t('drive.narrator_voice'), narratorOptions(st, st.narrator_voice || ''), st.narrator_voice || '', async (v) => {
    if (!(await save({ narrator_voice: v }, { row: narratorRow }))) fillSelect(narratorSel, narratorOptions(st, st.narrator_voice || ''), st.narrator_voice || '');
  });
  const narratorRow = srow('drive-narrator', t('drive.narrator_voice'), t('drive.narrator_voice_hint'),
    [narratorSel, previewButton(() => narratorSel.value || stock || '', notify)]);
  const rpSel = uiSelect('drive-rp-select', t('drive.rp_speech'), rpOptions(), rpMode, async (v) => {
    if (await save({ rp_speech: v }, { row: rpRow })) { rpMode = v; narratorRow.hidden = rpMode !== 'dialogue_narrator'; }
    else rpSel.value = rpMode;
  });
  const rpRow = srow('drive-rp', t('drive.rp_speech'), t('drive.rp_speech_hint'), [rpSel]);
  narratorRow.hidden = rpMode !== 'dialogue_narrator';
  return [rpRow, narratorRow];
}

function settingsMicRow(s, set) {
  const sel = uiSelect('drive-mic-select', t('drive.mic'), [{ value: '', label: t('drive.device_default') }], s.micId, (v) => { set({ micId: v }); flash(r); });
  deviceOptions('audioinput').then((o) => fillSelect(sel, o, o.some((x) => x.value === s.micId) ? s.micId : ''));
  const r = srow('drive-mic', t('drive.mic'), t('drive.mic_hint'), [sel]);
  // Without mediaDevices (a plain http address) the browser lists no microphone.
  if (!sections.micAvailable()) setGrey(r, t('drive.badge_needs_https'));
  return r;
}

function settingsSpeakerRow(s, set) {
  const sel = uiSelect('drive-speaker-select', t('drive.speaker'), [{ value: '', label: t('drive.device_default') }], s.sinkId, (v) => { set({ sinkId: v }); flash(r); });
  const r = srow('drive-speaker', t('drive.speaker'), t('drive.speaker_hint'), [sel]);
  // The capability, not the window width: only a browser with setSinkId lets a page choose where
  // audio plays (the quick sheet uses the same test).
  if (canPickSpeaker()) {
    deviceOptions('audiooutput').then((o) => fillSelect(sel, o, o.some((x) => x.value === s.sinkId) ? s.sinkId : ''));
  } else setGrey(r, t('drive.badge_no_speaker_pick'));
  return r;
}

/** A select row for one device setting (saved in this browser at once). */
function deviceSelect(id, label, hint, options, value, onPick) {
  const sel = uiSelect(`${id}-select`, label, options.map((o) => ({ value: String(o.value), label: o.label })), String(value),
    (v) => { onPick(v); flash(r); });
  const r = srow(id, label, hint, [sel]);
  return r;
}

function deviceToggle(id, label, hint, checked, onPick) {
  const cb = uiToggle(`${id}-input`, label, checked, (v) => { onPick(v); flash(r); });
  const r = srow(id, label, hint, [cb]);
  return r;
}

/** Replies: this device's reply settings, plus (Admin) the two server ones moved out of Status. */
function repliesSection(st, s, set, save, admin) {
  const rows = [
    deviceSelect('drive-reply-length', t('drive.reply_length'), t('drive.reply_length_hint'), replyOptions(), s.replyStyle,
      (v) => set({ replyStyle: v })),
    deviceSelect('drive-follow-up', t('drive.follow_up'), t('drive.follow_up_hint'), followUpOptions(), followUpValue(s.followUp),
      (v) => set({ followUp: v === 'on' ? true : v === 'off' ? false : null })),
    deviceSelect('drive-reactions', t('drive.reactions'), t('drive.reactions_hint'), reactionOptions(), s.reactions,
      (v) => set({ reactions: v })),
    deviceToggle('drive-tones', t('drive.tones'), t('drive.sounds_hint'), s.sounds, (v) => set({ sounds: v })),
  ];
  if (admin) {
    const levels = Array.isArray(st.thinking_levels) && st.thinking_levels.length ? st.thinking_levels : THINKING_LEVELS;
    const cur = THINKING_LEVELS.includes(st.voice_turn_thinking) ? st.voice_turn_thinking : 'off';
    const think = uiSelect('drive-thinking-select', t('drive.thinking'), levels.map((v) => ({ value: v, label: t(`drive.thinking_${v}`) })), cur,
      async (v) => { if (!(await save({ voice_turn_thinking: v }, { row: thinkRow }))) think.value = cur; });
    const thinkRow = srow('drive-thinking', t('drive.thinking'), sentences([t('drive.thinking_hint'), t('drive.group_server_hint')]), [think]);
    rows.push(thinkRow);
    if (typeof st.expressive_tags === 'boolean') {
      const cb = uiToggle('drive-expressive-input', t('vtools.expressive_tags'), st.expressive_tags, async (v) => {
        if (!(await save({ expressive_tags: v }, { row: tagRow }))) cb.checked = !v;
      });
      const tagRow = srow('drive-expressive', t('vtools.expressive_tags'),
        sentences([t('vtools.expressive_tags_hint'), t('drive.group_server_hint')]), [cb]);
      sections.labelBadge(tagRow, sections.envBadge(st, 'expressive_tags'));
      if (sections.envOf(st, 'expressive_tags')) cb.disabled = true;
      rows.push(tagRow);
    }
    rows.push(deviceToggle('drive-show-timings', t('vtools.show_timings'), t('vtools.show_timings_hint'), s.showTimings,
      (v) => set({ showTimings: v })));
  }
  return K().more({ kind: 'sub', id: 'drive-group-replies', anchor: 'replies', title: t('drive.group_replies'),
    hint: t('drive.group_replies_hint') }, K().card(...rows));
}

/** This device: the screen, captions, hanging up when quiet. */
function deviceSection(s, set) {
  return K().more({ kind: 'sub', id: 'drive-group-device', anchor: 'device', title: t('drive.group_this_device'),
    hint: t('drive.group_device_hint') }, K().card(
    deviceToggle('drive-screen-on', t('drive.screen_on'), t('drive.screen_on_hint'), s.screenOn, (v) => set({ screenOn: v })),
    deviceToggle('drive-captions', t('drive.captions'), t('drive.captions_hint'), s.captions, (v) => set({ captions: v })),
    deviceSelect('drive-hangup-quiet', t('drive.hangup_quiet'), t('drive.hangup_quiet_hint'), hangupOptions(), s.hangupQuietMin,
      (v) => set({ hangupQuietMin: Number(v) })),
  ));
}

/** Status: read-only lines an owner reads rather than changes. */
function statusSection(st) {
  const rows = [srow('drive-engine', t('vtools.lab_engine'), engineLine(st), [])];
  const lines = sessionLines(st);
  if (lines.length) rows.push(srow('drive-sessions', t('drive.status_sessions'), sentences(lines), []));
  return K().more({ kind: 'sub', id: 'drive-group-status', anchor: 'status', title: t('drive.group_status_ro'),
    hint: t('drive.group_status_hint') }, K().card(...rows));
}

/** The row/select helpers the section builders (voice-sections.js) are handed: one look, no import cycle. */
function helpers(notify) {
  return {
    k: K(), el, t, srow, badge, greyOut, setGrey, uiSelect, uiToggle, sayRow, flash, fillSelect, previewButton,
    voiceOptions, rpOptions, narratorOptions, voiceJson, patchVoiceSettings, saveErrorText, rigRow, rigStatusLine, notify,
  };
}

/** Open (and scroll to) one character in Settings → Voice → Voices per character. */
export function focusCharacter(root, botId) {
  return sections.focusCharacter(root, botId);
}

/** Connection: when the link is slow, and the phone voice (§5.4, §7.1). */
function connectionSection(s, set, ctx) {
  const card = K().card();
  const android = ctx.android != null ? !!ctx.android : isAndroid();
  let voices = Array.isArray(ctx.voices) ? ctx.voices : [];
  let cur = s;
  const paint = () => {
    const sel = uiSelect('drive-slow-select', t('drive.slow_link'), slowLinkOptions(), cur.slowLink, (v) => {
      cur = set({ slowLink: v });
      paint();
      const again = card.querySelector('#drive-slow-select');
      if (again) again.focus();
      flash(card.querySelector('#drive-slow'));
    });
    const slowRow = srow('drive-slow', t('drive.slow_link'), t('drive.slow_link_hint'), [sel]);
    if (cur.slowLink === 'always_phone') sections.rowNote(slowRow, el('p', { class: 'ui-setting__desc drive-note', text: t('drive.slow_always_hint') }));
    card.replaceChildren(...[slowRow, phoneVoiceRow(cur, set, voices, android)].filter(Boolean));
  };
  paint();
  if (!Array.isArray(ctx.voices)) {
    phoneVoices().then((v) => { if (v.length) { voices = v; paint(); } });
  }
  return K().more({ kind: 'sub', id: 'drive-group-connection', anchor: 'connection', title: t('drive.group_connection'),
    hint: t('drive.group_connection_hint') }, card);
}

function phoneVoiceRow(s, set, voices, android) {
  const lang = language();
  const mode = phoneVoiceRowMode(s.slowLink, { android, voices, lang });
  if (mode === 'hidden') return null;
  if (mode === 'none') return srow('drive-phone-voice', t('drive.phone_voice'), t('drive.phone_voice_none'), []);
  const sample = el('button', {
    type: 'button', class: 'icon-btn drive-preview', title: t('drive.preview'), 'aria-label': t('drive.preview'),
  }, [railIcon(PLAY_ICON)]);
  if (mode === 'android') {
    sample.addEventListener('click', () => speakSample(pickVoice(voices, lang, s.phoneVoice, { android: true })));
    return srow('drive-phone-voice', t('drive.phone_voice'), t('drive.phone_voice_android_hint'), [sample]);
  }
  const choices = phoneVoiceChoices(voices, lang, { android: false });
  const chosen = pickVoice(voices, lang, s.phoneVoice, { android: false });
  // "Alex — English (United States)": the region label has its own parentheses.
  const opts = choices.map((v) => ({ value: v.voiceURI, label: `${v.name} — ${langLabel(v.lang)}` }));
  const sel = uiSelect('drive-phone-voice-select', t('drive.phone_voice'), opts, chosen ? chosen.voiceURI : '', (v) => set({ phoneVoice: v }));
  sample.addEventListener('click', () => speakSample(choices.find((v) => v.voiceURI === sel.value) || chosen));
  return srow('drive-phone-voice', t('drive.phone_voice'), t('drive.phone_voice_hint'), [sel, sample]);
}

// --------------------------------------------------- a character's voice ---

/**
 * The Voice pill on a Bots-tab card of a DisPatch without the character Details slot (1.6.0): it
 * shows the character's voice and is a LINK to Settings → Voice → Voices per character.
 * `openCharacter(botId)` opens that page.
 */
export function botVoicePill(bot, status, onChange, { openCharacter = null } = {}) {
  const st = status || {};
  const voice = typeof bot.voice === 'string' ? bot.voice : '';
  const rp = typeof bot.voice_rp === 'string' ? bot.voice_rp : '';
  const wrap = el('span', { class: 'bm-voice-wrap' });
  const word = el('span', { class: 'bm-voice-word', text: voice ? voiceName(st, voice) : t('drive.bot_voice_badge') });
  const pill = el('button', {
    type: 'button', class: 'bm-safe-btn bm-voice-pill', title: t('drive.bot_voice_title'),
    'aria-label': t('drive.bot_voice_aria', { name: bot.name }),
  }, [railIcon(MIC_ICON), word]);
  pill.classList.toggle('on', !!voice || !!rp);
  pill.addEventListener('click', (e) => {
    e.stopPropagation();
    if (openCharacter) openCharacter(bot.id);
  });
  wrap.append(pill);
  return wrap;
}

/**
 * The "Voice" row of a character's Details (a DisPatch that calls `bots.rowExtra(fn)` with
 * `{surface: 'character-details'}`): ONE standard row, the voice select with ▶ as its control,
 * role-play speech and the two per-bot flags under "More". Voice and role-play speech are the
 * character's own fields: they go through the host's `onChange(patch)` (the host saves the
 * character). The flags are the add-on's (voice.yaml `bots.<id>`) and save through its own
 * settings route, which is the voice Admin's (`canFlags`); anyone else sees them locked.
 *
 * opts: { voiceOn, canFlags, saved(), notify(msg) }
 */
export function characterDetailsRow(bot, status, onChange, { voiceOn = true, canFlags = true, saved = null, notify = null } = {}) {
  const st = status || {};
  const id = `drive-detail-${bot.id}`;
  let voice = typeof bot.voice === 'string' ? bot.voice : '';
  let rp = typeof bot.voice_rp === 'string' ? bot.voice_rp : '';
  const H = helpers(notify || (() => {}));
  const send = async (patch, sel, prev, r) => {
    try {
      await onChange(patch);
      sayRow(r, ''); flash(r);
      return true;
    } catch (e) { sel.value = prev; sayRow(r, saveErrorText(e)); return false; }
  };
  const voiceSel = uiSelect(`${id}-voice`, t('drive.voice'), voiceOptions(st, { withDefault: true, current: voice }), voice, async (v) => {
    if (await send({ voice: v }, voiceSel, voice, r)) voice = v;
  });
  const play = previewButton(() => voiceSel.value || st.default_voice || '', notify);
  const rpSel = uiSelect(`${id}-rp`, t('drive.rp_speech'), rpOptions({ withServerDefault: true }), rp, async (v) => {
    if (await send({ voice_rp: v }, rpSel, rp, rpRow)) rp = v;
  });
  const rpRow = srow(`${id}-rp-row`, t('drive.rp_speech'), t('drive.rp_speech_hint'), [rpSel]);
  const flags = sections.botFlagRows(H, st, bot, { saved }, id);
  if (!canFlags) for (const f of flags) setGrey(f, t('drive.badge_admin_only'));
  const more = K().more({ kind: 'more', id: `${id}-more`, title: t('drive.detail_more') }, K().card(rpRow, ...flags));
  const r = srow(id, t('drive.voice'), t('drive.detail_hint'), [voiceSel, play]);
  r.classList.add('drive-detail-row');
  r.append(more);
  if (!voiceOn) setGrey(r, t('drive.badge_voice_off'));
  return r;
}
