// Settings → Voice, 1.7.0: the drop-downs of the pane (DisPatch UI-STANDARD.md).
//
//   Speech to text      provider, recognition engine, an OpenAI-style server (address, model,
//                       key), the GPU rig (address, token, use it when available)
//   Text to speech      provider, voice engine, role-play speech and the narrator, an
//                       OpenAI-style server, provider plugins
//   Listening           pause before replying, interrupt by talking, interrupt sensitivity
//   Voices you recorded the cloning tool (Admin) or "My voices" (a profile that may clone)
//   Voices per character on a DisPatch with a character Details slot: one line and a link to
//                       Characters; older hosts: one drop-down per character
//   Models              download with progress and cancel, "Installed" once they are in place
//
// Everything here is built from /api/voice/status (providers, health, system, models, keys and
// `settings_env`: the settings the server's ENVIRONMENT decides, shown as "Set by environment"
// and disabled) and saved through PATCH /api/voice/settings. The rig token and the two server
// keys have their own write-only routes: this file never reads one back.
//
// The builders get the page's helpers as `H` (the shell's Settings builders or the add-on's
// copies, plus the row/select helpers of drive-settings.js), so there is one look and no import
// cycle with drive-settings.js (which imports this file).

const Q = new URL(import.meta.url).search;
const { el, t, has, listFormat } = await import(`./shell.js${Q}`);

export const SECTION_ORDER = Object.freeze(['stt', 'tts', 'listening', 'voices', 'characters', 'models',
  'replies', 'connection', 'device', 'status']);

/** Literal keys, so the i18n scan sees them. */
const PROVIDER_NAME = {
  cpu: 'drive.provider_cpu',
  rig: 'drive.provider_rig',
  openai: 'drive.provider_openai',
};

// ---------------------------------------------------------------- helpers --

/** The non-secret values the server reports for the fields edited in place. */
const cfg = (st) => (st && st.config) || {};

/** The environment variable deciding setting `id`, or null. */
export function envOf(st, id) {
  const e = st && st.settings_env;
  return e && typeof e[id] === 'string' ? e[id] : null;
}

/** "Set by environment (DISPATCH_VOICE_SPEED)": a badge for a control the environment decides. */
export function envBadge(st, id) {
  const name = envOf(st, id);
  if (!name) return null;
  return el('span', {
    class: 'ui-badge drive-env-badge', title: t('drive.set_by_env_hint'),
    'data-env': name, text: t('drive.set_by_env', { name }),
  });
}

/** Put a badge on a row's label (after the label text, UI-STANDARD 2). */
export function labelBadge(rowEl, badge) {
  if (!rowEl || !badge) return rowEl;
  (rowEl.querySelector('.ui-setting__label') || rowEl).append(badge);
  return rowEl;
}

/** Add the badge to a row and disable its controls when the environment decides `id`. */
function guard(st, id, rowEl, controls) {
  const badge = envBadge(st, id);
  if (!badge) return rowEl;
  for (const c of controls) { if (c) c.disabled = true; }
  labelBadge(rowEl, badge);
  rowEl.classList.add('drive-env-locked');
  return rowEl;
}

/** One provider name: our three, or the plugin's own. */
export function providerLabel(id, catalog, kind) {
  if (PROVIDER_NAME[id]) return t(PROVIDER_NAME[id]);
  const hit = (catalog || []).find((p) => p.kind === kind && p.id === id);
  return (hit && hit.name) || id;
}

/** [{value,label}] for the provider select of `kind` ('stt' | 'tts'). */
export function providerOptions(st, kind) {
  const cat = (st && st.providers && st.providers.providers) || [];
  const ids = [];
  for (const id of ['cpu', 'rig', 'openai']) ids.push(id);
  for (const p of cat) if (p.kind === kind && !ids.includes(p.id)) ids.push(p.id);
  return ids.map((id) => ({ value: id, label: providerLabel(id, cat, kind) }));
}

/** The provider the server uses now for `kind`. */
export function selectedProvider(st, kind) {
  const sel = st && st.providers && st.providers.selected;
  return (sel && sel[kind]) || 'cpu';
}

/** Is the GPU rig the chosen provider for either direction? */
export function rigChosen(st) {
  return selectedProvider(st, 'stt') === 'rig' || selectedProvider(st, 'tts') === 'rig';
}

/** The health entry for a part of voice (`rig`, `stt_server`, ...), or null while all is fine. */
export function healthOf(st, id) {
  const h = (st && st.health) || [];
  const e = h.find((x) => x && x.id === id);
  return e && e.state !== 'ok' ? e : null;
}

/** A health entry as a note: the reason, then what to do about it. */
export function healthNote(entry) {
  if (!entry) return null;
  const p = el('p', { class: `ui-setting__desc drive-health drive-health-${entry.state}`, role: 'note' });
  p.append(el('span', { text: entry.reason || '' }));
  if (entry.fix) p.append(' ', el('strong', { text: t('drive.health_fix', { fix: entry.fix }) }));
  return p;
}

/** A line under a row's hint (a status, a note). */
export function rowNote(rowEl, node) {
  if (!rowEl || !node) return rowEl;
  (rowEl.querySelector('.ui-setting__text') || rowEl).append(node);
  return rowEl;
}

function textInput(label, value, { type = 'text', placeholder = '', id = null, maxlength = 256 } = {}) {
  return el('input', {
    type, class: 'ui-input drive-text', 'aria-label': label, value: value || '', placeholder, id, maxlength: String(maxlength),
    autocomplete: type === 'password' ? 'new-password' : 'off', spellcheck: 'false', dir: 'ltr',
  });
}

/** Are the speech models in place (no `models` health problem, no download running)? */
export function modelsInstalled(st) {
  const m = (st && st.models) || {};
  if (m.state === 'running') return false;
  return !healthOf(st, 'models') && !(Array.isArray(st && st.missing) && st.missing.some((x) => /^model /.test(String(x))));
}

// ----------------------------------------------- a server form (UI-STANDARD 5b) --

/**
 * One form card for an OpenAI-style speech server: address, model and a write-only key, saved
 * with ONE primary button. `dir` is 'stt' or 'tts'. The address goes through PATCH (the add-on's
 * address checks run there); the key through PUT/DELETE /api/voice/keys/<dir>. The key is never
 * read back: the field says whether one is saved and where it comes from.
 */
export function serverForm(H, st, save, ctx, dir) {
  const k = H.k;
  const ids = dir === 'stt'
    ? { url: 'stt_url', model: 'stt_model', urlHint: 'drive.stt_url_hint', modelPh: 'whisper-1' }
    : { url: 'hq_url', model: 'hq_model', urlHint: 'drive.hq_url_hint', modelPh: 'tts-1' };
  const pre = `drive-${dir}`;
  const c = cfg(st);
  const key = ((st && st.keys) || {})[dir] || null;
  const res = k.result();
  res.id = `${pre}-server-result`;
  let saved = { url: c[ids.url] || '', model: c[ids.model] || '' };
  const url = textInput(t('drive.server_url'), saved.url, { type: 'url', placeholder: 'http://', id: `${pre}-url-input` });
  const model = textInput(t('drive.server_model'), saved.model, { placeholder: ids.modelPh, id: `${pre}-model-input`, maxlength: 96 });
  const keyIn = textInput(t('drive.server_key'), '', { type: 'password', id: `${pre}-key-input`, maxlength: 512,
    placeholder: key && key.set ? t('drive.key_saved_placeholder') : t('drive.key_none_placeholder') });
  const urlRow = guard(st, ids.url, H.srow(`${pre}-url`, t('drive.server_url'), t(ids.urlHint), [url]), [url]);
  const modelRow = guard(st, ids.model, H.srow(`${pre}-model`, t('drive.server_model'), '', [model]), [model]);
  const keyRow = H.srow(`${pre}-key`, t('drive.server_key'), t('drive.server_key_hint'), [keyIn]);
  rowNote(urlRow, healthNote(healthOf(st, `${dir}_server`)));
  const envKey = key && key.source === 'env';
  // A saved key is only ever sent to the server it was saved for (providers.speech_key): after the
  // address changed it says so, with the next step, instead of quietly going unused.
  const otherNote = el('p', { class: 'ui-setting__desc drive-note', id: `${pre}-key-other-note`,
    text: t('drive.key_other_server_hint') });
  const otherPill = k.pill('warn', t('drive.key_other_server'));
  otherPill.id = `${pre}-key-other`;
  const paintOther = (on) => {
    otherPill.hidden = !on;
    otherNote.hidden = !on;
  };
  labelBadge(keyRow, otherPill);
  rowNote(keyRow, otherNote);
  paintOther(!!(key && key.set && key.other_server));
  if (envKey) {
    keyIn.disabled = true;
    keyIn.placeholder = t('drive.key_env_placeholder');
    labelBadge(keyRow, el('span', { class: 'ui-badge drive-env-badge', 'data-env': key.env || '', title: t('drive.set_by_env_hint'),
      text: t('drive.set_by_env', { name: key.env || '' }) }));
  }
  const all = [url, model, keyIn];
  const go = k.button({ id: `${pre}-server-save`, kind: 'primary', text: t('drive.server_save'), onClick: () => submit() });
  const drop = (key && key.set && !envKey) ? k.button({ id: `${pre}-key-remove`, kind: 'danger', text: t('drive.key_remove'),
    onClick: () => removeKey() }) : null;
  for (const i of all) i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go.click(); } });
  async function submit() {
    res.clear();
    const patch = {};
    const u = url.value.trim();
    const m = model.value.trim();
    if (!url.disabled && u !== saved.url) patch[ids.url] = u;
    if (!model.disabled && m !== saved.model) patch[ids.model] = m;
    const typed = keyIn.disabled ? '' : keyIn.value.trim();
    if (!Object.keys(patch).length && !typed) { res.say(t('drive.server_nothing'), null); return; }
    go.disabled = true;
    let ok = true;
    if (typed) {
      // The key and its address in ONE request: the server saves the key bound to this address,
      // then the address, and puts the old key back if the address is refused. A refused key
      // changes nothing, so nothing else is sent.
      const body = { key: typed };
      if (ids.url in patch) body.url = patch[ids.url];
      try {
        await H.voiceJson(`/api/voice/keys/${dir}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body) });
        keyIn.value = '';                              // the browser keeps nothing
        keyIn.placeholder = t('drive.key_saved_placeholder');
        paintOther(false);
        if (ids.url in patch) { saved = { ...saved, url: patch[ids.url] }; delete patch[ids.url]; }
      } catch (e) { ok = false; res.say(H.saveErrorText(e), false); }
    }
    if (ok && Object.keys(patch).length) {
      ok = await save(patch, { quiet: true, onError: (msg) => res.say(msg, false) });
      if (ok) {
        saved = { url: patch[ids.url] ?? saved.url, model: patch[ids.model] ?? saved.model };
        // A saved key does not follow a new address to another server.
        if (ids.url in patch && key && key.set && !envKey && !typed) paintOther(true);
      }
    }
    go.disabled = false;
    if (ok) { res.say(t('drive.server_saved'), true); if (ctx.saved) ctx.saved(); }
  }
  async function removeKey() {
    drop.disabled = true;
    try {
      await H.voiceJson(`/api/voice/keys/${dir}`, { method: 'DELETE' });
      keyIn.placeholder = t('drive.key_none_placeholder');
      paintOther(false);
      drop.remove();
      res.say(t('drive.key_removed'), true);
      if (ctx.saved) ctx.saved();
    } catch (e) { drop.disabled = false; res.say(H.saveErrorText(e), false); }
  }
  const box = el('div', { class: 'drive-form', id: `${pre}-server` }, [
    el('h4', { class: 'set-card-title', text: t('drive.server_title') }),
    k.card(urlRow, modelRow, keyRow, el('div', { class: 'ui-setting drive-form-actions' }, [k.actions(go, drop), res])),
  ]);
  return box;
}

// ------------------------------------------------------- speech to text --

/** The GPU rig: a form card (address + token, one Save) and a card with "use it when available". */
export function rigBlock(H, st, save, ctx) {
  const k = H.k;
  const rg = (st && st.rig) || {};
  const chosen = rigChosen(st);
  const res = k.result();
  res.id = 'drive-rig-result';
  let savedUrl = cfg(st).rig_url || '';
  const url = textInput(t('drive.rig_url'), savedUrl, { placeholder: 'wss://', id: 'drive-rig-url-input' });
  const tok = textInput(t('drive.rig_token'), '', { type: 'password', id: 'drive-rig-token-input', maxlength: 512,
    placeholder: t('drive.rig_token_placeholder') });
  const urlRow = guard(st, 'rig.url', H.srow('drive-rig-url', t('drive.rig_url'), t('drive.rig_url_hint'), [url]), [url]);
  rowNote(urlRow, healthNote(healthOf(st, 'rig')));
  const tokRow = H.srow('drive-rig-token', t('drive.rig_token'), t('drive.rig_token_hint'), [tok]);
  const state = el('p', { class: 'ui-setting__desc drive-note', id: 'drive-rig-token-state' });
  rowNote(tokRow, state);
  let source = rg.token || (ctx.rigToken && ctx.rigToken.source) || null;
  const go = k.button({ id: 'drive-rig-save', kind: 'primary', text: t('drive.rig_save'), onClick: () => submit() });
  const del = k.button({ id: 'drive-rig-token-remove', kind: 'danger', text: t('drive.rig_token_remove'), onClick: () => remove() });
  const paint = () => {
    state.textContent = source === 'env' ? t('drive.rig_token_env') : source ? t('drive.rig_token_set') : t('drive.rig_token_none');
    del.hidden = !source || source === 'env';
  };
  paint();
  if (source === 'env') tok.disabled = true;
  for (const i of [url, tok]) i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go.click(); } });
  async function submit() {
    res.clear();
    const u = url.value.trim();
    const v = tok.disabled ? '' : tok.value.trim();
    const wantUrl = !url.disabled && u !== savedUrl;
    if (!wantUrl && !v) { res.say(t('drive.server_nothing'), null); return; }
    go.disabled = true;
    let ok = true;
    if (wantUrl) {
      ok = await save({ rig: { url: u } }, { quiet: true, onError: (msg) => res.say(msg, false) });
      if (ok) savedUrl = u;
    }
    if (ok && v) {
      try {
        await H.voiceJson('/api/voice/rig/token', { method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: v }) });
        tok.value = '';                       // the browser keeps nothing
        source = 'file';
        paint();
      } catch (e) { ok = false; res.say(H.saveErrorText(e), false); }
    }
    go.disabled = false;
    if (ok) { res.say(t('drive.rig_saved'), true); if (ctx.saved) ctx.saved(); }
  }
  async function remove() {
    del.disabled = true;
    try {
      await H.voiceJson('/api/voice/rig/token', { method: 'DELETE' });
      source = null;
      paint();
      res.say(t('drive.key_removed'), true);
      if (ctx.saved) ctx.saved();
    } catch (e) { res.say(H.saveErrorText(e), false); }
    del.disabled = false;
  }
  const form = k.card(urlRow, tokRow, el('div', { class: 'ui-setting drive-form-actions' }, [k.actions(go, del), res]));
  const toggleRow = H.rigRow(st, save);
  if (toggleRow) guard(st, 'rig.enabled', toggleRow, [toggleRow.querySelector('input')]);
  if (!chosen) {
    // Set up on the provider select first: these rows only apply once the rig is chosen.
    for (const r of [urlRow, tokRow, toggleRow]) if (r) H.greyOut(r, t('drive.badge_rig_not_chosen'));
    go.disabled = true;
    // Remove stays reachable: revoking a stored secret never waits for choosing the rig.
  }
  return el('div', { class: 'drive-form', id: 'drive-rig-block' }, [
    el('h4', { class: 'set-card-title', text: t('drive.rig_title') }),
    form,
    toggleRow ? k.card(toggleRow) : null,
    el('p', { class: 'dev-group-hint drive-rig-shared', text: t('drive.rig_shared_note') }),
  ]);
}

/** A provider select: the rig is rig.enabled; any other choice turns the rig off. */
function providerRow(H, st, save, ctx, kind) {
  const cur = selectedProvider(st, kind);
  const sel = H.uiSelect(`drive-${kind}-provider`, t('drive.provider'), providerOptions(st, kind), cur, async (v) => {
    const key = kind === 'stt' ? 'stt_provider' : 'tts_provider';
    const patch = v === 'rig' ? { rig: { enabled: true } }
      : { [key]: v, ...((st.rig && st.rig.enabled) ? { rig: { enabled: false } } : {}) };
    if (!(await save(patch, { row: r }))) sel.value = cur;
    else if (ctx.rebuild) ctx.rebuild();
  });
  const r = H.srow(`drive-${kind}-provider-row`, t('drive.provider'), t(`drive.provider_hint_${kind}`), [sel]);
  rowNote(r, healthNote(healthOf(st, `${kind}_provider`)));        // a provider voice chats do not use (yet)
  return guard(st, `${kind}_provider`, r, [sel]);
}

/** A key saved for the speech server while another provider is chosen: its state and Remove
 *  stay here, so a stored secret can always be revoked. */
export function savedKeyCard(H, st, ctx, dir) {
  const key = ((st && st.keys) || {})[dir];
  if (!key || !key.set || key.source === 'env') return null;
  const k = H.k;
  const pre = `drive-${dir}`;
  const res = k.result();
  res.id = `${pre}-key-result`;
  const drop = k.button({ id: `${pre}-key-remove`, kind: 'danger', text: t('drive.key_remove'), onClick: async () => {
    drop.disabled = true;
    try {
      await H.voiceJson(`/api/voice/keys/${dir}`, { method: 'DELETE' });
      row.querySelector('.ui-setting__desc').textContent = t('drive.key_none_placeholder');
      drop.remove();
      res.say(t('drive.key_removed'), true);
      if (ctx.saved) ctx.saved();
    } catch (e) { drop.disabled = false; res.say(H.saveErrorText(e), false); }
  } });
  const row = H.srow(`${pre}-key`, t('drive.server_key'), t('drive.key_saved_away_hint'), []);
  return k.card(row, el('div', { class: 'ui-setting drive-form-actions' }, [k.actions(drop), res]));
}

export function sttSection(H, st, save, ctx) {
  const k = H.k;
  const cur = selectedProvider(st, 'stt');
  const rows = [providerRow(H, st, save, ctx, 'stt')];
  const engines = [{ value: 'parakeet', label: t('drive.stt_parakeet') }, { value: 'moonshine', label: t('drive.stt_moonshine') }];
  const engVal = (st.rt && st.rt.stt) || 'parakeet';
  const eng = H.uiSelect('drive-stt-engine', t('drive.stt_engine'), engines, engVal, async (v) => {
    if (!(await save({ rt: { stt_engine: v } }, { row: engRow }))) eng.value = engVal;
  });
  const engRow = guard(st, 'rt.stt_engine', H.srow('drive-stt-engine-row', t('drive.stt_engine'), t('drive.stt_engine_hint'), [eng]), [eng]);
  // A speech server does the recognising itself (stt.remote_engine): the local engine is not used.
  if (cur === 'openai') H.greyOut(engRow, t('drive.badge_not_with_server'));
  rows.push(engRow);
  const parts = [k.card(...rows)];
  if (cur === 'openai') parts.push(serverForm(H, st, save, ctx, 'stt'));
  else { const kc = savedKeyCard(H, st, ctx, 'stt'); if (kc) parts.push(kc); }
  parts.push(rigBlock(H, st, save, ctx));
  return k.more({ kind: 'sub', id: 'drive-group-stt', anchor: 'stt', title: t('drive.group_stt'), hint: t('drive.group_stt_hint'),
    open: !!ctx.openStt }, ...parts);
}

// ------------------------------------------------------- text to speech --

export function ttsSection(H, st, save, ctx) {
  const k = H.k;
  const cur = selectedProvider(st, 'tts');
  const rows = [providerRow(H, st, save, ctx, 'tts')];
  const known = ['auto', 'chatterbox', 'minimax'];
  const engines = [...known, ...((st.tts_engines || []).filter((e) => !known.includes(e)))];
  const labelOf = (e) => (has(`drive.tts_${e}`) ? t(`drive.tts_${e}`) : e);
  // This computer's engine speaks for the rig and a speech server too whenever they fail
  // (tts.FallbackTTS, RigTTSProvider): it applies with every provider, so it is always shown.
  const eng = H.uiSelect('drive-tts-engine', t('drive.tts_engine'), engines.map((e) => ({ value: e, label: labelOf(e) })), st.tts || 'auto',
    async (v) => { if (!(await save({ tts_engine: v }, { row: engRow }))) eng.value = st.tts || 'auto'; });
  const engRow = guard(st, 'tts_engine', H.srow('drive-tts-engine-row', t('drive.tts_engine'), t('drive.tts_engine_hint'), [eng]), [eng]);
  rows.push(engRow, ...(ctx.voiceRows || []));
  const parts = [k.card(...rows)];
  if (cur === 'openai') parts.push(serverForm(H, st, save, ctx, 'tts'));
  else { const kc = savedKeyCard(H, st, ctx, 'tts'); if (kc) parts.push(kc); }
  if (cur === 'rig') parts.push(el('p', { class: 'dev-group-hint drive-rig-shared', text: t('drive.rig_shared_tts') }));
  parts.push(pluginsBlock(H, st, save, ctx));
  return k.more({ kind: 'sub', id: 'drive-group-tts', anchor: 'tts', title: t('drive.group_tts'), hint: t('drive.group_tts_hint') }, ...parts);
}

/** Provider plugins found on the server: a switch each (applies after a restart). */
export function pluginsBlock(H, st, save, ctx) {
  const k = H.k;
  const list = (st.providers && st.providers.plugins) || [];
  if (!ctx.extensions) ctx.extensions = [...(cfg(st).extensions || [])];
  const enabled = new Set(ctx.extensions);
  const rows = [];
  const note = el('p', { class: 'dev-group-hint drive-plugins-restart', text: t('drive.plugins_restart'), hidden: '' });
  if (!list.length) rows.push(H.srow('drive-plugins-none', t('drive.plugin_none'), t('drive.plugins_hint'), []));
  for (const p of list) {
    if (p.source === 'env') {
      // Loaded from the server's environment (DISPATCH_VOICE_EXTENSIONS): on, and not ours to switch.
      const cb = H.uiToggle(`drive-plugin-${p.name}`, t('drive.plugin_enable', { name: p.name }), true, () => {});
      const hint = [t('drive.plugin_env'), p.name === 'kokoro' ? t('drive.plugin_gpl') : ''].filter(Boolean).join(' ');
      const r = H.srow(`drive-plugin-row-${p.name}`, p.name, hint, [cb]);
      cb.disabled = true;
      labelBadge(r, el('span', { class: 'ui-badge drive-env-badge', 'data-env': 'DISPATCH_VOICE_EXTENSIONS',
        text: t('drive.set_by_env', { name: 'DISPATCH_VOICE_EXTENSIONS' }) }));
      rows.push(r);
      continue;
    }
    const on = enabled.has(p.name) || !!p.enabled;
    const cb = H.uiToggle(`drive-plugin-${p.name}`, t('drive.plugin_enable', { name: p.name }), on, async (v) => {
      cb.disabled = true;
      const next = new Set(ctx.extensions || []);
      if (v) next.add(p.name); else next.delete(p.name);
      const ok = await save({ extensions: [...next] }, { row: r });
      cb.disabled = false;
      if (!ok) { cb.checked = !v; return; }
      ctx.extensions = [...next];
      note.hidden = false;
    });
    const r = H.srow(`drive-plugin-row-${p.name}`, p.name, p.name === 'kokoro' ? t('drive.plugin_gpl') : '', [cb]);
    labelBadge(r, H.badge(t('drive.badge_restart')));
    rows.push(r);
  }
  const card = k.card(...rows);
  const ctl = [...card.querySelectorAll('input')];
  const envName = envOf(st, 'extensions');
  if (envName) for (const r of rows) guard(st, 'extensions', r, ctl);
  return el('div', { class: 'drive-form', id: 'drive-plugins' }, [
    el('h4', { class: 'set-card-title', id: 'drive-plugins-row', text: t('drive.plugins_title') }),
    el('p', { class: 'dev-group-hint', text: t('drive.plugins_hint') }),
    card, note,
  ]);
}

// ----------------------------------------------------------------- models --

/** Download / progress / cancel, "Installed" when in place, and the one-time folder move. */
export function modelsSection(H, st, ctx) {
  const k = H.k;
  const m = (st && st.models) || {};
  const bar = el('progress', { class: 'drive-progress', max: '100', value: String(m.percent || 0), id: 'drive-models-progress',
    'aria-label': t('drive.models_title') });
  const line = el('p', { class: 'ui-setting__desc drive-note', id: 'drive-models-line', role: 'status' });
  const go = k.button({ id: 'drive-models-download', text: t('drive.models_download'), onClick: () => start() });
  const stop = k.button({ id: 'drive-models-cancel', text: t('drive.models_cancel'), onClick: () => cancel() });
  const installed = k.pill('ok', t('drive.models_installed'));
  installed.id = 'drive-models-installed';
  let timer = null;
  let have = modelsInstalled(st);
  const paint = (s) => {
    const running = s.state === 'running';
    bar.hidden = !running;
    bar.value = s.percent || 0;
    stop.hidden = !running;
    go.hidden = running || have;
    installed.hidden = running || !have;
    if (running) line.textContent = t('drive.models_progress', { file: s.file || '…', pct: Math.round(s.percent || 0) });
    else if (s.state === 'done') line.textContent = s.restart_required ? `${t('drive.models_done')} ${t('drive.models_restart')}` : t('drive.models_done');
    else if (s.state === 'cancelled') line.textContent = t('drive.models_cancelled');
    else if (s.state === 'failed') line.textContent = t('drive.models_failed', { error: s.error || '' });
    else line.textContent = have ? t('drive.models_ready') : t('drive.models_missing');
  };
  const poll = async () => {
    try {
      const s = await H.voiceJson('/api/voice/models/status');
      if (s.state === 'done') have = true;
      paint(s);
      if (s.state === 'running') timer = setTimeout(poll, 700);
      else { timer = null; if (s.state === 'done' && ctx.saved) ctx.saved(); }
    } catch { timer = null; }
  };
  async function start() {
    go.disabled = true;
    try {
      const s = await H.voiceJson('/api/voice/models/fetch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      paint(s);
      timer = setTimeout(poll, 700);
    } catch (e) {
      line.textContent = H.saveErrorText(e);
    }
    go.disabled = false;
  }
  async function cancel() {
    stop.disabled = true;
    try { paint(await H.voiceJson('/api/voice/models/cancel', { method: 'POST' })); } catch { /* finished meanwhile */ }
    stop.disabled = false;
  }
  paint(m);
  if (m.state === 'running') timer = setTimeout(poll, 400);
  const r = H.srow('drive-models', t('drive.models_title'), t('drive.models_hint'), [installed, go, stop]);
  rowNote(r, line);
  rowNote(r, bar);
  const rows = [r];
  const lay = m.layout || {};
  if (lay.legacy) {
    const mv = k.button({ id: 'drive-models-move', text: t('drive.models_move'), onClick: async () => {
      mv.disabled = true;
      try {
        await H.voiceJson('/api/voice/models/migrate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"dry_run":false}' });
        H.sayRow(mr, '');
        if (ctx.toast) ctx.toast(t('drive.models_moved'));
        if (ctx.saved) ctx.saved();
      } catch (e) { H.sayRow(mr, H.saveErrorText(e)); }
      mv.disabled = false;
    } });
    const mr = H.srow('drive-models-legacy', t('drive.models_legacy'), t('drive.models_legacy_hint'), [mv]);
    rows.push(mr);
  }
  const sys = ((st && st.system) || []).filter((x) => !x.ok);
  for (const s of sys) {
    const sr = H.srow(`drive-system-${String(s.id).replace(/[^a-z0-9_-]/gi, '')}`, t('drive.system_missing', { name: s.id, use: s.required_for }), '', []);
    rowNote(sr, el('p', { class: 'ui-setting__desc' }, [el('code', { dir: 'ltr', text: s.fix })]));
    rows.push(sr);
  }
  const g = k.more({ kind: 'sub', id: 'drive-group-models', anchor: 'models', title: t('drive.group_models'),
    hint: t('drive.group_models_hint'), open: !!ctx.openModels }, k.card(...rows));
  g.dispose = () => { if (timer) clearTimeout(timer); };
  return g;
}

// -------------------------------------------------- input and the mic test --

/** The three ways to talk, over two device switches: autoListen (off = push to talk) and typedInput. */
export function inputMode(s) {
  if (s.typedInput) return 'type';
  return s.autoListen ? 'hands_free' : 'push_to_talk';
}
export function inputModePatch(mode) {
  if (mode === 'type') return { typedInput: true };
  return { typedInput: false, autoListen: mode === 'hands_free' };
}

/** "How you talk": hands-free, push to talk, or type and speak (a select: the options need no sentence). */
export function inputModeRow(H, s, set) {
  const modes = [{ value: 'hands_free', label: t('drive.mode_hands_free') }, { value: 'push_to_talk', label: t('drive.mode_push_to_talk') },
    { value: 'type', label: t('drive.mode_type') }];
  const sel = H.uiSelect('drive-input-mode-select', t('drive.input_mode'), modes, inputMode(s), (v) => { set(inputModePatch(v)); H.flash(r); });
  const r = H.srow('drive-input-mode', t('drive.input_mode'), t('drive.input_mode_hint'), [sel]);
  return r;
}

/** Can this page reach a microphone at all (https, a browser with mediaDevices)? */
export function micAvailable() {
  return !!(globalThis.navigator && navigator.mediaDevices);
}

/** Level meter + latency readout for the chosen microphone. Pure DOM + Web Audio. */
export function micTest(H, s, ctx) {
  const meter = el('meter', { class: 'drive-meter', min: '0', max: '1', value: '0', id: 'drive-mic-meter', 'aria-label': t('drive.mic_test') });
  const out = el('p', { class: 'ui-setting__desc drive-note', id: 'drive-mic-out', role: 'status' });
  const lat = el('p', { class: 'ui-setting__desc drive-note', id: 'drive-mic-latency' });
  const btn = H.k.button({ id: 'drive-mic-test', text: t('drive.mic_test_start'), onClick: () => (running ? stopTest() : startTest()) });
  let running = false;
  let stream = null;
  let ac = null;
  let raf = 0;
  let peak = 0;
  async function startTest() {
    const md = globalThis.navigator && navigator.mediaDevices;
    if (!md || !md.getUserMedia) { out.textContent = t('drive.err_https'); return; }
    try {
      stream = await md.getUserMedia({ audio: s.micId ? { deviceId: { exact: s.micId } } : true });
    } catch { out.textContent = t('drive.err_mic_denied'); return; }
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) { out.textContent = t('drive.err_https'); stopTest(); return; }
    ac = new AC();
    const src = ac.createMediaStreamSource(stream);
    const an = ac.createAnalyser();
    an.fftSize = 1024;
    src.connect(an);
    const buf = new Float32Array(an.fftSize);
    running = true;
    peak = 0;
    btn.textContent = t('drive.mic_test_stop');
    const base = Number.isFinite(ac.baseLatency) ? ac.baseLatency : 0;
    const outl = Number.isFinite(ac.outputLatency) ? ac.outputLatency : 0;
    lat.textContent = t('drive.mic_latency', { ms: Math.round((base + outl) * 1000) });
    const t0 = Date.now();
    const tick = () => {
      if (!running) return;
      an.getFloatTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
      const rms = Math.sqrt(sum / buf.length);
      const level = Math.min(1, rms * 6);
      meter.value = level;
      peak = Math.max(peak, level);
      out.textContent = peak > 0.08 ? t('drive.mic_test_hearing') : t('drive.mic_test_silent');
      if (Date.now() - t0 > 15000) { stopTest(); return; }   // never leave the microphone open
      raf = requestAnimationFrame ? requestAnimationFrame(tick) : setTimeout(tick, 50);
    };
    tick();
    measureServer();
  }
  function stopTest() {
    running = false;
    if (raf && globalThis.cancelAnimationFrame) cancelAnimationFrame(raf);
    if (stream) for (const tr of stream.getTracks()) tr.stop();
    if (ac && ac.close) ac.close().catch(() => {});
    stream = null; ac = null;
    meter.value = 0;
    btn.textContent = t('drive.mic_test_start');
  }
  async function measureServer() {
    const t0 = performance.now();
    try {
      await H.voiceJson('/api/voice/settings/schema');
      const ms = Math.round(performance.now() - t0);
      lat.textContent = `${lat.textContent} · ${t('drive.mic_server_rtt', { ms })}`.replace(/^ · /, '');
    } catch { /* the readout stays audio-only */ }
  }
  const r = H.srow('drive-mic-test-row', t('drive.mic_test'), t('drive.mic_test_hint'), [meter, btn]);
  rowNote(r, out);
  rowNote(r, lat);
  // Without mediaDevices (a plain http address) the browser offers no microphone at all.
  if (!micAvailable()) H.greyOut(r, t('drive.badge_needs_https'));
  r.dispose = stopTest;
  return r;
}

/** Listening: pause before replying, interrupt by talking, interrupt sensitivity (this device). */
export function listeningSection(H, s, set) {
  const k = H.k;
  const pat = H.uiSelect('drive-patience-select', t('drive.patience'), ['quick', 'normal', 'patient'].map((v) => ({ value: v, label: t(`drive.patience_${v}`) })),
    s.patience, (v) => { set({ patience: v }); H.flash(pr); });
  const pr = H.srow('drive-patience', t('drive.patience'), t('drive.patience_hint'), [pat]);
  const sens = H.uiSelect('drive-interrupt-select', t('drive.interrupt_sensitivity'), ['low', 'normal', 'high'].map((v) => ({ value: v, label: t(`drive.interrupt_${v}`) })),
    s.interruptSensitivity, (v) => { set({ interruptSensitivity: v }); H.flash(sr); });
  const sr = H.srow('drive-interrupt-sensitivity', t('drive.interrupt_sensitivity'), t('drive.interrupt_sensitivity_hint'), [sens]);
  // With "Interrupt by talking" off the server ignores the microphone while a reply plays
  // (session._feed_detector), so the sensitivity has nothing to judge.
  const paintSens = (on) => H.setGrey(sr, on ? null : t('drive.badge_needs_barge_in'));
  const bi = H.uiToggle('drive-barge-in-input', t('drive.barge_in'), s.bargeIn, (v) => { set({ bargeIn: v }); paintSens(v); H.flash(br); });
  const br = H.srow('drive-barge-in', t('drive.barge_in'), t('drive.barge_in_hint'), [bi]);
  paintSens(s.bargeIn);
  return k.more({ kind: 'sub', id: 'drive-group-listening', anchor: 'listening', title: t('drive.group_listening'),
    hint: t('drive.group_listening_hint') }, k.card(pr, br, sr));
}

/** Voices you recorded: the cloning tool for an Admin, "My voices" for a profile that may clone. */
export function voicesSection(H, ctx, disposers) {
  const k = H.k;
  if (typeof ctx.myVoices === 'function') {
    const mine = el('div', { class: 'vtool-voices drive-my-voices', id: 'drive-my-voices' });
    const off = ctx.myVoices(mine);
    if (typeof off === 'function') disposers.push(off);
    return k.more({ kind: 'sub', id: 'drive-group-my-voices', anchor: 'voices-mine', title: t('drive.group_recorded'),
      hint: t('drive.group_recorded_hint') }, mine);
  }
  if (!ctx.cloning) return null;
  const open = k.button({ id: 'dev-voices-open', text: t('drive.manage_voices_open'), onClick: () => ctx.openCloning && ctx.openCloning() });
  return k.more({ kind: 'sub', id: 'drive-group-voices', anchor: 'voices-mine', title: t('drive.group_recorded'),
    hint: t('drive.group_recorded_hint') },
  k.card(H.srow('drive-manage-voices', t('drive.manage_voices'), t('drive.manage_voices_hint'), [open])));
}

// ------------------------------------------------------ voices per character --

/**
 * Save a bot's voice / role-play mode. On a DisPatch with the one character edit route
 * (PATCH /api/characters/{id}, 4.2 and later: `ctx.characterRoute`) only that character is
 * sent; an older one gets the whole roster through PUT /api/bots/order (it keeps the order of
 * the bots it is sent). Returns the roster when the server answered with one, else [].
 */
export async function setBotFields(H, botId, fields, { characterRoute = false } = {}) {
  if (characterRoute) {
    await H.voiceJson(`/api/characters/${encodeURIComponent(botId)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fields) });
    return [];
  }
  const r = await H.voiceJson('/api/bots/all');
  const bots = Array.isArray(r) ? r : (r && r.bots) || [];
  if (!bots.some((b) => b && b.id === botId)) throw new Error('unknown bot');
  const payload = bots.map((b, i) => (b.id === botId ? { id: b.id, order: i, ...fields } : { id: b.id, order: i }));
  const out = await H.voiceJson('/api/bots/order', { method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ bots: payload }) });
  return (out && out.bots) || [];
}

/** The two per-bot flags (voice.yaml `bots.<id>`), saved by the add-on itself. */
export function botFlagRows(H, st, bot, ctx, idBase) {
  const per = (st.bots && st.bots[bot.id]) || {};
  const flag = async (key, cb, r, v) => {
    cb.disabled = true;
    try {
      await H.patchVoiceSettings({ bots: { [bot.id]: { [key]: v } } });
      per[key] = v; H.sayRow(r, ''); H.flash(r);
      if (ctx.saved) ctx.saved();
    } catch (e) { cb.checked = !v; H.sayRow(r, H.saveErrorText(e)); }
    cb.disabled = false;
  };
  const bc = H.uiToggle(`${idBase}-bc-input`, t('drive.bot_backchannel'), per.backchannel === true, (v) => flag('backchannel', bc, bcr, v));
  const bcr = H.srow(`${idBase}-bc`, t('drive.bot_backchannel'), t('drive.bot_backchannel_hint'), [bc]);
  const fu = H.uiToggle(`${idBase}-fu-input`, t('drive.bot_follow_up'), per.follow_up !== false, (v) => flag('follow_up', fu, fur, v));
  const fur = H.srow(`${idBase}-fu`, t('drive.bot_follow_up'), t('drive.bot_follow_up_hint'), [fu]);
  return [bcr, fur];
}

export function characterRow(H, st, bot, ctx) {
  const id = `drive-char-${bot.id}`;
  const per = (st.bots && st.bots[bot.id]) || {};
  let voice = typeof bot.voice === 'string' ? bot.voice : '';
  let rp = typeof bot.voice_rp === 'string' ? bot.voice_rp : '';
  const saveField = async (fields, r, revert) => {
    try {
      const bots = await setBotFields(H, bot.id, fields, { characterRoute: !!ctx.characterRoute });
      if (bots.length && ctx.setRoster) ctx.setRoster(bots);
      else if (ctx.patchBot) ctx.patchBot(bot.id, fields);
      H.sayRow(r, ''); H.flash(r);
      return true;
    } catch (e) { revert(); H.sayRow(r, H.saveErrorText(e)); return false; }
  };
  const voiceSel = H.uiSelect(`${id}-voice-select`, t('drive.voice'), H.voiceOptions(st, { withDefault: true, current: voice }), voice, async (v) => {
    const prev = voice;
    if (await saveField({ voice: v }, vr, () => { voiceSel.value = prev; })) voice = v;
  });
  const vr = H.srow(`${id}-voice`, t('drive.voice'), '', [voiceSel, H.previewButton(() => voiceSel.value || st.default_voice || '', ctx.notify)]);
  const rpSel = H.uiSelect(`${id}-rp-select`, t('drive.rp_speech'), H.rpOptions({ withServerDefault: true }), rp, async (v) => {
    const prev = rp;
    if (await saveField({ voice_rp: v }, rr, () => { rpSel.value = prev; })) rp = v;
  });
  const rr = H.srow(`${id}-rp`, t('drive.rp_speech'), '', [rpSel]);
  let locked = typeof per.locked_voice === 'string' ? per.locked_voice : '';
  let lockedRow = null;
  // DisPatch 4.0 (`host_profiles`) has no locked devices: the locked voice is inert there, so no picker.
  if (st.host_profiles !== true) {
    const lockedSel = H.uiSelect(`${id}-locked-select`, t('drive.bot_locked_voice'),
      [{ value: '', label: t('drive.bot_locked_voice_same') }, ...H.voiceOptions(st, { current: locked })], locked, async (v) => {
        lockedSel.disabled = true;
        try { await H.patchVoiceSettings({ bots: { [bot.id]: { locked_voice: v } } }); locked = v; per.locked_voice = v; H.sayRow(lockedRow, ''); }
        catch (e) { lockedSel.value = locked; H.sayRow(lockedRow, H.saveErrorText(e)); }
        lockedSel.disabled = false;
      });
    lockedRow = H.srow(`${id}-locked`, t('drive.bot_locked_voice'), t('drive.bot_locked_voice_hint'),
      [lockedSel, H.previewButton(() => lockedSel.value || voiceSel.value || st.default_voice || '', ctx.notify)]);
  }
  return H.k.more({ kind: 'more', id, title: bot.name || bot.id },
    H.k.card(vr, rr, lockedRow, ...botFlagRows(H, st, bot, ctx, id)));
}

export function charactersSection(H, st, bots, ctx) {
  const k = H.k;
  const head = { kind: 'sub', id: 'drive-group-characters', anchor: 'voices', title: t('drive.group_characters'),
    hint: t('drive.group_characters_hint') };
  if (ctx.characterSlot) {
    // The voice of a character lives on the character (Settings → Characters → Details).
    const go = k.button({ id: 'drive-open-characters', text: t('drive.open_characters'),
      onClick: () => ctx.openCharacters && ctx.openCharacters() });
    return k.more(head, k.card(H.srow('drive-characters-moved', t('drive.characters_moved'), t('drive.characters_moved_hint'), [go])));
  }
  const list = (bots || []).filter((b) => b && b.visible !== false && b.id);
  const body = list.length ? el('div', { class: 'drive-char-list' }, list.map((b) => characterRow(H, st, b, ctx)))
    : k.card(H.srow('drive-character-none', t('drive.character_none'), '', []));
  return k.more(head, body);
}

/** Open (and scroll to) one character in the section: the Bots tab's pill lands here. */
export function focusCharacter(root, botId) {
  if (!root) return false;
  const d = root.querySelector(`[id="drive-char-${botId}"]`);
  if (!d) return false;
  const g = d.closest('#drive-group-characters');
  if (g) g.open = true;
  d.open = true;
  try { d.scrollIntoView({ block: 'center' }); } catch { /* jsdom */ }
  const sel = d.querySelector('select');
  if (sel && sel.focus) { try { sel.focus({ preventScroll: true }); } catch { sel.focus(); } }
  return true;
}

export { listFormat };
