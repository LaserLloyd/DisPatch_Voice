"""The add-on's HTTP surface under ``/api/voice`` (contracts §D), the model
lifecycle (prewarm, the live switch, release) and the per-voice renders
(acknowledgements, spoken notices, previews).

Everything here is mounted by ``host.setup`` through DisPatch's
``ctx.include_router(router, prefix="/api/voice", body_limits=...)``: every
route gets DisPatch's operator dependency (unlocked tier only, Safe Mode
403, never the machine tier) and the prefix joins the Safe-Mode block list.
The router built here therefore carries no gate of its own, and no
``WebSocketRoute`` (contracts §B.1 rule 2: the thread socket is DisPatch's,
see ``host/ws.py``).

Routes: ``GET /status`` (what the Settings page and the mic button draw
from), ``GET/PATCH /settings`` (the switch and the server preferences,
voice.yaml, applied live), ``GET /preview`` (a WAV sample of a voice),
``GET /lab`` + ``POST /lab/test`` (the Voice lab), and the profile router
at ``/profiles`` (``profiles_bridge``, when the Chatterbox models are fetched).

The opt-in voice TOOLS (Voice cloning, Built-in voices, Voice lab) are
``tools.yaml`` rows the add-on registers with DisPatch (``host/tools.py``);
their switch decides whether the Tools tab shows a tile. The routes
themselves are reachable to any operator (the security boundary is the
operator gate, which DisPatch applies); when a DisPatch exposes a tool-switch
query on the context (``ctx.tool_enabled``) the lab routes honour it too.
"""
from __future__ import annotations

import asyncio
import contextlib
import hashlib
import io
import logging
import threading
import wave
from collections import OrderedDict

import numpy as np
from fastapi import APIRouter, Body, HTTPException, Request
from fastapi.responses import Response

from . import context, netpolicy, voice_access
from . import settings_schema as _sch
from .config import (
    BOT_KEYS,
    HARD_SILENCE_MAX,
    HARD_SILENCE_MIN,
    MERGE_WINDOW_MAX,
    MERGE_WINDOW_MIN,
    THINKING_LEVELS,
    VoiceSettings,
    load_settings,
)

log = logging.getLogger("dispatch.voice")

#: Close code for "the server can't do voice right now" (feature off/missing).
UNAVAILABLE = 1013

#: Close reasons for a voice socket refused (or ended) because voice is off.
#: The client shows its own localised words for them (drive.js matches the
#: start); they are also what a log line or a non-browser client reads.
OFF_SETTINGS = "Voice is turned off in Settings › Voice"
OFF_SERVER = "Voice is turned off on this server (DISPATCH_VOICE)"
MODELS_MISSING = "voice models missing"

#: The ``assets_version`` DisPatch computed for ``/ext/voice/`` when ``setup``
#: ran. DisPatch recomputes its own hash whenever a static file changes (an
#: editable checkout), so the client keys its cache on ``opts.assetsVersion``
#: from ``/api/extensions``, not on this; ``status`` reports it as
#: ``assets_version_at_setup`` so nobody mistakes it for the live value.
ASSETS_VERSION: str | None = None


async def warm_models(settings: VoiceSettings):
    """Load (once per process) and return (stt_engine, tts_engine)."""
    from . import stt, tts
    return await asyncio.gather(asyncio.to_thread(stt.shared_engine, settings),
                                asyncio.to_thread(tts.shared_engine, settings))


# --------------------------------------------------------------------------- #
# Per-voice renders: acknowledgements and spoken notices
# --------------------------------------------------------------------------- #

def _cache_dir(settings: VoiceSettings, tts_engine, profile_id: str | None):
    """Where this voice's renders are kept across restarts, or None.

    Disk caching is opt-in per engine (``cache_tag``): only an engine whose
    output for (voice, text) is reusable returns a tag — the cloned-voice
    engine (seeded lines) and the optional Kokoro plugin's built-in voices."""
    from . import tts as _tts
    tag = _tts.cache_tag(tts_engine, profile_id)
    if not tag or not _CACHE_TAG_RE.match(tag):
        return None
    return context.paths().cache_dir / tag


#: A plugin's cache tag becomes a directory name: plain characters only.
_CACHE_TAG_RE = __import__("re").compile(r"\A[A-Za-z0-9][A-Za-z0-9._-]{0,99}\Z")
#: Tag directories kept under <data>/voice-cache (each speed step or voice
#: change makes a new one; the least recently written go first).
CACHE_KEEP = 8


def _prune_cache(root) -> None:
    try:
        dirs = sorted((d for d in root.iterdir() if d.is_dir()),
                      key=lambda d: d.stat().st_mtime, reverse=True)
    except OSError:
        return
    import shutil
    for d in dirs[CACHE_KEEP:]:
        shutil.rmtree(d, ignore_errors=True)


def _render_cached(settings, tts_engine, profile_id, text: str, *, wait_idle: bool):
    """int16 PCM of ``text`` in this voice: disk cache → synthesis. The cache
    key is the one ``text/acks.RenderQueue`` writes, so a line either path
    rendered serves both."""
    from . import tts as _tts
    d = _cache_dir(settings, tts_engine, profile_id)
    f = None
    if d is not None:
        f = d / (hashlib.sha256(text.encode()).hexdigest()[:24] + ".npy")
        with contextlib.suppress(Exception):
            return np.load(f).astype("<i2")
    if wait_idle:
        _tts.REPLY_ACTIVITY.wait_idle()
    pcm, _ = tts_engine.synth(text, profile_id)
    pcm = np.asarray(pcm, "<i2")
    if f is not None and len(pcm):
        with contextlib.suppress(Exception):
            if not d.exists():
                d.mkdir(parents=True, exist_ok=True)
                _prune_cache(d.parent)
            tmp = f.with_suffix(".tmp.npy")
            np.save(tmp, pcm)
            tmp.replace(f)
    return pcm


def voice_for_bot(settings: VoiceSettings, tts_engine, bot_id: str | None,
                  locked: bool = False, bot_owner=voice_access.NO_CHECK) -> str | None:
    """The profile id the TTS engine speaks with for this bot (None = the
    engine's default voice). The acknowledgement lines of that voice are the
    render queue's (``host/acks.py``): the old per-profile fillers and the
    per-process ack list are gone (SPEC §6.2).

    ``bot_owner`` (DisPatch 4.0 and later, per-profile clones): the profile that
    owns the bot (None = a household bot). A voice the bot may not speak with is
    never used; the default voice speaks instead. Left out, nothing is checked."""
    from . import registry
    if bot_owner is not voice_access.NO_CHECK:
        pid = registry.resolve_profile(bot_id)
        if pid and not voice_access.voice_access(pid, bot_owner):
            log.warning("voice: bot %s may not speak with its saved voice; the default voice speaks", bot_id)
            pb = _dv()
            if pb is not None:
                return pb.resolve_profile(bot_id, voice="", owner=bot_owner)
            return None
        return pid
    if locked:
        # A locked (Safe-Mode) device hears the bot's "voice on locked devices" when one
        # is set and still exists; otherwise the standard voice. Decided by the caller
        # from the socket's locked state, never from anything the client sent.
        want = settings.locked_voice(bot_id)
        if want and classify_voice(settings, want) in ("profile", "builtin"):
            return registry.resolve_profile(bot_id, voice=want)
    return registry.resolve_profile(bot_id)


_NOTICES: OrderedDict[tuple, np.ndarray] = OrderedDict()
_NOTICES_LOCK = threading.Lock()


def notice_pcm(tts_engine, profile_id: str | None, text: str, *, wait_idle: bool = False):
    """A spoken error line ("Sorry, that didn't go through.") in the
    session's voice: memory → disk (built-in voice) → synthesis."""
    settings = load_settings()
    key = (id(tts_engine), profile_id or "", str(_cache_dir(settings, tts_engine, profile_id)), text)
    with _NOTICES_LOCK:
        if key in _NOTICES:
            return _NOTICES[key]
    pcm = _render_cached(settings, tts_engine, profile_id, text, wait_idle=wait_idle)
    with _NOTICES_LOCK:
        _NOTICES[key] = pcm
        while len(_NOTICES) > 64:
            _NOTICES.popitem(last=False)
    return pcm


# --------------------------------------------------------------------------- #
# Start-up prewarm (review H5)
# --------------------------------------------------------------------------- #

_PREWARM: dict[str, object] = {"state": "idle"}
#: Bumped by release_models(). A prewarm that started before a release drops
#: what it loaded when it finishes, so "off" stays off.
_GEN = [0]


def _profile_to_warm(registry, tts) -> str | None:
    """A cloned voice some bot will actually speak with: the default profile,
    else the first bot's own profile. None = only built-in voices in use."""
    pid = registry.resolve_profile(None)
    if pid and not tts.builtin_id(pid):
        return pid
    try:
        for bot in context.bots_all():
            pid = registry.resolve_profile(bot.id)
            if pid and not tts.builtin_id(pid):
                return pid
    except Exception:
        log.exception("voice: looking for a voice profile to warm failed")
    return None


def _speaks_stock(eng) -> bool:
    """True when the cloned-voice engine is the last resort of this chain."""
    try:
        from .engines.chatterbox import ChatterboxTTS
    except Exception:
        return False
    return any(isinstance(e, ChatterboxTTS) and not e.has_fallback for e in _walk(eng))


def _walk(eng):
    from . import tts
    return tts.walk(eng)


def prewarm(settings: VoiceSettings | None = None) -> bool:
    """Load every speech model and run one throwaway synthesis, so the first
    voice chat after a restart accepts fast and its first reply does not pay
    the engine load (~4.5 s for the cloned voice). Blocking: DisPatch runs it
    in a background thread at start-up (``on_startup(thread=True)``). Returns
    False when voice is off."""
    settings = settings or load_settings()
    if not settings.enabled or not settings.prewarm or settings.missing():
        _PREWARM["state"] = "skipped"
        return False
    import time
    t0 = time.monotonic()
    gen = _GEN[0]
    _PREWARM["state"] = "running"
    try:
        from . import registry, stt, tts, vad_turn
        stt_engine = stt.shared_engine(settings)
        eng = tts.shared_engine(settings)
        vad_turn._shared_smart_turn(settings)
        vad_turn.build_detector(settings)          # Silero + ORT kernels
        stt_engine.transcribe(np.zeros(16000, np.float32))
        for e in tts.walk(eng):
            warm = getattr(e, "warm", None)
            if callable(warm):
                try:
                    warm()
                except Exception:
                    log.exception("voice: %s warm-up failed", type(e).__name__)
        pid = _profile_to_warm(registry, tts)
        if pid or _speaks_stock(eng):
            # A cloned voice some bot uses, or the stock voice that speaks
            # when no built-in voice plugin is installed (this also builds
            # the stock profile on an install that predates it).
            try:
                from . import profiles_bridge
                profiles_bridge.store().engine.warm()
                eng.synth("Okay.", pid)
            except Exception:
                log.exception("voice: cloned-voice warm-up failed")
        if gen != _GEN[0]:
            # Switched off (release_models ran) while we were loading: give
            # back what this run loaded after the release.
            release_models()
            return False
        from . import acks
        try:
            acks.ensure_all(settings, eng, context.bots_all(), default_profile=registry.resolve_profile(None))
        except Exception:
            log.exception("voice: acknowledgement renders could not be queued")
        _PREWARM["state"] = "done"
        _PREWARM["seconds"] = round(time.monotonic() - t0, 1)
        log.info("voice: speech models warm in %.1f s", time.monotonic() - t0)
        return True
    except Exception:
        _PREWARM["state"] = "failed"
        log.exception("voice: prewarm failed; models will load on the first session")
        return False


def prewarm_start() -> None:
    """The ``on_startup`` hook (run by DisPatch in a thread): record the
    switch baseline a later hand edit of voice.yaml is compared against, and
    warm the models when voice is on."""
    try:
        st = load_settings()
        _APPLIED["on"] = st.switched_on
        if not (st.prewarm and st.enabled):
            return
    except Exception:
        log.exception("voice: prewarm could not start")
        return
    prewarm(st)


def shutdown() -> None:
    """The ``on_shutdown`` hook: never leave a power-profile hold behind, and
    give the plugins their release call."""
    from . import power
    power.release_all()
    with contextlib.suppress(Exception):
        release_models(why="shutdown")


# --------------------------------------------------------------------------- #
# The switch, applied live
# --------------------------------------------------------------------------- #

def release_models(*, why: str = "voice switched off") -> None:
    """Drop every loaded speech model and render cache, so the memory goes
    back when voice is switched off (or the process stops: ``why`` names the
    reason in the journal). The next session (or prewarm) loads them again.
    What a plugin keeps in its own module globals is the plugin's."""
    import gc

    from . import stt, tts, vad_turn
    _GEN[0] += 1
    with stt._ENGINES_LOCK:
        stt._ENGINES.clear()
    with tts._ENGINES_LOCK:
        tts._ENGINES.clear()
    with vad_turn._SMART_TURN_LOCK:
        vad_turn._SMART_TURN.clear()
    from . import acks
    acks.release()
    with _NOTICES_LOCK:
        _NOTICES.clear()
    with _PREVIEWS_LOCK:
        _PREVIEWS.clear()
    try:
        from .engines import chatterbox
        chatterbox.release()
    except Exception:
        log.debug("voice: no cloned-voice engine to release", exc_info=True)
    from . import registry
    registry.run_release_hooks()          # plugins drop what they cache themselves
    _PREWARM.clear()
    _PREWARM["state"] = "idle"
    gc.collect()
    _trim_heap()
    log.info("voice: speech models released (%s)", why)


def _trim_heap() -> None:
    """Hand freed heap back to the OS. glibc keeps what the ONNX sessions
    freed in its arenas, so without this the process stayed ~700 MB fatter
    after a release and grew by a full model set on every off/on cycle
    (measured 2026-10-10). A no-op where there is no glibc."""
    try:
        import ctypes
        import ctypes.util
        name = ctypes.util.find_library("c")
        if name:
            ctypes.CDLL(name).malloc_trim(0)
    except Exception:
        log.debug("voice: malloc_trim unavailable", exc_info=True)


async def end_all_sessions(code: int = UNAVAILABLE, reason: str = OFF_SETTINGS) -> int:
    """End every open voice chat (voice was switched off). Returns how many."""
    from . import ws
    return await ws.end_all_sessions(code, reason)


async def apply_switch(was_on: bool, settings: VoiceSettings) -> None:
    """The switch moved (or a PATCH saved it): make the running process match.

    on → off: open voice chats end with 1013 and the speech models are
    released (no restart). off → on: the start-up prewarm runs now, in the
    background, so the first chat is fast."""
    now_on = settings.switched_on
    if was_on and not now_on:
        n = await end_all_sessions(UNAVAILABLE, OFF_SETTINGS)
        if n:
            log.info("voice: switched off; ended %d voice chat(s)", n)
        await asyncio.to_thread(release_models)
    elif now_on and not was_on and settings.enabled and settings.prewarm:
        threading.Thread(target=prewarm, args=(settings,), name="voice-prewarm",
                         daemon=True).start()


#: The switch as this process last applied it (None = not looked yet).
_APPLIED: dict[str, bool | None] = {"on": None}
_WATCH: dict[str, object] = {}
#: How often a running server re-reads voice.yaml for a hand-edited switch.
SWITCH_WATCH_S = 5.0


async def sync_switch(settings: VoiceSettings | None = None) -> None:
    """Apply a switch change that did not come through PATCH (someone edited
    ``enabled`` in voice.yaml by hand): the same live effects as the app's
    switch — off ends chats and releases the models, on prewarms. Cheap:
    voice.yaml is re-read only when its mtime moved (config.load_prefs)."""
    settings = settings or load_settings()
    now = settings.switched_on
    was = _APPLIED["on"]
    _APPLIED["on"] = now
    if was is None or was == now:
        return
    log.info("voice: the switch changed in voice.yaml (%s → %s); applying it",
             "on" if was else "off", "on" if now else "off")
    await apply_switch(was, settings)


def ensure_switch_watch() -> None:
    """Start (once, on the running loop) the background check that makes a
    hand edit of voice.yaml apply within SWITCH_WATCH_S, open chats
    included. Called from the status route and the voice socket."""
    task = _WATCH.get("task")
    if task is not None and not task.done():
        return
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        return

    async def watch():
        while True:
            await asyncio.sleep(SWITCH_WATCH_S)
            try:
                await sync_switch(await asyncio.to_thread(load_settings))
            except Exception:
                log.exception("voice: applying a voice.yaml switch change failed")

    _WATCH["task"] = loop.create_task(watch(), name="voice-switch-watch")


def _tool_enabled(tool_id: str) -> bool:
    """Is this opt-in tool switched on? Only a DisPatch that exposes
    ``ctx.tool_enabled`` can say; otherwise the routes are open to operators
    (the tool switch then only governs the tile)."""
    ctx = context.get_context()
    fn = getattr(ctx, "tool_enabled", None) if ctx is not None else None
    if fn is None:
        return True
    try:
        return bool(fn(tool_id))
    except Exception:
        return False


def _require_tool(tool_id: str) -> None:
    if not _tool_enabled(tool_id):
        raise HTTPException(404, "Not found")


# --------------------------------------------------------------------------- #
# Bot field validators (contracts §D ``PUT /api/bots/order``; §F.5)
# --------------------------------------------------------------------------- #

VOICE_RP_MODES = ("", "all", "skip_actions", "dialogue", "dialogue_narrator")


def validate_bot_voice(voice: str) -> None:
    """ValueError (DisPatch answers 422) unless ``voice`` is "" (use the
    default), a voice profile id, or a known ``builtin:<id>`` from an
    installed built-in voice provider."""
    if voice == "":
        return
    try:
        kind = classify_voice(load_settings(), voice)
    except Exception:
        log.exception("voice: bot voice check failed")
        kind = None
    if kind not in ("profile", "builtin"):
        raise ValueError(f"Unknown voice: {str(voice)[:80]}")


def validate_bot_voice_rp(mode: str) -> None:
    """``voice_rp``: "" (server default) or one of the four role-play modes."""
    if not isinstance(mode, str) or mode not in VOICE_RP_MODES:
        raise ValueError("voice_rp must be one of: " + ", ".join(m or '""' for m in VOICE_RP_MODES))


# --------------------------------------------------------------------------- #
# HTTP
# --------------------------------------------------------------------------- #

#: Body caps DisPatch enforces before the body is read (``include_router(body_limits=)``).
PROFILE_UPLOAD_LIMIT = 20 * 1024 * 1024 + 64 * 1024     # audio.MAX_UPLOAD_BYTES + multipart slack


def body_limits() -> dict[str, int]:
    return {"/api/voice/profiles": PROFILE_UPLOAD_LIMIT,
            "/api/voice/profiles/analyse": PROFILE_UPLOAD_LIMIT,
            "/api/voice/lab/test": LAB_TEST_MAX_BYTES}


def build_router() -> APIRouter:
    """The ``/api/voice`` routes (relative paths: DisPatch adds the prefix and
    the operator gate when ``setup`` hands this router to ``ctx.include_router``)."""
    r = APIRouter()

    @r.get("/status")
    async def voice_status(request: Request):
        ensure_switch_watch()
        settings = await asyncio.to_thread(load_settings)
        await sync_switch(settings)
        return await status_payload(settings, request=request)

    @r.get("/settings")
    async def get_voice_settings():
        settings = load_settings()
        ch = await asyncio.to_thread(_voice_choices, settings, _admin_view())
        return _settings_out(settings, ch)

    @r.get("/settings/schema")
    async def get_voice_settings_schema():
        """Every setting with its type, default, range, scope (server | device | bot), level
        (basic | advanced), secrecy and environment names: what the Settings pane renders from."""
        return _sch.schema_json()

    @r.patch("/settings")
    async def patch_voice_settings(body: dict = Body(...)):
        from . import config as _vc
        settings = load_settings()
        unknown = set(body) - SETTING_KEYS
        if unknown:
            raise HTTPException(422, f"Unknown setting: {sorted(unknown)[0]}")
        update: dict = {}
        if "enabled" in body:
            v = body["enabled"]
            if not isinstance(v, bool):
                raise HTTPException(422, "enabled must be true or false")
            if settings.forced is not None and v != settings.switched_on:
                raise HTTPException(409, "DISPATCH_VOICE is set on the server, so the "
                                         "switch can't change it")
            if settings.forced is None:
                update["enabled"] = v
        # Everything the schema describes (types, ranges, enums, the rt and rig trees, the
        # aliases) is validated by the schema, not by a branch per key.
        try:
            _sch._merge(update, _sch.validate_patch(body, extra_keys=ROUTE_KEYS))
        except _sch.SettingError as e:
            raise HTTPException(422, str(e)) from None
        warnings = _check_targets(update, settings)
        if "narrator_voice" in body:
            v = body["narrator_voice"]
            if v in ("", None):
                update["narrator_voice"] = ""
            else:
                kind = await asyncio.to_thread(classify_voice, settings, v)
                if kind is None or _vc.clean_voice_id(v) is None:
                    raise HTTPException(422, "Unknown voice")
                if kind == "profile" and voice_access.owner_of_voice(v) != voice_access.HOUSEHOLD:
                    raise HTTPException(422, "The narrator voice must be a household voice")
                update["narrator_voice"] = v
        if "bots" in body:
            update["bots"] = _validate_bots(body["bots"])
        reset: list[str] = []
        if "reset" in body:
            v = body["reset"]
            if (not isinstance(v, list) or not all(isinstance(k, str) for k in v)
                    or not set(v) <= RESETTABLE):
                raise HTTPException(422, "reset takes a list of: " + ", ".join(sorted(RESETTABLE)))
            reset = [k for k in v if k not in update]
        profile_default = _NOCHANGE
        if "default_voice" in body:
            v = body["default_voice"]
            kind = await asyncio.to_thread(classify_voice, settings, v)
            if kind is None or v == "":
                raise HTTPException(422, "Unknown voice")
            if kind == "profile" and voice_access.owner_of_voice(v) != voice_access.HOUSEHOLD:
                raise HTTPException(422, "A private voice can't be the default voice")
            if kind == "builtin":
                from .tts import builtin_id
                update["builtin_voice"] = builtin_id(v)
                profile_default = None              # the built-in voice speaks
            else:
                profile_default = v
        from . import tts as _tts
        if profile_default is not _NOCHANGE:
            try:
                pb = _dv()
                if pb is not None:
                    await asyncio.to_thread(pb.set_default_profile, profile_default)
            except Exception:
                log.exception("voice: could not set the default voice profile")
                raise HTTPException(500, "Could not save the default voice") from None
        was_on = settings.switched_on
        if update:
            await asyncio.to_thread(_vc.save_prefs, update)
        if reset:
            await asyncio.to_thread(_vc.forget_prefs, reset)
        fresh = load_settings()
        _tts.apply_live(fresh)
        await apply_switch(was_on, fresh)
        _APPLIED["on"] = fresh.switched_on
        ch = await asyncio.to_thread(_voice_choices, fresh, _admin_view())
        out = _settings_out(fresh, ch)
        # Saved but not in effect: the environment still decides these.
        held = {i: fresh.sources[i]["env"] for i in _flat_ids(update)
                if fresh.sources.get(i, {}).get("source") == "env" and i != "enabled"}
        if held:
            out["overridden"] = held
        if warnings:
            out["warnings"] = warnings
        return out

    @r.put("/rig/token")
    async def put_rig_token(body: dict = Body(...)):
        """Save the rig token to its private file (owner-only permissions). Write-only: nothing
        here, or anywhere, ever returns it."""
        from . import rig as _rig
        if set(body) != {"token"}:
            raise HTTPException(422, "Send {\"token\": \"...\"}")
        if _rig.read_token().source == "env":
            raise HTTPException(409, f"{_rig.TOKEN_ENV} is set in the server's environment, which wins. "
                                     "Remove it there to manage the token here.")
        try:
            await asyncio.to_thread(_rig.write_token, body["token"])
        except ValueError as e:
            raise HTTPException(422, str(e)) from None
        except OSError:
            log.exception("voice: could not save the rig token")
            raise HTTPException(500, "Could not save the token (is the folder writable?)") from None
        return await asyncio.to_thread(_rig.status, load_settings())

    @r.delete("/rig/token")
    async def delete_rig_token():
        from . import rig as _rig
        if _rig.read_token().source == "env":
            raise HTTPException(409, f"{_rig.TOKEN_ENV} is set in the server's environment; remove it there.")
        await asyncio.to_thread(_rig.clear_token)
        out = await asyncio.to_thread(_rig.status, load_settings())
        # The old home-folder file is read but never deleted from here (another install may use it).
        out["legacy_token_left"] = await asyncio.to_thread(_rig.legacy_token_left)
        if out["legacy_token_left"]:
            out["legacy_token_note"] = ("An old token file in the server's home folder "
                                        "(.config/local-chat/speechforge.env) is still read; "
                                        "remove it by hand if no other install uses it.")
        return out

    @r.put("/keys/{kind}")
    async def put_speech_key(kind: str, body: dict = Body(...)):
        """Save the API key of the OpenAI-compatible speech server for ``kind`` (stt | tts), like
        the rig token: write-only, never returned or logged. The key is bound to the server's
        address (its origin) and only ever sent there. ``url`` saves the address in the same
        action: the key first (a refused key changes nothing), then the address (a refused
        address puts the old key back). 409 when the environment decides the key or the address."""
        from . import config as _vc
        from . import providers as _p
        from . import tts as _tts
        if kind not in _p.SPEECH_KEYS:
            raise HTTPException(404, "Unknown key")
        if ("key" not in body or not set(body) <= {"key", "url"} or not isinstance(body.get("key"), str)
                or not isinstance(body.get("url", ""), str)):
            raise HTTPException(422, "Send {\"key\": \"...\"} and, to save the address too, \"url\"")
        env = _p.SPEECH_KEYS[kind][1]
        if _p.env_speech_key(kind):
            raise HTTPException(409, f"{env} is set in the server's environment, which wins. "
                                     "Remove it there to manage the key here.")
        try:
            key = _p.check_speech_key(body["key"])
        except ValueError as e:
            raise HTTPException(422, str(e)) from None
        settings = load_settings()
        field = "stt_url" if kind == "stt" else "hq_url"
        current = getattr(settings, field) or ""
        url = body["url"].strip() if "url" in body else current
        update: dict = {}
        warnings: list[str] = []
        if url != current:
            if settings.sources.get(field, {}).get("source") == "env":
                raise HTTPException(409, f"The server's environment sets {field}, so the address can't change here.")
            try:
                update = _sch.validate_patch({field: url}, extra_keys=ROUTE_KEYS)
            except _sch.SettingError as e:
                raise HTTPException(422, str(e)) from None
            warnings = _check_targets(update, settings)
        if _p.origin_of(url) is None:
            raise HTTPException(422, "Enter the server's address first: the key is only ever sent to that server.")
        before = await asyncio.to_thread(_p.saved_speech_key, kind)
        failed = "Could not save the key: the server's credential store and its private file both refused it."
        try:
            await asyncio.to_thread(_p.write_speech_key, kind, key, url)
        except ValueError as e:
            raise HTTPException(422, str(e)) from None
        except OSError:
            log.error("voice: could not save the %s server key (is the folder writable?)", kind)
            raise HTTPException(500, failed) from None
        # "Saved" only when the key reads back as the one live chats will send to this address.
        if (await asyncio.to_thread(_p.speech_key, kind, url))[0] != key:
            log.error("voice: the %s server key did not read back after saving", kind)
            await asyncio.to_thread(_restore_key, _p, kind, before)
            raise HTTPException(500, failed)
        if update:
            try:
                await asyncio.to_thread(_vc.save_prefs, update)
            except Exception:
                log.exception("voice: could not save %s; the %s key was put back", field, kind)
                await asyncio.to_thread(_restore_key, _p, kind, before)
                raise HTTPException(500, "Could not save the address, so the key was not changed either.") from None
            _tts.apply_live(load_settings())
        out = (await asyncio.to_thread(_p.speech_key_status, _key_urls(load_settings())))[kind]
        if warnings:
            out["warnings"] = warnings
        return out

    @r.delete("/keys/{kind}")
    async def delete_speech_key(kind: str):
        from . import providers as _p
        if kind not in _p.SPEECH_KEYS:
            raise HTTPException(404, "Unknown key")
        if _p.env_speech_key(kind):
            raise HTTPException(409, f"{_p.SPEECH_KEYS[kind][1]} is set in the server's environment; remove it there.")
        await asyncio.to_thread(_p.clear_speech_key, kind)
        return (await asyncio.to_thread(_p.speech_key_status, _key_urls(load_settings())))[kind]

    @r.get("/providers")
    async def get_providers():
        """The speech providers (STT, TTS, turn-taking): health, capabilities, the settings each
        reads; and the installed provider plugins with whether each is enabled."""
        from . import providers as _p
        settings = load_settings()
        return await asyncio.to_thread(_providers_payload, settings, _p)

    @r.get("/models/status")
    async def models_status():
        from . import fetch_job, models
        return {**fetch_job.JOB.status(), "layout": await asyncio.to_thread(_models_layout, models)}

    @r.post("/models/fetch")
    async def models_fetch(body: dict = Body(default={})):
        """Download the speech and Chatterbox models in the background (the same code as
        `dispatch-voice fetch-models`). One job at a time; poll /models/status."""
        from . import fetch_job
        only = body.get("only")
        if only not in (None, "all", "speech", "chatterbox"):
            raise HTTPException(422, "only must be speech, chatterbox or all")
        force, stock = body.get("force", False), body.get("stock", True)
        if not isinstance(force, bool) or not isinstance(stock, bool):
            raise HTTPException(422, "force and stock must be true or false")
        if not fetch_job.JOB.start(None if only in (None, "all") else only, force=force, stock=stock):
            raise HTTPException(409, "A download is already running")
        return fetch_job.JOB.status()

    @r.post("/models/cancel")
    async def models_cancel():
        from . import fetch_job
        if not fetch_job.JOB.cancel():
            raise HTTPException(409, "No download is running")
        return fetch_job.JOB.status()

    @r.post("/models/migrate")
    async def models_migrate(body: dict = Body(default={})):
        """Move the models from the old two folders into the unified one. A dry run unless
        `dry_run` is false; never overwrites; safe to repeat."""
        from . import fetch_job, models
        dry = body.get("dry_run", True)
        if not isinstance(dry, bool):
            raise HTTPException(422, "dry_run must be true or false")
        if not dry and fetch_job.JOB.status()["state"] == "running":
            raise HTTPException(409, "A download is running; try again when it has finished")
        return await asyncio.to_thread(models.migrate, dry_run=dry)

    @r.get("/preview")
    async def voice_preview(request: Request, voice: str, text: str | None = None):
        settings = load_settings()
        if text is not None and len(text) > PREVIEW_MAX_CHARS:
            raise HTTPException(422, f"Keep the sample under {PREVIEW_MAX_CHARS} characters")
        line = (text or "").strip() or PREVIEW_TEXT
        kind = await asyncio.to_thread(classify_voice, settings, voice)
        if kind is None or not voice:
            raise HTTPException(422, "Unknown voice")
        if kind == "profile":
            c = voice_access.caller_of(request)
            if not voice_access.can_use(voice, c):
                raise HTTPException(404, "Unknown voice")       # another profile's clone: not there
        if not settings.enabled or await asyncio.to_thread(settings.missing):
            raise HTTPException(503, "Voice isn't set up on this server")
        try:
            wav = await asyncio.to_thread(_preview_wav, settings, voice, line)
        except PreviewBusy:
            raise HTTPException(503, "The voice engine is busy; try the sample again") from None
        except Exception as e:
            # A provider's renderer failing is the engine's problem, not a
            # server crash: say so in a JSON 503 like the rest of the API.
            log.exception("voice: preview of %s failed", voice)
            raise HTTPException(503, f"Couldn't play a sample of that voice ({type(e).__name__})") from None
        return Response(wav, media_type="audio/wav",
                        headers={"Cache-Control": "private, max-age=300"})

    @r.get("/lab")
    async def voice_lab():
        _require_tool("voice-lab")
        settings = load_settings()
        return await asyncio.to_thread(_lab_info, settings)

    @r.post("/lab/test")
    async def voice_lab_test(request: Request):
        _require_tool("voice-lab")
        settings = load_settings()
        if not settings.enabled or settings.missing():
            raise HTTPException(503, "Turn voice on (and finish setting it up) to run a test")
        size = request.headers.get("content-length")
        if size is not None and (not size.isdigit() or int(size) > LAB_TEST_MAX_BYTES):
            raise HTTPException(413, f"Keep the test under {LAB_TEST_MAX_S} seconds")
        raw = await request.body()
        if len(raw) > LAB_TEST_MAX_BYTES:
            raise HTTPException(413, f"Keep the test under {LAB_TEST_MAX_S} seconds")
        if len(raw) % 2 or len(raw) < LAB_TEST_MIN_BYTES:
            raise HTTPException(422, "Send at least half a second of 16 kHz mono PCM16")
        if not _LAB_LOCK.acquire(blocking=False):
            raise HTTPException(409, "A test is already running")
        try:
            return await _lab_test(settings, raw)
        finally:
            _LAB_LOCK.release()

    @r.post("/acks/rebuild")
    async def voice_acks_rebuild(request: Request, voice: str = ""):
        """Re-render one voice's acknowledgement lines (the Voice lab's Rebuild)."""
        key = voice.strip()
        if key and _vc_mod().clean_voice_id(key) is None:
            raise HTTPException(422, "Unknown voice")
        caller = voice_access.caller_of(request)
        if key and key != "default" and not voice_access.can_use(key, caller):
            raise HTTPException(404, "No acknowledgement lines are kept for that voice")   # another profile's clone
        from . import acks
        if not await asyncio.to_thread(acks.rebuild, key):
            raise HTTPException(404, "No acknowledgement lines are kept for that voice")
        return {"ok": True, "acks": await asyncio.to_thread(_acks_for, caller)}

    return r


def _vc_mod():
    from . import config as _vc
    return _vc


def _validate_bots(raw) -> dict:
    """``bots: {<id>: {backchannel?, follow_up?, locked_voice?}}`` for PATCH: a known
    bot (when the context lists bots), boolean flags, and ``locked_voice`` (a voice
    id that exists, or "" for the same as standard), nothing else."""
    from . import config as _vc
    from .config import clean_bots
    if not isinstance(raw, dict):
        raise HTTPException(422, "bots takes an object of {bot id: {backchannel, follow_up}}")
    known = {getattr(b, "id", None): b for b in context.bots_all()}
    for bot_id, conf in raw.items():
        if not isinstance(bot_id, str) or not bot_id:
            raise HTTPException(422, "bots takes an object of {bot id: {backchannel, follow_up}}")
        if known and bot_id not in known:
            raise HTTPException(422, f"Unknown bot: {bot_id[:40]}")
        if not isinstance(conf, dict):
            raise HTTPException(422, f"bots.{bot_id[:40]} takes an object")
        extra = set(conf) - set(BOT_KEYS) - {"locked_voice"}
        if extra:
            raise HTTPException(422, f"Unknown setting: bots.{bot_id[:40]}.{min(extra)}")
        if "locked_voice" in conf:
            lv = conf["locked_voice"]
            if lv is None or lv == "":
                conf["locked_voice"] = ""
            elif (not isinstance(lv, str) or _vc.clean_voice_id(lv) is None
                  or classify_voice(load_settings(), lv) not in ("profile", "builtin")):
                raise HTTPException(422, f"Unknown voice: {str(lv)[:80]}")
        for k, v in conf.items():
            if k == "locked_voice":
                continue
            if not isinstance(v, bool):
                raise HTTPException(422, f"bots.{bot_id[:40]}.{k} must be true or false")
    return clean_bots(raw)


def effective_bots(settings: VoiceSettings, request=None) -> dict:
    """``{bot id: {backchannel, follow_up}}`` for every bot the context lists
    (the per-bot defaults the Bots-tab popover shows). Since 1.3.1 a ``safe``
    bot is one of them: which bots voice serves is not narrowed by the
    Safe-Mode flag (since 1.3.3 a locked device uses it on those)."""
    out = {}
    visible_bots = _visible_bots(request)
    for b in (visible_bots if visible_bots is not None else context.bots_all()):
        bid = getattr(b, "id", None)
        if not bid:
            continue
        out[bid] = settings.bot(bid, backend=context.bot_backend(bid))
    if visible_bots is not None:
        # DisPatch 4.0: only the bots this caller may use; a bot the file names that the host
        # does not list is not theirs to see, and locked_voice is inert (no Restricted tier).
        return out
    for bid in settings.bots:            # a bot the file names but the context does not (yet)
        if bid not in out and isinstance(bid, str):
            out[bid] = settings.bot(bid)
    for bid, row in out.items():         # only when set, so an untouched bot's row is unchanged
        lv = settings.locked_voice(bid)
        if lv:
            row["locked_voice"] = lv
    return out


def _acks_for(caller) -> dict:
    """``acks.status()`` (keyed by voice id, with the voice's name) cut to the voices this caller
    may use: a personal clone's row is its owner's alone, as in the picker (DisPatch 4.0)."""
    from . import acks
    rows = acks.status()
    if caller is voice_access.LEGACY:
        return rows
    stock = _stock_id()

    def keep(k: str) -> bool:
        if k == "default" or k.startswith("builtin:") or (stock and k == stock):
            return True
        # A cloned voice: only while it exists (a voice that is gone has no owner left to ask).
        try:
            exists = (context.paths().voices_dir / k / "profile.json").is_file()
        except Exception:
            exists = False
        return exists and voice_access.can_use(k, caller)
    return {k: v for k, v in rows.items() if keep(k)}


def _admin_view():
    """The voices the Admin-only settings routes list: household voices only on a host that
    knows profiles (the Lab and default pickers never offer a personal clone), all otherwise."""
    return voice_access.HOUSEHOLD_ONLY if voice_access.tenant_mode() else voice_access.LEGACY


def _visible_bots(request) -> list | None:
    """The bots the caller may use (``ctx.bots_visible(request)``), or None on a host that
    does not have it (every bot is listed, as before) or when there is no request to ask about."""
    ctx = context.get_context()
    fn = getattr(ctx, "bots_visible", None) if ctx is not None else None
    if request is None or not callable(fn):
        return None
    try:
        return list(fn(request) or [])
    except Exception:
        log.exception("voice: ctx.bots_visible failed; listing no bots")
        return []


def locked_status() -> dict:
    """What a LOCKED device may know (DisPatch ≥ 2.3.4 serves it in this
    add-on's ``/api/extensions`` row): is voice on, and can it run. Read fresh
    each time, like ``/api/voice/status``; ``missing()`` is a few stats."""
    settings = load_settings()
    ready = not settings.missing()
    forced = settings.forced
    enabled = (forced == "on") if forced is not None else bool(settings.switch and ready)
    return {"enabled": bool(enabled), "ready": bool(ready)}


async def status_payload(settings: VoiceSettings, request=None) -> dict:
    """``GET /api/voice/status``: today's fields plus the v3 additions that
    exist at this slice (contracts §D)."""
    from dispatch_voice import EXTENSION, __version__

    from . import power
    st = await asyncio.to_thread(settings.status)
    st["extensions"] = list(_LOADED)
    st["voices_ui"] = None                 # the standalone page is `dispatch-voice serve` only
    caller = voice_access.caller_of(request) if request is not None else voice_access.LEGACY
    st.update(await asyncio.to_thread(_voice_choices, settings, caller))
    st["warm"] = _PREWARM.get("state") == "done"
    st["stock_voice"] = _stock_id()
    st["plugins"] = await asyncio.to_thread(_plugins, settings)
    st["langs"] = ["en"]
    # The wire (contracts §D): protocol 3 is spoken to a client that asks for it;
    # `opus` = this server can and may negotiate Opus (libopus present, not `opus: off`).
    from dispatch_voice.transport import PROTO
    from dispatch_voice.transport import opus as _opus
    st["proto"] = PROTO
    st["opus"] = settings.opus != "off" and await asyncio.to_thread(_opus.available)
    st["sessions"] = _sessions_count(settings)
    st["power_hold"] = power.state(settings)
    st["extension"] = {"name": EXTENSION["name"], "version": __version__}
    # DisPatch 4.0 and later (profiles, no locked devices): the pane words its hints for it.
    st["host_profiles"] = voice_access.tenant_mode()
    st["assets_version_at_setup"] = ASSETS_VERSION
    st["acks"] = await asyncio.to_thread(_acks_for, caller)
    st["bots"] = effective_bots(settings, request=request)
    from . import health as _health
    from . import models as _models
    from . import providers as _p
    from . import rig as _rig
    from . import sysreq
    st["rig"] = await asyncio.to_thread(_rig.status, settings)
    # Reason + fix for everything that is not fine (no paths, no keys).
    st["health"] = await asyncio.to_thread(_health.report, settings)
    st["health_state"] = _health.overall(st["health"])
    st["system"] = await asyncio.to_thread(sysreq.check)
    st["providers"] = await asyncio.to_thread(_providers_payload, settings, _p)
    st["models"] = {**_fetch_status(), "layout": await asyncio.to_thread(_models_layout, _models)}
    # Settings the server's ENVIRONMENT decides: {id: variable name} (the pane shows "set by environment").
    st["settings_env"] = {k: v["env"] for k, v in settings.sources.items()
                          if v.get("source") == "env" and v.get("env") and not k.startswith(("device.", "bots."))}
    st["tts_engines"] = _engine_names()
    # Whether each speech-server key is set, where from, and whether it was saved for another
    # address (never the value). Admin only: not even computed for anyone else.
    if not (voice_access.tenant_mode() and not voice_access.is_admin(caller)):
        st["keys"] = await asyncio.to_thread(_p.speech_key_status, _key_urls(settings))
    # The non-secret values the Settings pane edits in place (never a key or a token).
    st["config"] = {"rig_url": settings.rig.url, "stt_url": settings.stt_url, "stt_model": settings.stt_model,
                    "hq_url": settings.hq_url, "hq_model": settings.hq_model,
                    "extensions": list(settings.extensions), "rig_allow": list(settings.rig_allow)}
    if voice_access.tenant_mode() and not voice_access.is_admin(caller):
        _redact_for_voice_user(st)
    return st


def _key_urls(settings) -> dict:
    """The address each speech-server key is sent to (what a saved key must be bound to)."""
    return {"stt": settings.stt_url, "tts": settings.hq_url}


def _restore_key(_p, kind: str, before: tuple) -> None:
    try:
        _p.restore_speech_key(kind, before)
    except Exception:       # noqa: BLE001 - said in the journal; the reply already says it failed
        log.exception("voice: could not put the earlier %s server key back", kind)


#: Status keys only the Admin's settings pane reads (addresses, the provider catalog, install
#: commands, which settings the environment decides, whether a server key is set).
_ADMIN_ONLY_STATUS = ("config", "settings_env", "providers", "models", "system", "keys")


def _redact_for_voice_user(st: dict) -> None:
    """DisPatch 4.0: ``/status`` is ``use_voice`` (every role, the unsigned default profile too).
    A non-Admin keeps what the call screen and the device settings draw from (the switch, ready,
    voices, bots, the wire, the health STATES) and never sees an address or setup detail."""
    for k in _ADMIN_ONLY_STATUS:
        st.pop(k, None)
    rig_st = st.get("rig") or {}
    st["rig"] = {k: rig_st[k] for k in ("enabled", "active", "configured", "state") if k in rig_st}
    st["health"] = [{k: h.get(k) for k in ("id", "state", "code")} for h in (st.get("health") or [])
                    if isinstance(h, dict)]
    st["missing"] = _generic_missing(st.get("missing"))
    plugins = st.get("plugins") or {}
    for part in plugins.values():
        if isinstance(part, dict):
            part.pop("suggested", None)
            if "missing" in part:
                part["missing"] = _generic_missing(part.get("missing"))


def _generic_missing(items) -> list[str]:
    """``missing`` as short reason words for a non-Admin: the client only needs whether the list is
    empty (ready or not); the install commands, package names and environment variables stay with
    the Admin."""
    out: list[str] = []
    for x in items if isinstance(items, list) else []:
        low = str(x).lower()
        if "package" in low:
            word = "components"
        elif "model" in low:
            word = "voice files"
        elif "key" in low or "environment" in low or "_" in low:
            word = "credentials"
        else:
            word = "setup"
        if word not in out:
            out.append(word)
    return out


def _fetch_status() -> dict:
    from . import fetch_job
    st = fetch_job.JOB.status()
    st.pop("log", None)
    return st


def _sessions_count(settings: VoiceSettings) -> dict:
    ctx = context.get_context()
    fn = getattr(ctx, "socket_count", None) if ctx is not None else None
    if fn is not None:
        try:
            open_, max_ = fn("voice")
            return {"open": int(open_), "max": int(max_)}
        except Exception:
            log.exception("voice: socket_count failed")
    from . import ws
    return {"open": ws.open_count(), "max": settings.max_sessions}


#: Keys the route validates itself (they need the switch's lock, a voice lookup, the bot list,
#: or are not settings at all). Everything else comes from the schema.
ROUTE_KEYS = frozenset({"enabled", "default_voice", "reset", "bots", "narrator_voice"})
#: Every key PATCH /api/voice/settings accepts.
SETTING_KEYS = _sch.patchable_keys() | ROUTE_KEYS
#: Keys ``reset`` may put back to the server's default (the Voice lab's).
RESETTABLE = frozenset(s.id for s in _sch.FILE_SETTINGS if s.resettable)

LAB_TEST_MAX_S = 10
LAB_TEST_MAX_BYTES = 16000 * 2 * LAB_TEST_MAX_S
LAB_TEST_MIN_BYTES = 16000            # half a second
LAB_TEST_FALLBACK = "I didn't catch anything that time. Try again a little closer to the microphone."
_LAB_LOCK = threading.Lock()


def _flat_ids(tree: dict, prefix: str = "") -> list[str]:
    """``{"speed": 1, "rt": {"power_hold": "off"}}`` -> ``["speed", "rt.power_hold"]``."""
    ids: list[str] = []
    for k, v in tree.items():
        if k in _sch.TREES and isinstance(v, dict):
            ids += _flat_ids(v, f"{k}.")
        elif k != "bots":
            ids.append(prefix + k)
    return ids


def _engine_names() -> list[str]:
    from . import registry
    return sorted({"auto", "chatterbox", "minimax", *registry.engine_names()})


def _check_targets(update: dict, settings: VoiceSettings) -> list[str]:
    """Where voice audio and text may go. Refuses (422) an address the network policy forbids;
    returns warnings (plain ws:// off the machine). Also names must be ones that exist."""
    warnings: list[str] = []
    rig_up = update.get("rig", {})
    allow = tuple(rig_up["allow"]) if "allow" in rig_up else tuple(settings.rig_allow)
    url = rig_up.get("url")
    checks = [("rig.url", url, ("ws", "wss"))] if url else []
    for key in ("hq_url", "stt_url"):
        if update.get(key):
            checks.append((key, update[key], ("http", "https")))
    for key, value, schemes in checks:
        v = netpolicy.check_url_policy(value, allow, schemes=schemes)
        if not v.ok:
            raise HTTPException(422, f"{key}: {v.reason} {v.fix}")
        if v.warning:
            warnings.append(f"{key}: {v.warning}")
    if "extensions" in update:
        # A module:setup target runs arbitrary code at the next start: only the environment may
        # name one (registry.mount_extensions skips it in voice.yaml). Installed plugin names only.
        new = [t for t in update["extensions"] if ":" in t and t not in settings.extensions]
        if new:
            raise HTTPException(422, "extensions takes installed plugin names; a module:setup target can only "
                                     "be set in DISPATCH_VOICE_EXTENSIONS on the server")
    if "tts_engine" in update and update["tts_engine"] not in _engine_names():
        raise HTTPException(422, "Unknown TTS engine: " + update["tts_engine"][:32]
                            + " (available: " + ", ".join(_engine_names()) + ")")
    for key, kind, extra in (("stt_provider", "stt", ("cpu", "openai")), ("tts_provider", "tts", ("auto", "cpu", "openai"))):
        if key in update:
            from . import providers as _p
            known = sorted({*extra, *_p.REGISTRY.ids(kind)})
            if update[key] not in known:
                label = "speech-to-text" if kind == "stt" else "text-to-speech"
                raise HTTPException(422, f"Unknown {label} provider: " + update[key][:32]
                                    + " (available: " + ", ".join(known) + ")")
    return warnings


def _models_layout(models) -> dict:
    """Where the models live and whether an old layout is left to move. No paths."""
    return {"legacy": models.legacy_present(), "moves": [
        {"family": m["family"], "state": m["state"]} for m in models.plan()]}


def _plugin_name(target: str) -> str:
    """``dispatch_voice_kokoro:setup`` -> ``kokoro``: the name a module target goes by."""
    mod = target.partition(":")[0].split(".")[0]
    return (mod[len("dispatch_voice_"):] if mod.startswith("dispatch_voice_") else mod).replace("_", "-") or target


def _plugin_rows(settings: VoiceSettings, _p) -> list[dict]:
    """The Provider plugins row: the installed entry-point plugins (switchable) plus every plugin
    the server LOADED from the environment (a ``module:setup`` target in DISPATCH_VOICE_EXTENSIONS,
    e.g. a plugin added with ``--with-editable`` that declares no entry point). Each row says
    whether it loaded; an environment-loaded one carries ``source: "env"`` (the switch is not ours)."""
    enabled = {t for t in settings.extensions if ":" not in t}
    rows = [dict(r) for r in _p.discover_entry_points(enabled)]
    loaded = [t for t in _LOADED if t != "dispatch-voice"]
    from_env = settings.sources.get("extensions", {}).get("source") == "env"
    by_name = {r["name"]: r for r in rows}
    for r in rows:
        r["loaded"] = r["name"] in loaded or r.get("target") in loaded
        if r["loaded"] and from_env:
            r["enabled"] = True
            r["source"] = "env"
    for t in loaded:
        if t in by_name or any(r.get("target") == t for r in rows):
            continue
        name = _plugin_name(t)
        if name in by_name:
            by_name[name].update({"enabled": True, "loaded": True, "source": "env"})
            continue
        row = {"name": name, "target": t, "enabled": True, "loaded": True, "source": "env"}
        rows.append(row)
        by_name[name] = row
    return rows


def _providers_payload(settings: VoiceSettings, _p) -> dict:
    return {"providers": _p.REGISTRY.catalog(settings),
            "plugins": _plugin_rows(settings, _p),
            "selected": {"stt": "rig" if settings.rig.enabled else settings.stt_provider,
                         "tts": "rig" if settings.rig.enabled else _tts_selected(settings),
                         "vad": "cpu"}}


def _tts_selected(settings: VoiceSettings) -> str:
    """The provider the TTS select shows: ``openai`` when the HQ server is in use (``hq_url`` set and
    not switched off with ``tts_provider: cpu``), a plugin's id when one was chosen, else ``cpu``."""
    p = settings.tts_provider
    if p == "openai" or (p == "auto" and settings.hq_url):
        return "openai"
    return p if p not in ("auto", "cpu") else "cpu"


def _settings_out(settings: VoiceSettings, ch: dict) -> dict:
    # `max_sessions` is read once, at setup, for the gate's `max_total` (the
    # context is sealed after setup): a changed value is saved but takes effect
    # at the next restart, and the response says so for the Settings pane.
    from . import rig as _rig
    live_max = _sessions_count(settings)["max"]
    tok = _rig.read_token()
    src = {k: v["source"] for k, v in settings.sources.items() if not k.startswith(("device.", "bots."))}
    env = {k: v["env"] for k, v in settings.sources.items() if v.get("source") == "env" and v.get("env")}
    return {"enabled": settings.switched_on, "forced": settings.forced,
            "default_voice": ch["default_voice"], "speed": settings.speed,
            "voice_turn_thinking": settings.voice_turn_thinking or "off",
            "merge_window_s": settings.merge_window_s,
            "hard_silence_s": settings.turn_hard_silence_s,
            "max_sessions": settings.max_sessions,
            "max_sessions_live": live_max,
            "restart_required": settings.max_sessions != live_max,
            "rt": settings.rt_settings(),
            "rp_speech": settings.rp_speech,
            "narrator_voice": settings.narrator_voice,
            "expressive_tags": settings.expressive_tags,
            "gateway_trailer": settings.gateway_trailer,
            "opus": settings.opus, "opus_down_kbps": settings.opus_down_kbps,
            "opus_up_kbps": settings.opus_up_kbps,
            "tts_engine": settings.tts_engine, "stt_provider": settings.stt_provider,
            "tts_provider": settings.tts_provider,
            "stt_url": settings.stt_url, "stt_model": settings.stt_model,
            "hq_url": settings.hq_url, "hq_model": settings.hq_model,
            "extensions": list(settings.extensions),
            "bots": effective_bots(settings),
            "rig": {**settings.rig.to_dict(), "allow": list(settings.rig_allow),
                    "token": {"set": bool(tok.value), "source": tok.source, "problem": tok.problem}},
            # Where each value came from: "env" (the server's environment wins; `env` names the
            # variable, the pane shows "set by environment"), "file" or "default".
            "sources": src, "env": env}


def _stock_id() -> str | None:
    if "dispatch-voice" not in _LOADED:
        return None
    try:
        from . import profiles_bridge
        return profiles_bridge.stock_id()
    except Exception:
        return None


#: What the Built-in voices tool suggests installing while NO provider is
#: registered: the documented optional plugin. Once a provider registers, it
#: describes itself (registry ``info``) and this is not used.
SUGGESTED_BUILTIN = {
    "name": "dispatch-voice-kokoro",
    "module": "dispatch_voice_kokoro",
    "licence": "GPL-3.0-or-later",
    "install": [
        {"where": "plugin", "cmd": "uv run dispatch-voice-kokoro fetch-models"},
        {"where": "env", "cmd": "DISPATCH_VOICE_EXTENSIONS=dispatch_voice_kokoro:setup"},
        {"where": "backend", "cmd": "uv run --offline --with-editable /path/to/dispatch-voice "
                                    "--with-editable /path/to/dispatch-voice-kokoro uvicorn app.main:app"},
    ],
    # 1.6.0: the switch is in Settings > Voice > Provider plugins (the `extensions` setting);
    # the environment variable still works and is deprecated.
    "enable": [{"where": "settings", "cmd": "Settings > Voice > Provider plugins > Enable kokoro"},
               {"where": "env", "cmd": "DISPATCH_VOICE_EXTENSIONS=dispatch_voice_kokoro:setup   # deprecated"}],
}


def _plugins(settings: VoiceSettings) -> dict:
    """The optional pieces, for Settings and the voice tools: installed?
    ready? what is missing? No paths, no keys. A registered built-in voice
    provider names itself (``registry.builtin_info``)."""
    import importlib.util

    from . import registry
    from .engines import chatterbox
    mounted = "dispatch-voice" in _LOADED
    builtin_missing: list[str] = []
    for spec in list(registry._engines.values()):
        if spec.name != "chatterbox":
            builtin_missing += spec.missing_for(settings)
    has = registry.has_builtin_voices()
    info = registry.builtin_info()
    sug = SUGGESTED_BUILTIN
    try:
        sug_present = importlib.util.find_spec(sug["module"]) is not None
    except Exception:
        sug_present = False
    return {
        "cloning": {"installed": True, "ready": mounted,
                    "missing": [] if mounted else chatterbox.missing()},
        "builtin": {"installed": has,
                    # Not registered, but the suggested plugin is importable:
                    # it only needs enabling.
                    "package": has or sug_present,
                    "ready": has and not builtin_missing,
                    "missing": builtin_missing,
                    "name": info.get("name") if has else None,
                    "licence": info.get("licence") if has else None,
                    "models": info.get("models", []) if has else [],
                    "suggested": {k: sug[k] for k in ("name", "licence", "install", "enable")}},
    }


def _lab_info(settings: VoiceSettings) -> dict:
    """Everything the Voice lab shows. Safe for an unlocked client: no key
    values, no file paths; the HQ address is reduced to its host."""
    import os
    from urllib.parse import urlsplit

    from . import config as _vc
    from . import power, registry, stt, tts
    try:
        resolved = (tts._auto_engine(settings, registry)
                    if settings.tts_engine == "auto" else settings.tts_engine)
    except Exception:
        resolved = None
    fb = None
    if resolved and registry.engine_spec(resolved) is not None:
        spec = registry.fallback_for(settings, resolved, registry.engine_spec(resolved).sample_rate)
        fb = spec.name if spec else None
    with stt._ENGINES_LOCK:
        stt_loaded = bool(stt._ENGINES)
    with tts._ENGINES_LOCK:
        tts_loaded = bool(tts._ENGINES)
    hq_host = ""
    if settings.hq_url:
        try:
            hq_host = urlsplit(settings.hq_url).netloc
        except ValueError:
            hq_host = ""
    miss = settings.missing()
    return {
        "switch": settings.switched_on, "forced": settings.forced,
        "enabled": settings.enabled, "ready": not miss, "missing": miss,
        "stt": settings.stt_engine, "smart_turn": settings.smart_turn_path.exists(),
        "tts": settings.tts_engine, "tts_resolved": resolved, "fallback": fb,
        "engines": registry.engine_names(),
        "loaded": stt_loaded or tts_loaded,
        "warm": _PREWARM.get("state", "idle"), "warm_seconds": _PREWARM.get("seconds"),
        "minimax": {"selected": resolved == "minimax",
                    "key_set": bool(os.environ.get("MINIMAX_API_KEY")),
                    "model": settings.minimax_model, "voice": settings.minimax_voice},
        "hq": {"configured": bool(settings.hq_url), "host": hq_host,
               "model": settings.hq_model, "timeout_s": settings.hq_timeout_s},
        "thinking": settings.voice_turn_thinking or "off",
        "thinking_levels": list(THINKING_LEVELS),
        "timings": {
            "merge_window_s": {"value": settings.merge_window_s,
                               "default": _vc._float("VOICE_MERGE_WINDOW", 1.8),
                               "min": MERGE_WINDOW_MIN, "max": MERGE_WINDOW_MAX},
            "hard_silence_s": {"value": settings.turn_hard_silence_s,
                               "default": _vc._float("VOICE_HARD_SILENCE", 1.4),
                               "min": HARD_SILENCE_MIN, "max": HARD_SILENCE_MAX},
        },
        "power_hold": power.state(settings),
        "platform": power.platform_facts(),
        "acks": __import__("dispatch_voice.host.acks", fromlist=["status"]).status(),
        "rig": _rig_lab(settings),
    }


def _rig_lab(settings: VoiceSettings) -> dict:
    """The Voice lab's GPU rig fields: the status plus the deadlines (no token, the
    address reduced to its host)."""
    from . import rig as _rig
    out = _rig.status(settings)
    rs = settings.rig
    out["deadlines"] = {"stt_final_ms": rs.stt_final_deadline_ms, "tts_start_ms": rs.tts_start_deadline_ms,
                        "ahead_ms": rs.ahead_ms, "first_chunk_tokens": rs.first_chunk_tokens}
    return out


async def _lab_test(settings: VoiceSettings, raw: bytes) -> dict:
    """Hear ``raw`` (16 kHz mono PCM16), then say it back: the same engines a
    voice chat uses, timed. Returns the transcript, the spoken audio as a
    base64 WAV and the latency of each step."""
    import base64
    import time

    from . import registry
    from .tts import REPLY_ACTIVITY, speakable
    audio = np.frombuffer(raw, dtype="<i2").astype(np.float32) / 32768.0
    t0 = time.monotonic()
    stt_engine, tts_engine = await warm_models(settings)
    load_ms = round((time.monotonic() - t0) * 1000)
    t1 = time.monotonic()
    text = (await asyncio.to_thread(stt_engine.transcribe, audio) or "").strip()
    stt_ms = round((time.monotonic() - t1) * 1000)
    say = speakable(text) or LAB_TEST_FALLBACK
    pid = await asyncio.to_thread(registry.resolve_profile, None)

    def speak_timed():
        # Never ahead of someone's reply sentence on the engine (review L1).
        REPLY_ACTIVITY.wait_idle(timeout=20)
        t = time.monotonic()
        first = None
        parts = []
        for chunk in tts_engine.stream(say, pid):
            if first is None:
                first = time.monotonic() - t
            parts.append(np.asarray(chunk, "<i2"))
        pcm = np.concatenate(parts) if parts else np.zeros(0, "<i2")
        return pcm, first, time.monotonic() - t

    pcm, first_s, total_s = await asyncio.to_thread(speak_timed)
    rate = int(getattr(tts_engine, "sample_rate", 24000) or 24000)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(pcm.tobytes())
    return {
        "transcript": text, "said": say,
        "heard_ms": round(len(audio) / 16),
        "load_ms": load_ms, "stt_ms": stt_ms,
        "tts_first_ms": round(first_s * 1000) if first_s is not None else None,
        "tts_total_ms": round(total_s * 1000),
        "spoken_ms": round(len(pcm) * 1000 / rate),
        "audio_wav_b64": base64.b64encode(buf.getvalue()).decode("ascii"),
    }


#: What mounted: "dispatch-voice" when the cloned-voice engine and the
#: profile router are up, then every DISPATCH_VOICE_EXTENSIONS target that loaded.
_LOADED: list[str] = []
_NOCHANGE = object()

PREVIEW_TEXT = "Hi, this is how I'll sound in voice chat."
PREVIEW_MAX_CHARS = 120
_PREVIEWS: OrderedDict[tuple, bytes] = OrderedDict()
_PREVIEWS_LOCK = threading.Lock()


def _dv():
    """The profile bridge when the cloned-voice engine is mounted, else None."""
    if "dispatch-voice" not in _LOADED:
        return None
    try:
        from . import profiles_bridge
        from .engines import chatterbox
        return profiles_bridge if chatterbox.available() else None
    except Exception:
        return None


def classify_voice(settings: VoiceSettings, voice) -> str | None:
    """"builtin" | "profile" for a known voice id, None for anything else.
    "" is "use the default" (only meaningful per bot)."""
    from .tts import builtin_id, builtin_voices
    if not isinstance(voice, str) or len(voice) > 80:
        return None
    if voice == "":
        return "default"
    b = builtin_id(voice)
    if b:
        return "builtin" if any(v["id"] == voice for v in builtin_voices(settings)) else None
    pb = _dv()
    if pb is not None and pb.profile_exists(voice):
        return "profile"
    return None


def default_builtin(settings: VoiceSettings, builtins: list[dict]) -> str | None:
    """The built-in voice that speaks when no profile applies: the saved
    choice when the provider still lists it, else the provider's default,
    else its first voice. None without a provider."""
    if not builtins:
        return None
    from .tts import BUILTIN
    want = f"{BUILTIN}{settings.builtin_voice}" if settings.builtin_voice else ""
    ids = [v["id"] for v in builtins]
    if want in ids:
        return want
    return next((v["id"] for v in builtins if v.get("default")), ids[0])


def effective_voice(settings: VoiceSettings, profile_id: str | None) -> str | None:
    """The voice that actually speaks for a session whose resolved profile is
    ``profile_id`` (``registry.resolve_profile``'s answer, where None means "the
    engine's default voice").

    None is resolved the way ``/api/voice/status.default_voice`` is: the built-in
    voice a plugin speaks by default (a box with Kokoro and no cloned default
    — the live box), else the stock voice the cloned engine falls back to, else
    None. The acknowledgement kit, its first-chunk prior and the expressive-tag
    decision key on this, so a Kokoro default is never handed non-word lines or
    told it may write ``[laugh]`` (FR-works 3/4)."""
    if profile_id:
        return profile_id
    from .tts import builtin_voices
    try:
        b = default_builtin(settings, builtin_voices(settings))
    except Exception:
        log.debug("voice: built-in voice list unavailable", exc_info=True)
        b = None
    if b:
        return b
    pb = _dv()
    if pb is not None:
        try:
            return pb.default_profile() or pb.stock_id() or None
        except Exception:
            log.debug("voice: profile store unavailable", exc_info=True)
    return None


def _voice_choices(settings: VoiceSettings, caller=voice_access.LEGACY) -> dict:
    """What the Settings rows render from: default voice, built-ins, profiles.

    ``default_voice`` is the voice a bot with no voice of its own speaks in:
    the default cloned profile, else the plugin's built-in voice, else (no
    built-in voice plugin) the stock synthetic voice, else ""."""
    from .tts import builtin_voices
    pb = _dv()
    builtins = builtin_voices(settings)
    profiles: list[dict] = []
    default = None
    if pb is not None:
        try:
            if not builtins:
                pb.stock_profile(build=False)       # list it once it can exist
            profiles = pb.profiles() if caller is voice_access.LEGACY else pb.profiles_for(caller)
            default = pb.default_profile()
        except Exception:
            log.exception("voice: listing voice profiles failed")
    if not default:
        default = default_builtin(settings, builtins)
    if not default and pb is not None:
        try:
            default = pb.stock_profile(build=False)
        except Exception:
            default = None
    return {"default_voice": default or "",
            "builtin_voices": builtins,
            "profiles": profiles}


class PreviewBusy(Exception):
    """Another sample is rendering, or a chat kept the engine busy too long."""


#: One sample renders at a time, and only between reply sentences: a preview
#: tapped during someone's chat must not delay their next sentence by a
#: whole synth (review L1).
_PREVIEW_SEM = threading.BoundedSemaphore(1)
PREVIEW_WAIT_S = 20.0


def _preview_wav(settings: VoiceSettings, voice: str, text: str) -> bytes:
    from . import tts
    key = (voice, round(settings.speed, 3), text)
    with _PREVIEWS_LOCK:
        if key in _PREVIEWS:
            _PREVIEWS.move_to_end(key)
            return _PREVIEWS[key]
    if not _PREVIEW_SEM.acquire(timeout=PREVIEW_WAIT_S):
        raise PreviewBusy()
    try:
        tts.REPLY_ACTIVITY.wait_idle(timeout=PREVIEW_WAIT_S)
        return _render_preview(settings, voice, text, key)
    finally:
        _PREVIEW_SEM.release()


def _render_preview(settings: VoiceSettings, voice: str, text: str, key: tuple) -> bytes:
    from . import registry, tts
    preview = registry.builtin_preview() if tts.builtin_id(voice) else None
    if preview is not None:
        # The provider renders its own voices, whatever engine is primary.
        pcm, rate = preview(settings, voice, text)
        eng = None
    else:
        eng = tts.shared_engine(settings)
        pcm, rate = eng.synth(text, voice)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(int(rate or (eng.sample_rate if eng is not None else 24000)))
        w.writeframes(np.asarray(pcm, "<i2").tobytes())
    data = buf.getvalue()
    with _PREVIEWS_LOCK:
        _PREVIEWS[key] = data
        while len(_PREVIEWS) > 32:
            _PREVIEWS.popitem(last=False)
    return data
