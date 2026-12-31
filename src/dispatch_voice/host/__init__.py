"""Voice chat: hands-free voice for DisPatch threads (unlocked devices, and since
DisPatch 2.3.4 locked ones on the bots they can chat with).

This package is the host side of the DisPatch Voice add-on: what plugs into
DisPatch's extension host (``app/extensions.py``). DisPatch
discovers the add-on through the ``dispatch.extensions`` entry point, checks
the API handshake and calls :func:`setup` with an ``ExtensionContext``.

Speech runs on this machine's CPU:

* Silero VAD and Smart Turn v3.2 handle turn taking, with turn merge and a
  patience setting.
* Parakeet TDT 0.6B turns speech into text.
* A swappable TTS engine speaks the reply (this package's Chatterbox-Turbo
  by default, with optional plugins such as dispatch-voice-kokoro; see tts.py).

The transcript goes through the app's NORMAL send path (``ctx.submit_turn``),
so a spoken message lands in the thread like a typed one and any bot type
can answer.

Voice chat is OFF until the owner turns it on in Settings › Voice
(``enabled`` in ``<data>/voice.yaml``; ``DISPATCH_VOICE=1`` / ``0`` overrides
the switch), and it needs the model files (``dispatch-voice fetch-models``).
See docs/voice-chat/host.md.
"""
from __future__ import annotations

import logging
from pathlib import Path

log = logging.getLogger("dispatch.voice")

STATIC_DIR = Path(__file__).resolve().parent.parent / "static"


def setup(ctx) -> None:
    """Wire the add-on into DisPatch (in this order):
    (``register_voice_access`` / ``register_profile_data`` when the host has them) →
    ``serve_static`` → ``include_router("/api/voice")`` →
    ``thread_websocket("voice", ws.serve, max_total=max_sessions)`` →
    ``thread_websocket("voice-dictate", dictate.serve, max_total=max_sessions)`` →
    ``thread_websocket("voice-read", read_aloud.serve, max_total=max_sessions)`` →
    ``set_bot_field_validator("voice")`` → ``set_bot_field_validator("voice_rp")`` →
    ``register_tools`` → ``on_startup(prewarm, thread=True)`` →
    ``on_shutdown(release + power.release_all)`` → the add-on's own plugin
    seam ``registry.mount_extensions`` (``DISPATCH_VOICE_EXTENSIONS``, where
    the optional Kokoro plugin plugs in). A raise here is DisPatch's state
    ``failed`` with the routes rolled back; nothing is retried."""
    from . import context, dictate, profiles_bridge, read_aloud, registry, routes, voice_access, ws
    from .config import load_settings
    from .tools import tool_specs

    context.set_context(ctx)
    routes.ASSETS_VERSION = ctx.serve_static(STATIC_DIR, entry="index.js", css=["voice.css"], locales=True)
    settings = load_settings()

    # DisPatch 4.0 and later: per-profile cloned voices. Each hook is feature-tested, so the
    # add-on still runs on a host that has none of them (1.5.x behaviour, nothing registered).
    if hasattr(ctx, "register_voice_access"):
        ctx.register_voice_access(voice_access.voice_access)
    if hasattr(ctx, "register_profile_data"):
        ctx.register_profile_data(count=voice_access.profile_count, purge=voice_access.profile_purge)

    router = routes.build_router()
    profiles_router = profiles_bridge.install()
    if profiles_router is not None:
        router.include_router(profiles_router, prefix="/profiles")
    ctx.include_router(router, prefix="/api/voice", body_limits=routes.body_limits())

    ctx.thread_websocket("voice", ws.serve, max_total=settings.max_sessions)
    # Speaking into the message box: words only, no conversation (dictate.py).
    ctx.thread_websocket("voice-dictate", dictate.serve, max_total=settings.max_sessions)
    # A bot's written reply in its voice (read_aloud.py).
    ctx.thread_websocket("voice-read", read_aloud.serve, max_total=settings.max_sessions)
    if hasattr(ctx, "locked_status"):
        # DisPatch ≥ 2.3.4: a locked device mounts the add-on too and reads this
        # (every /api/voice route stays unlocked-only). Two booleans, no names.
        ctx.locked_status(routes.locked_status)
    ctx.set_bot_field_validator("voice", routes.validate_bot_voice)
    ctx.set_bot_field_validator("voice_rp", routes.validate_bot_voice_rp)
    ctx.register_tools(tool_specs())
    ctx.on_startup(routes.prewarm_start, thread=True)
    ctx.on_shutdown(routes.shutdown)

    loaded = ["dispatch-voice"] if profiles_router is not None else []
    loaded += registry.mount_extensions(ctx)
    routes._LOADED[:] = loaded
    log.info("voice: DisPatch Voice set up (api %s, cloned voices %s, plugins %s, power hold %s)",
             getattr(ctx, "api_version", "?"), "on" if profiles_router is not None else "off (models not fetched)",
             loaded[1:] or "none", settings.power_hold)
