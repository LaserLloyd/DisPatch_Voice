"""Reading a reply aloud: ``serve(ws, sock)`` is the body of ``/ws/voice-read/{thread_id}``.

The page shows a bot's written reply as it arrives and sends its text here; what comes back is that
text in the bot's voice, sentence by sentence, each as it is made. One socket reads one reply. The voice, the role-play mode, the
sentences and the rig are those of the voice chat. Nothing is written to a file or the log.

The gate is DisPatch's, the same as for a voice chat.

The wire:

* page → server: ``{"type": "text", "text": …}`` for each piece of the reply, ``{"type": "end"}``
  after the last one. To stop, the page closes the socket.
* server → page: for each sentence ``{"type": "say", "text", "rate", "pause_ms"}`` when the voice begins
  to make it, binary messages of 16-bit mono PCM as they come, ``{"type": "said"}``. ``pause_ms`` is
  the quiet before it (a code block or a table was left out). ``{"type": "done"}`` and the close (1000)
  after the last.

Closes: 1013 with the voice chat's own reasons, 1011 when the voice failed.
"""
from __future__ import annotations

import asyncio
import contextlib
import json
import logging
import threading

import numpy as np

from ..text.speech_text import RpRenderer, SentenceSplitter, normalise
from . import acks, routes, tts, voice_access
from . import ws as voice_ws
from .config import VoiceSettings, load_settings
from .routes import MODELS_MISSING, OFF_SERVER, OFF_SETTINGS
from .session import feed_canonical

log = logging.getLogger("dispatch.voice")

PAUSE_MS = 400              # for a code block or a table that is not read
_FENCES = ("```", "~~~")


class Readable:
    """What of a reply is read out: everything but code blocks and tables. ``push`` and ``end`` give
    the pieces of text in order, and ``None`` where something was left out."""

    def __init__(self) -> None:
        self._held = ""             # the start of a line that may still become one of them
        self._fence = ""
        self._in_line = False
        self._table = False

    def push(self, text: str, *, last: bool = False) -> list[str | None]:
        out: list[str | None] = []
        buf, self._held = self._held + text, ""
        while buf:
            line, newline, rest = buf.partition("\n")
            if self._in_line:
                out.append(line + newline)
                self._in_line, buf = not newline, rest
                continue
            whole = bool(newline) or last
            start = line.strip()
            if not whole and (self._fence or not start or start[0] == "|" or start[:3] in _FENCES
                              or start in ("`", "``", "~", "~~")):
                self._held = buf
                break
            if self._fence:
                if start.startswith(self._fence):
                    self._fence = ""
            elif start[:3] in _FENCES:
                if start[:3] not in start[3:]:
                    self._fence = start[:3]
                out.append(None)
            elif start[:1] == "|":
                if not self._table:
                    out.append(None)
            else:
                out.append(line + newline)
                self._in_line = not newline
            self._table = start[:1] == "|"
            buf = rest
        return out


class _Reading(voice_ws._Reservation):
    """A reply being read counts as "somebody is speaking" for the queue that renders acknowledgements
    in quiet times; voice switched off, a newer socket or a closed page ends it at once."""

    def __init__(self) -> None:
        super().__init__()
        self.stop = threading.Event()

    def cancel(self, code: int, reason: str) -> None:
        super().cancel(code, reason)
        self.stop.set()


async def serve(ws, sock, *, settings: VoiceSettings | None = None) -> None:
    """The handler DisPatch calls for a gated ``/ws/voice-read/{thread_id}`` socket."""
    if settings is None:
        routes.ensure_switch_watch()
        settings = await asyncio.to_thread(load_settings)
        await routes.sync_switch(settings)
    if not settings.switched_on:
        await sock.close_unavailable(OFF_SERVER if settings.forced == "off" else OFF_SETTINGS)
        return
    if await asyncio.to_thread(settings.missing_to_speak):
        await sock.close_unavailable(MODELS_MISSING)
        return
    await ws.accept()
    place = _Reading()
    voice_ws._SESSIONS[id(place)] = place
    on_replaced = getattr(sock, "on_replaced", None)
    if callable(on_replaced):
        on_replaced(place.stop.set)
    rig_session = await voice_ws.open_rig(settings)
    try:
        await _read(ws, sock, settings, rig_session, place.stop)
    except Exception as e:
        if type(e).__name__ != "WebSocketDisconnect":
            log.exception("voice: reading aloud failed")
            with contextlib.suppress(Exception):
                await ws.close(code=1011, reason="the voice failed")
    finally:
        voice_ws._SESSIONS.pop(id(place), None)
        await voice_ws._close_rig(rig_session)


async def _read(ws, sock, settings: VoiceSettings, rig_session, stop: threading.Event) -> None:
    inbox: asyncio.Queue[str | None] = asyncio.Queue()      # None: the reply is all here

    async def receive() -> None:
        try:
            while True:
                m = await ws.receive()
                if m.get("type") == "websocket.disconnect":
                    stop.set()
                    return
                if m.get("text"):
                    frame = json.loads(m["text"])
                    if frame.get("type") == "text":
                        inbox.put_nowait(str(frame.get("text") or ""))
                    elif frame.get("type") == "end":
                        inbox.put_nowait(None)
        finally:
            inbox.put_nowait(None)

    receiver = asyncio.create_task(receive(), name="voice-read-receive")
    try:
        engine = await asyncio.to_thread(tts.shared_engine, settings)
        owner = {"bot_owner": voice_access.bot_owner_of(sock.bot, sock)} if voice_access.declares_voice_access() else {}
        voice = await asyncio.to_thread(lambda: routes.voice_for_bot(
            settings, engine, getattr(sock.bot, "id", None), **owner))
        how = await asyncio.to_thread(lambda: voice_ws.speech_options(
            settings, engine, sock.bot, acks.resolved_voice(settings, voice), **owner))
        if rig_session is not None:
            from .engines.rig_tts import ReplyEngine
            engine = ReplyEngine(engine, rig_session)
            rig_session.conn._spawn(rig_session.sync_voices([voice, how["narrator_id"]]))
        seq = pause_ms = 0
        loop = asyncio.get_running_loop()

        async def speak(role: str, words: str) -> None:
            nonlocal seq, pause_ms
            speaker = (how["narrator_id"] or voice) if role == "narrator" else voice
            await ws.send_json({"type": "say", "text": words, "rate": engine.sample_rate, "pause_ms": pause_ms})
            chunks: asyncio.Queue[bytes | None] = asyncio.Queue()
            making = asyncio.create_task(asyncio.to_thread(
                _synth, engine, words, speaker, stop, seq,
                lambda c: loop.call_soon_threadsafe(chunks.put_nowait, c)))
            while (pcm := await chunks.get()) is not None:
                if not stop.is_set():
                    await ws.send_bytes(pcm)
            await making                    # raises what broke the voice
            if stop.is_set():
                return
            await ws.send_json({"type": "said"})
            sock.touch()
            seq, pause_ms = seq + 1, 0

        readable, splitter, pending = Readable(), SentenceSplitter(), ""
        renderer = RpRenderer(how["rp_mode"])
        last = False
        while not last:
            text = await inbox.get()
            last = text is None
            pieces = readable.push(text or "", last=last)
            for piece in [*pieces, ""] if last else pieces:
                left_out = piece is None
                spans, pending = feed_canonical(splitter, pending, piece or "",
                                                final=left_out or (last and piece == ""))
                for span in spans:
                    for role, words in renderer.render(normalise(span.text, tags_ok=how["tags_ok"])):
                        await speak(role, words)
                        if stop.is_set():
                            return
                if left_out:
                    pause_ms = PAUSE_MS
        done = getattr(engine, "reply_done", None)
        if callable(done):
            done(_RID)
        await ws.send_json({"type": "done"})
        await ws.close(code=1000)
    finally:
        stop.set()
        receiver.cancel()


_RID = "read"               # one socket is one reply: the rig's context needs a name for it


def _synth(engine, words: str, voice: str | None, stop: threading.Event, seq: int, give) -> None:
    """One sentence (blocking): ``give`` gets its PCM16 piece by piece, then ``None``."""
    tts.REPLY_ACTIVITY.enter()
    try:
        reply = getattr(engine, "stream_reply", None)
        chunks = (reply(words, voice, stop, seq=seq, rid=_RID) if callable(reply)
                  else engine.stream(words, voice, stop))
        for c in chunks:
            give(np.asarray(c, "<i2").tobytes())
    finally:
        tts.REPLY_ACTIVITY.exit()
        give(None)
