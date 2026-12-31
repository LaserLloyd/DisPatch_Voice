"""Dictation: ``serve(ws, sock)`` is the body of ``/ws/voice-dictate/{thread_id}``.

Someone speaks into DisPatch's message box and gets the words back. Nothing is
sent to a bot and nothing is kept: the sound lives in memory for as long as the
socket is open, and neither the sound nor the words are written to a file or
the log.

The gate is DisPatch's, the same as for a voice chat (Origin, the voice
permission, the thread is the caller's). The recogniser is the one the voice
chat uses, loaded once per process and shared.

The wire, small enough to be written down here:

* page → server: binary messages of 16-bit mono PCM at 16 kHz (any length), as
  they are recorded or, for "try again", as fast as the line takes them; then
  the text message ``{"type": "end"}``.
* server → page: ``{"type": "words", "text": …}`` while the person speaks,
  always ALL words so far; ``{"type": "quiet", "ms": …}`` when they stop (how long ago)
  and, with 0, when they go on; after ``end`` one ``{"type": "final", "text": …}``
  and the close (1000).

Closes: 1013 with the voice chat's own reasons (switched off, models missing,
busy), 1008 when the person was signed out meanwhile, 1011 when the recogniser
failed. The page keeps the recording, so each of them can be tried again.
"""
from __future__ import annotations

import asyncio
import contextlib
import json
import logging
import time

import numpy as np

from . import routes, stt, vad_turn
from . import ws as voice_ws
from .config import VoiceSettings, load_settings
from .routes import MODELS_MISSING, OFF_SERVER, OFF_SETTINGS, UNAVAILABLE

log = logging.getLogger("dispatch.voice")

FRAME = 512                 # what Silero takes at a time (32 ms)
SAMPLE_RATE = 16000
SILENCE_PROB = 0.35         # as in rt.stt_stream
SPEECH_PROB = 0.5           # Silero's own mark for "somebody speaks"
#: Written text wants whole sentences: the voice chat's short pieces (5 s, cut at 0.3 s of quiet) gave
#: "at the top. maybe three or four lines that says what went wrong. and" where one breath was meant.
WRITTEN = {"commit_after_s": 7.0, "commit_silence_s": 0.5, "tail_max_s": 20.0}
PAUSE_S = 0.3               # quiet for this long: the words so far are made final ahead of time
KEPT_QUIET_S = 1.0          # of a longer quiet only this much is given on: recognisers hear words in silence
BEFORE = 8                  # frames before a word that come with it (0.25 s: its soft beginning)
LOOK_S = 0.1                # how often the listener looks whether there is something to do
CHECK_S = 5.0               # how often it asks whether the person is still signed in


class RecogniserFailed(Exception):
    """A call of the recogniser raised; the words would have a hole."""


class Listener:
    """The recogniser over one recording. Every method blocks (threads only)."""

    def __init__(self, settings: VoiceSettings, engine, vad) -> None:
        from dispatch_voice.rt.stt_stream import build_streaming_stt
        self._engine = engine
        self._vad = vad
        self._rest = np.zeros(0, np.float32)
        self.failed = False
        self.heard = False              # nobody spoke: a recogniser hears words in noise too
        self.seconds = 0.0
        self.quiet_s = KEPT_QUIET_S     # nobody has spoken yet
        self._before: list[tuple[np.ndarray, float]] = []
        self.words = build_streaming_stt(settings, self)
        for name, value in WRITTEN.items():
            if hasattr(self.words, name):
                setattr(self.words, name, value)

    def transcribe(self, audio: np.ndarray) -> str:
        """The shared engine, but a failure is remembered: the streaming recogniser
        turns one into "no words here", and a text with a hole looks like a good one."""
        try:
            return self._engine.transcribe(audio)
        except Exception:
            self.failed = True
            raise

    def push(self, pcm: bytes) -> None:
        a = np.frombuffer(pcm[:len(pcm) // 2 * 2], "<i2").astype(np.float32) / 32768.0
        self.seconds += a.size / SAMPLE_RATE
        a = np.concatenate([self._rest, a])
        whole = a.size // FRAME * FRAME
        self._rest = a[whole:]
        for i in range(0, whole, FRAME):
            frame = a[i:i + FRAME]
            p = self._vad(frame)
            self.heard = self.heard or p >= SPEECH_PROB
            self.quiet_s = self.quiet_s + FRAME / SAMPLE_RATE if p < SILENCE_PROB else 0.0
            self._before.append((frame, p))
            if self.quiet_s > KEPT_QUIET_S:
                del self._before[:-BEFORE]
                continue
            for f, q in self._before:
                self.words.push(f, vad_prob=q)
            self._before.clear()

    def look(self) -> str | None:
        """All words so far when there was something new to hear, else None. In a
        pause the open part is worked out at once, so that nothing is left to do
        when the person ends there."""
        if not self.heard:
            return None
        p = self.words.at_pause() if self.quiet_s >= PAUSE_S else self.words.tick()
        return None if p is None else p.text

    def final(self) -> str:
        if not self.heard:
            return ""
        if self._rest.size:
            self.words.push(self._rest, vad_prob=1.0)
            self._rest = self._rest[:0]
        text = self.words.final()
        if self.failed:
            raise RecogniserFailed
        return text


async def serve(ws, sock, *, settings: VoiceSettings | None = None) -> None:
    """The handler DisPatch calls for a gated ``/ws/voice-dictate/{thread_id}`` socket."""
    if settings is None:
        routes.ensure_switch_watch()
        settings = await asyncio.to_thread(load_settings)
        await routes.sync_switch(settings)
    if not settings.switched_on:
        await sock.close_unavailable(OFF_SERVER if settings.forced == "off" else OFF_SETTINGS)
        return
    if await asyncio.to_thread(settings.missing_to_hear):
        await sock.close_unavailable(MODELS_MISSING)
        return
    # Accept first: the page sends what it records while a cold recogniser loads.
    await ws.accept()
    # Counts as "somebody is speaking" for the queue that renders acknowledgements in quiet times.
    place = voice_ws._Reservation()
    voice_ws._SESSIONS[id(place)] = place
    try:
        await _listen(ws, sock, settings)
    except Exception as e:
        if type(e).__name__ != "WebSocketDisconnect":
            log.exception("voice: dictation failed")
            with contextlib.suppress(Exception):
                await ws.close(code=1011, reason="the recogniser failed")
    finally:
        voice_ws._SESSIONS.pop(id(place), None)


async def _listen(ws, sock, settings: VoiceSettings) -> None:
    ended = asyncio.Event()             # the person is done, or the page went away
    gone = False
    sound: list[bytes] = []

    async def receive() -> None:
        nonlocal gone
        while not ended.is_set():
            m = await ws.receive()
            if m.get("type") == "websocket.disconnect":
                gone = True
                ended.set()
            elif m.get("bytes"):
                sound.append(m["bytes"])
            elif m.get("text") and json.loads(m["text"]).get("type") == "end":
                ended.set()

    receiver = asyncio.create_task(receive(), name="voice-dictate-receive")
    # A receiver that fails must end the recording too, not leave it waiting for more.
    receiver.add_done_callback(lambda _t: ended.set())
    looking: asyncio.Task | None = None
    try:
        engine, vad = await asyncio.gather(
            asyncio.to_thread(stt.shared_engine, settings),
            asyncio.to_thread(vad_turn.SileroVAD, settings.silero_path))
        listener = await asyncio.to_thread(Listener, settings, engine, vad)

        async def take() -> None:
            got = b"".join(sound)
            sound.clear()
            if got:                     # off the loop: "try again" brings minutes at once
                await asyncio.to_thread(listener.push, got)

        said, quiet, checked = "", True, time.monotonic()
        sock.touch()
        while not ended.is_set():
            with contextlib.suppress(asyncio.TimeoutError):
                await asyncio.wait_for(ended.wait(), LOOK_S)
            await take()
            if listener.heard and quiet != (listener.quiet_s >= PAUSE_S):
                quiet = not quiet
                await ws.send_json({"type": "quiet", "ms": round(listener.quiet_s * 1000) if quiet else 0})
            if looking is not None and looking.done():
                text, looking = looking.result(), None
                if text and text != said:
                    said = text
                    await ws.send_json({"type": "words", "text": text})
            if looking is None and not ended.is_set():
                looking = asyncio.create_task(asyncio.to_thread(listener.look))
            if time.monotonic() - checked >= CHECK_S:
                checked = time.monotonic()
                if not sock.session_live():
                    await ws.close(code=1008, reason="signed out")
                    return
                sock.touch()
        if gone:
            return
        if receiver.done():
            receiver.result()           # raises what ended it, if it was not the person
        t0 = time.monotonic()
        await take()
        text = await asyncio.to_thread(listener.final)
        await ws.send_json({"type": "final", "text": text})
        await ws.close(code=1000)
        log.info("voice: dictation of %.1f s, the last words %d ms after its end",
                 listener.seconds, round((time.monotonic() - t0) * 1000))
    finally:
        receiver.cancel()
        if looking is not None:
            looking.cancel()
