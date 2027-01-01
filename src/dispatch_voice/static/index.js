// DisPatch Voice: the extension entry DisPatch's loader imports from
// /ext/voice/index.js?v=<assets hash>.
// The JS entry and handshake, the
// frozen `shell` object and pane ownership.
//
// mount(shell, { assetsVersion }) wires the whole client side of voice chat
// into DisPatch through the shell's slots — nothing else in DisPatch knows
// voice exists:
//   chatHeader   the microphone button (hidden while voice is off, and on a
//                locked device for a bot it may not use — the `safe` ones it can
//                chat with keep it since 1.3.3)
//   chatHeader   the speaker button (read-aloud.js): a bot's written replies in its voice
//   composer     the microphone in the message box (dictate.js): speak instead of typing
//   settings     the Settings → Voice pane (replaces DisPatch's "add-on
//                absent" page while mounted; the loader puts it back on unmount)
//   bots         the Voice pill + popover on each Bots-tab card
//   tools        the three voice tools (Voice cloning, Built-in voices, Voice lab)
//   onLocked     a locked device closes any open voice chat at once
// Everything main.js did for voice before the split (probe the status, follow
// the switch, keep the admin roster for per-bot voices) lives here.
//
// Every sibling module is imported with the same `?v=` the entry was loaded
// with, so a cold open on cellular is one round of immutable fetches,
// and every file is ONE module instance: the siblings
// import each other through their own `import.meta.url` query, which is this one.

export const EXT = { id: 'voice', api: [1, 1], version: '1.7.0' };  // = dispatch_voice.__version__ (pinned by tests/host/test_setup.py)

/** The query every sibling is imported with: the server's assets hash. */
export function versionQuery(opts, selfUrl = import.meta.url) {
  const v = opts && typeof opts.assetsVersion === 'string' && opts.assetsVersion;
  if (v) return `?v=${encodeURIComponent(v)}`;
  return new URL(selfUrl).search;
}

/** Load the client modules (exported for tests: the same graph mount() uses). */
export async function loadModules(q = '') {
  const [shellMod, drive, settings, tools, dictate, readAloud] = await Promise.all([
    import(`./shell.js${q}`), import(`./drive.js${q}`),
    import(`./drive-settings.js${q}`), import(`./voice-tools.js${q}`),
    import(`./dictate.js${q}`),
    import(`./read-aloud.js${q}`),
  ]);
  return { shellMod, drive, settings, tools, dictate, readAloud };
}

/**
 * Mount voice chat into DisPatch. Resolves to the handle the loader keeps:
 * { unmount(), onLocale() }. A failing /api/voice/status does NOT reject —
 * the pane then says it could not load and offers Try again; only a broken
 * install (a module that fails to import) rejects, and the loader shows its
 * own page for that.
 */
export async function mount(shell, opts = {}) {
  if (!shell || shell.EXT_API == null || shell.EXT_API < EXT.api[0] || shell.EXT_API > EXT.api[1]) {
    throw new Error(`DisPatch Voice needs extension API ${EXT.api[0]}–${EXT.api[1]}; this DisPatch offers ${shell && shell.EXT_API}.`);
  }
  const mods = await loadModules(versionQuery(opts));
  const app = createVoiceApp(shell, mods, { locked: !!(opts && opts.locked) });
  await app.start();
  return { unmount: () => app.stop(), onLocale: () => app.onLocale() };
}

/** The wiring, separate from mount() so tests can drive it with a fake shell. */
/** Where the keyboard focus is inside `root`: the nearest id plus the index of the
 *  focused control under it (rebuilt pages keep their ids). */
/** Is the host's version string ("4.3.0") at least major.minor? false when unknown. */
export function versionAtLeast(v, major, minor = 0) {
  const m = /^(\d+)\.(\d+)/.exec(String(v || ''));
  if (!m) return false;
  const a = Number(m[1]);
  return a > major || (a === major && Number(m[2]) >= minor);
}

function focusPath(root) {
  const a = root && root.ownerDocument && root.ownerDocument.activeElement;
  if (!a || a === root || !root.contains(a)) return null;
  const anchor = a.id ? a : a.parentElement && a.parentElement.closest('[id]');
  if (!anchor || !root.contains(anchor)) return null;
  const all = anchor === a ? [a] : [...anchor.querySelectorAll('button, input, select, textarea, summary, [tabindex]')];
  return { id: anchor.id, i: Math.max(0, all.indexOf(a)), self: anchor === a };
}
function restoreFocus(root, p) {
  if (!p || !root) return;
  const doc = root.ownerDocument;
  const anchor = doc.getElementById(p.id);
  if (!anchor || !root.contains(anchor)) return;
  const n = p.self ? anchor : anchor.querySelectorAll('button, input, select, textarea, summary, [tabindex]')[p.i];
  if (n && typeof n.focus === 'function') { try { n.focus({ preventScroll: true }); } catch { /* detached */ } }
}

export function createVoiceApp(shell, { shellMod, drive: D, settings: DS, tools: VT, dictate: DI, readAloud: RA }, { locked: lockedMount = false } = {}) {
  // A locked mount (1.3.3, DisPatch ≥ 2.3.4: `mount(shell, { locked: true })`):
  // the header button for the bots this device can chat with and the call
  // screen with this device's own settings. No Settings pane, no Bots-tab pill,
  // no tools: those change the server, and every /api/voice route is
  // unlocked-only. Its status is the add-on's `locked_status` row.
  const prevShell = shellMod.bindShell(shell);
  const { t, el, railIcon } = shellMod;
  const toast = (m, err) => { if (shell.toast) shell.toast(m, err); };
  const disposers = [];
  let status = null;          // the last /api/voice/status (null = not loaded or failed)
  let loading = false;
  let voiceOn = false;
  let roster = [];            // /api/bots/all: carries `voice` and `voice_rp`
  let cloningTool = false;    // tools.yaml has the Voice cloning tool on
  let paneRoot = null;
  let toolOpen = null;        // { id, close, root }
  let stopped = false;
  let statusSeq = 0;
  let pendingCharacter = null;  // a Bots-tab pill asked for this character's voice rows
  let sawCharacterSlot = false; // the host called rowExtra with {surface: 'character-details'}

  // A DisPatch with the Settings standard (`shell.ui`, 4.3) shows a character's voice in the
  // character's own Details; an older one gets the Bots-tab pill and Voices per character here.
  const characterSlot = () => sawCharacterSlot || DS.hostHasUi(shell);
  // PATCH /api/characters/{id} (DisPatch 4.2): one character's voice without rewriting the order.
  const characterRoute = () => characterSlot() || versionAtLeast(shell.version, 4, 2);

  // ---- the microphone button in the chat header ---------------------------
  const button = el('button', {
    type: 'button', class: 'icon-btn ghost drive-btn', id: 'drive-btn', hidden: '',
    title: t('drive.button'), 'aria-label': t('drive.button_aria'),
  }, [railIcon(DS.MIC_ICON)]);
  const removeButton = shell.chatHeader && shell.chatHeader.addAction
    ? shell.chatHeader.addAction(button, { before: 'thread-menu-btn' }) : null;
  if (typeof removeButton === 'function') disposers.push(removeButton);
  else disposers.push(() => button.remove());

  // DisPatch 3.0 (2026-10-19): a Member uses voice but does not administer it. `shell.can`
  // says what this session holds; a DisPatch without it is the 2.x world, where an unlocked
  // device could do everything. Asked at the moment of use: a profile switch keeps the mount.
  const may = (perm) => !lockedMount && (typeof shell.can !== 'function' || !!shell.can(perm));
  const voiceAdmin = () => may('manage_plugins');       // the switch, server settings, voices, lab, rig
  const characterEditor = () => may('manage_characters'); // a bot's voice (PUT /api/bots/order)

  const getBot = (id) => (lockedMount ? (shell.botById ? shell.botById(id) : null) : null) || roster.find((b) => b && b.id === id && typeof b.voice === 'string')
    || (shell.botById ? shell.botById(id) : null) || null;

  const drive = D.initDrive(button, {
    // The quick sheet re-reads the roster when it opens.
    reloadBots: lockedMount ? null : () => loadRoster(),
    getThread: () => (voiceOn && shell.activeThread ? shell.activeThread() : null),
    getBot,
    isLocked: () => !!(shell.isLocked && shell.isLocked()),
    // Voice switched off server-wide: the button hides and, if anyone reads it,
    // says THAT — not "unlock DisPatch" (V3 #6).
    isVoiceOff: () => !voiceOn,
    toast,
    // The thread's own face (or a letter when No-Image Mode is on).
    getAvatar: (thread, bot) => (shell.threadFace ? shell.threadFace(thread, bot) : { src: '', letter: '' }) || {},
    voiceStatus: () => status,
    openDriveSettings: lockedMount ? null : () => openSettings(),
    canSetBotVoice: () => characterEditor(),
    setBotVoice: lockedMount ? null : async (botId, v) => {
      const bots = await DS.setBotVoice(botId, v, { characterRoute: characterRoute() });
      if (bots.length) roster = bots;
      else patchBot(botId, { voice: v || '' });
      return bots;
    },
    history: shell.history,
  });
  disposers.push(() => drive.dispose());

  // ---- the microphone in the message box ------------------------------------
  const dictation = DI && !lockedMount ? DI.createDictation(shell) : null;
  if (dictation) disposers.push(() => dictation.dispose());
  // There while voice is on and speech can be turned into words here (an add-on's server says so).
  // ---- a bot's written replies in its voice ----------------------------------
  const reader = RA && !lockedMount ? RA.createReadAloud(shell) : null;
  if (reader) disposers.push(() => reader.dispose());
  const refreshButtons = () => {
    drive.refresh();
    if (dictation) dictation.refresh(voiceOn && !!status && status.dictation === true);
    if (reader) reader.refresh(voiceOn && !!status && status.read_aloud === true);
  };

  // ---- Settings → Voice ---------------------------------------------------
  if (!lockedMount && shell.settings && shell.settings.pane) {
    const dispose = shell.settings.pane('voice', {
      render(root) { paneRoot = root; renderPane(); },
      onShow() { refreshStatus(); },
      onHide() {},
    });
    if (typeof dispose === 'function') disposers.push(dispose);
  }

  function openSettings() {
    if (shell.settings && shell.settings.open) shell.settings.open('voice');
  }

  function openCharacters() {
    if (shell.settings && shell.settings.open) shell.settings.open('characters');
  }

  /** Our copy of one character after the host saved it (the per-character route answers no roster). */
  function patchBot(botId, fields) {
    const b = roster.find((x) => x && x.id === botId);
    if (b) Object.assign(b, fields);
  }

  // The Bots tab's Voice pill is a link to Settings → Voice → Voices per character.
  function openCharacter(botId) {
    pendingCharacter = botId;
    openSettings();
    // The pane is already rendered when it was open before; otherwise onShow renders it.
    setTimeout(() => { if (pendingCharacter && paneRoot && DS.focusCharacter(paneRoot, pendingCharacter)) pendingCharacter = null; }, 0);
  }

  function cloningReady() {
    const p = status && status.plugins && status.plugins.cloning;
    return !!(cloningTool && p && p.ready);
  }

  // DisPatch 4.0 (add-on 1.6.0): a profile that may clone voices (`voice_lab`) gets "My voices" in
  // Settings → Voice, whether or not it administers voice. An Admin has the Voice cloning tool for
  // the same list. A host without `shell.can` (before 3.0) never shows it.
  function myVoicesReady() {
    const p = status && status.plugins && status.plugins.cloning;
    return !lockedMount && typeof shell.can === 'function' && may('voice_lab') && !voiceAdmin()
      && !!(p && p.ready) && typeof VT.createVoicesPane === 'function';
  }
  function mountMyVoices(host) {
    const pane = VT.createVoicesPane(host, { ...toolCtx(), embedded: true });
    pane.open();
    return () => pane.close();
  }

  function renderPane() {
    if (!paneRoot || stopped) return;
    // The page rebuilds from scratch; keep the keyboard where it was.
    const focus = focusPath(paneRoot);
    if (typeof paneRoot.paneDispose === 'function') { try { paneRoot.paneDispose(); } catch { /* keep going */ } }
    DS.mountDriveSettings(paneRoot, {
      status, loading,
      admin: voiceAdmin(),
      bots: () => roster,
      setRoster: (bots) => { if (Array.isArray(bots) && bots.length) roster = bots; },
      patchBot,
      characterSlot: characterSlot(),
      characterRoute: characterRoute(),
      openCharacters: () => openCharacters(),
      setEnabled,
      cloning: cloningReady(),
      myVoices: myVoicesReady() ? mountMyVoices : null,
      openCloning: () => {
        if (shell.settings && typeof shell.settings.close === 'function') shell.settings.close();
        openTool('voice-cloning');
      },
      retry: () => refreshStatus({ force: true }),
      // A saved row: re-read the status quietly (rebuilds only if the server's
      // view differs from what the page merged in).
      saved: () => { refreshStatus(); },
      toast,
    });
    restoreFocus(paneRoot, focus);
    if (pendingCharacter && DS.focusCharacter(paneRoot, pendingCharacter)) pendingCharacter = null;
  }

  async function setEnabled(on) {
    try {
      await DS.patchVoiceSettings({ enabled: on });
    } catch (e) {
      toast(e && e.status === 409 ? t('drive.switch_forced_error') : t('drive.err_save'), true);
      return false;
    }
    toast(on ? t('drive.switched_on') : t('drive.switched_off'));
    if (!on) drive.close({ quiet: true });
    await refreshStatus({ force: true });
    return true;
  }

  // ---- status -------------------------------------------------------------
  async function loadRoster() {
    if (!characterEditor()) {
      // The full roster (with each bot's voice) is the character editor's; anyone else reads
      // the roster this session may see, and never collects a 403 for it.
      try { const b = shell.allBots ? await shell.allBots() : []; if (Array.isArray(b) && b.length) roster = b; } catch { /* keep */ }
      return;
    }
    try {
      const r = await DS.voiceJson('/api/bots/all');
      const bots = Array.isArray(r) ? r : (r && r.bots) || [];
      if (bots.length) roster = bots;
    } catch {
      try { const b = shell.allBots ? await shell.allBots() : []; if (Array.isArray(b) && b.length) roster = b; } catch { /* keep */ }
    }
  }

  async function loadToolFlag() {
    try {
      const r = await DS.voiceJson('/api/tools');
      const rows = Array.isArray(r) ? r : (r && (r.tools || r.rows)) || [];
      const row = rows.find((x) => x && x.id === 'voice-cloning');
      cloningTool = !!(row && row.enabled === true);
    } catch { cloningTool = false; }
  }

  /** Re-read /api/voice/status; rebuild what depends on it. */
  async function refreshStatus({ force = false } = {}) {
    if (stopped) return;
    if (lockedMount) { let st = null; try { st = await DS.lockedVoiceStatus(); } catch { st = null; } if (!stopped) apply(st); return; }
    if (shell.isLocked && shell.isLocked()) { apply(null); return; }
    const mine = ++statusSeq;
    if (!status) { loading = true; renderPane(); }
    let st = null;
    try { st = await DS.voiceStatus(); } catch { st = null; }
    if (stopped || mine !== statusSeq) return;
    loading = false;
    if (!force && st && status) {
      try { if (JSON.stringify(st) === JSON.stringify(status)) { renderPaneIfLoading(); return; } } catch { /* rebuild */ }
    }
    // A forced refresh re-reads the roster too: a cancelled Bots-tab change or
    // another device's edit must not leave the quick sheet stale.
    await Promise.all([st && st.enabled && (force || !roster.length) ? loadRoster() : null, loadToolFlag()]);
    if (stopped || mine !== statusSeq) return;
    apply(st);
  }
  function renderPaneIfLoading() { if (paneRoot && paneRoot.querySelector('.vtool-loading')) renderPane(); }

  let prefetchTimer = null;
  function apply(st) {
    const was = voiceOn;
    status = st;
    voiceOn = !!(st && st.enabled) && (lockedMount || !(shell.isLocked && shell.isLocked()));
    renderPane();
    paintPills();
    paintDetails();
    if (was && !voiceOn) drive.close({ quiet: true });
    refreshButtons();
    // Voice can run here: warm the worklet modules in the background (once).
    if (voiceOn && st.ready !== false && !prefetchTimer && typeof D.prefetchAudioWorklets === 'function') {
      prefetchTimer = setTimeout(() => { prefetchTimer = true; if (!stopped) D.prefetchAudioWorklets(); }, 1500);
    }
  }

  // ---- Bots tab: the Voice pill + popover ---------------------------------
  // The shell renders the roster on open and on register/dispose only, never
  // on a tab switch, so a pill cannot appear by being asked again. Every
  // non-Safe bot gets a host span at render time; the add-on fills or hides
  // it whenever the status changes (switching voice on in the
  // same Settings session shows the pills on the Bots tab at once).
  const pillHosts = new Set();  // { host, bot, onChange }
  function paintPill(h) {
    const pill = h.host.firstElementChild;
    if (pill && pill.querySelector('[aria-expanded="true"]')) return;  // an open popover stays
    if (pill && typeof pill.closePopover === 'function') pill.closePopover();
    if (!voiceOn || !status) { h.host.hidden = true; h.host.replaceChildren(); return; }
    // The shell's row copy carries unsaved edits; our roster the saved values.
    const mine = roster.find((b) => b && b.id === h.bot.id) || {};
    const view = { ...h.bot, ...h.edits };
    if (typeof view.voice !== 'string' && typeof mine.voice === 'string') view.voice = mine.voice;
    if (typeof view.voice_rp !== 'string' && typeof mine.voice_rp === 'string') view.voice_rp = mine.voice_rp;
    h.host.replaceChildren(DS.botVoicePill(view, status, (patch) => {
      Object.assign(h.edits, patch);
      h.onChange(patch);
    }, { openCharacter }));
    h.host.hidden = false;
  }
  function paintPills() {
    for (const h of pillHosts) {
      if (!h.host.isConnected) { pillHosts.delete(h); continue; }
      paintPill(h);
    }
  }
  // ---- a character's Details: one "Voice" row (DisPatch 4.3, `ctx.surface`) --
  const detailRows = new Set();  // { node, bot, onChange }
  function detailRow(h) {
    const row = DS.characterDetailsRow(h.bot, status, h.onChange, {
      voiceOn, canFlags: voiceAdmin(), notify: (m) => toast(m, true),
      saved: () => { refreshStatus(); },
    });
    row.dataset.uiSave = 'off';   // it saves by itself: the page's save bar leaves it alone, redrawn too
    return row;
  }
  function paintDetails() {
    for (const h of detailRows) {
      if (!h.node.isConnected) { detailRows.delete(h); continue; }
      if (h.node.contains(document.activeElement)) continue;   // never pull a control from under the user
      const next = detailRow(h);
      h.node.replaceWith(next);
      h.node = next;
    }
  }
  // The preview of a bot's talking character, and the character maker: the bot's own voice says the line.
  if (!lockedMount && shell.bots && shell.bots.voiceSample) {
    const dispose = shell.bots.voiceSample(async (bot, line, signal) => {
      if (!status) status = await DS.voiceStatus();
      const r = await fetch(`/api/voice/preview?voice=${encodeURIComponent(bot.voice || status.default_voice || '')}&text=${encodeURIComponent(line)}`, { credentials: 'same-origin', signal });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.blob();
    });
    if (typeof dispose === 'function') disposers.push(dispose);
  }
  if (!lockedMount && shell.bots && shell.bots.rowExtra) {
    const dispose = shell.bots.rowExtra((bot, onChange, ctx) => {
      if (!bot) return null;
      if (ctx && ctx.surface === 'character-details') {
        for (const h of detailRows) if (!h.node.isConnected) detailRows.delete(h);
        const h = { bot, onChange: async (patch) => {
          await onChange(patch);
          patchBot(bot.id, patch);
          Object.assign(h.bot, patch);
        }, node: null };
        h.node = detailRow(h);
        detailRows.add(h);
        if (!sawCharacterSlot) {
          // First sight of the slot: Voices per character becomes a link to Characters.
          sawCharacterSlot = true;
          setTimeout(() => renderPane(), 0);
        }
        return h.node;
      }
      // Rows from an earlier render are gone: forget them.
      for (const h of pillHosts) if (!h.host.isConnected) pillHosts.delete(h);
      const h = { host: el('span', { class: 'bm-voice-host' }), bot, onChange, edits: {} };
      pillHosts.add(h);
      paintPill(h);
      return h.host;
    });
    if (typeof dispose === 'function') disposers.push(() => { pillHosts.clear(); dispose(); });
  }

  // ---- tools --------------------------------------------------------------
  function toolCtx() {
    return {
      toast,
      confirm: (msg, o) => (shell.confirm ? shell.confirm(msg, o) : Promise.resolve(false)),
      prompt: (msg, def) => (shell.prompt ? shell.prompt(msg, def) : Promise.resolve(null)),
      can: (perm) => may(perm),
      onChanged: () => refreshStatus({ force: true }),
      openVoiceSettings: () => { closeTool(); openSettings(); },
    };
  }

  function closeTool() {
    if (!toolOpen) return;
    const { close, observer } = toolOpen;
    toolOpen = null;
    if (observer) observer.disconnect();
    VT.unmountVoiceTool();
    if (typeof close === 'function') { try { close(); } catch { /* the shell's */ } }
  }

  function openTool(id) {
    if (stopped || (shell.isLocked && shell.isLocked()) || !voiceAdmin()) return;
    const tile = VT.VOICE_TOOL_TILES.find((x) => x.id === id);
    if (!tile || !shell.tools || !shell.tools.openPane) return;
    closeTool();
    const me = { id, close: null, observer: null };
    toolOpen = me;
    me.close = shell.tools.openPane({
      id, title: t(tile.nameKey), subtitle: t(tile.subKey), iconPaths: tile.iconPaths,
      render(root) {
        VT.mountVoiceTool(root, id, toolCtx());
        // The shell owns the pane: when it empties or drops it, stop what the
        // tool has running (a recording, audio, a poll).
        if (globalThis.MutationObserver) {
          me.observer = new MutationObserver(() => {
            if (!root.isConnected || !root.firstChild) { if (toolOpen === me) { toolOpen = null; me.observer.disconnect(); VT.unmountVoiceTool(); } }
          });
          me.observer.observe(root, { childList: true });
        }
      },
      onClose() { if (toolOpen === me) { toolOpen = null; if (me.observer) me.observer.disconnect(); VT.unmountVoiceTool(); } },
    });
  }

  if (!lockedMount && voiceAdmin() && shell.tools && shell.tools.register) {
    const dispose = shell.tools.register(VT.VOICE_TOOL_TILES.map((tile) => ({
      id: tile.id, feature: tile.feature, iconPaths: tile.iconPaths, nameKey: tile.nameKey, ariaKey: tile.ariaKey,
      open: (id) => openTool(id || tile.id),
    })));
    if (typeof dispose === 'function') disposers.push(dispose);
  }

  // ---- lock, thread changes ------------------------------------------------
  if (shell.onLocked) {
    const off = shell.onLocked(() => {
      drive.close({ quiet: true });
      closeTool();
      voiceOn = false;
      refreshButtons();
    });
    if (typeof off === 'function') disposers.push(off);
  }
  // Optional: a shell that reports thread changes lets the
  // button hide for a Safe-Mode bot's thread before it is tapped.
  if (typeof shell.onThread === 'function') {
    const off = shell.onThread(() => refreshButtons());
    if (typeof off === 'function') disposers.push(off);
  }

  return {
    async start() { await refreshStatus({ force: true }); },
    stop() {
      if (stopped) return;
      stopped = true;
      if (prefetchTimer && prefetchTimer !== true) clearTimeout(prefetchTimer);
      closeTool();
      if (paneRoot && typeof paneRoot.paneDispose === 'function') { try { paneRoot.paneDispose(); } catch { /* gone */ } }
      for (const fn of disposers.splice(0).reverse()) { try { fn(); } catch { /* keep going */ } }
      paneRoot = null;
      if (shellMod.getShell() === shell) shellMod.bindShell(prevShell);
    },
    onLocale() {
      if (stopped) return;
      button.title = t('drive.button');
      if (reader) reader.relabel();
      renderPane();
      refreshButtons();
      if (toolOpen) { const id = toolOpen.id; openTool(id); }
    },
    // test hooks
    get status() { return status; },
    get voiceOn() { return voiceOn; },
    get button() { return button; },
    get dictation() { return dictation; },
    refreshStatus,
    openTool,
    closeTool,
  };
}
