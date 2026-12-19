"""Mute mid-sentence with the REAL turn detector (Silero VAD + the endpointer), marker ``models``.

The fakes in test_session_mute.py script the detector; this drives the production one with a
recorded sentence so the cut is proven on the real `TurnDetector.end_turn`: the listener is
part-way through a 7 s sentence, mutes, and what was said before the mute is the turn. Skipped
when the speech models are not on disk.
"""
from __future__ import annotations

import asyncio
import importlib.util
import wave
from pathlib import Path

import numpy as np
import pytest
from fakes import FakeTTS, FakeWS

from dispatch_voice.host.config import VoiceSettings
from dispatch_voice.host.session import VoiceHost, VoiceSession
from session.test_session import settle, wait_until

_spec = importlib.util.spec_from_file_location(
    "core_rt_conftest_mute",
    Path(__file__).resolve().parents[2] / "packages" / "forge-voice-core" / "tests" / "rt" / "conftest.py")
_core_rt = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_core_rt)

pytestmark = [pytest.mark.models,
              pytest.mark.skipif(not _core_rt.have_speech_models(), reason="Silero model missing")]

THREAD = "t-1"
CLIPS = Path(__file__).resolve().parents[1] / "fixtures" / "clips"
CHUNK = 640          # 20 ms of 16 kHz PCM16


class RecordingSTT:
    """Answers a fixed text and keeps the audio it was given (seconds)."""

    def __init__(self):
        self.heard_s: list[float] = []

    def transcribe(self, audio):
        self.heard_s.append(len(audio) / 16000)
        return "can you remind me to call the dentist"


def clip(name: str, seconds: float | None = None) -> bytes:
    with wave.open(str(CLIPS / f"{name}.wav")) as w:
        assert (w.getframerate(), w.getnchannels(), w.getsampwidth()) == (16000, 1, 2)
        n = w.getnframes() if seconds is None else int(seconds * 16000)
        return w.readframes(n)


def real_session():
    from dispatch_voice.host.vad_turn import Endpointer, EndpointerConfig, SileroVAD, TurnDetector
    det = TurnDetector(SileroVAD(_core_rt.speech_models_dir() / "silero_vad.onnx", threads=1),
                       Endpointer(EndpointerConfig(), None))
    ws, stt, submitted = FakeWS(), RecordingSTT(), []

    async def submit(tid, text):
        submitted.append(text)
        return "m-user"

    s = VoiceSession(ws, thread_id=THREAD, settings=VoiceSettings(flag="1", ack_after_s=0.05, merge_window_s=0.15),
                     detector=det, stt_engine=stt, tts_engine=FakeTTS(), host=VoiceHost(submit=submit))
    return s, ws, stt, submitted


def push(ws, pcm: bytes) -> None:
    for i in range(0, len(pcm), CHUNK):
        ws.push_audio(pcm[i:i + CHUNK])


async def test_real_detector_mute_part_way_through_a_sentence_sends_what_was_said():
    s, ws, stt, submitted = real_session()
    task = asyncio.create_task(s.run())
    ws.push_json({"type": "start"}); await settle(5)
    # 0.5 s of room, then the first 4 s of a 7.3 s sentence (no pause in it), then Mute: the
    # audio is still in the queue when the control message is handled.
    push(ws, np.zeros(8000, "<i2").tobytes()); push(ws, clip("medium", 4.0))
    ws.push_json({"type": "pause", "end_turn": True})
    assert await wait_until(lambda: submitted), "nothing was sent: the open sentence was lost with the mute"
    assert submitted == ["can you remind me to call the dentist"]
    assert [m["reason"] for m in ws.json_of("eot")] == ["mute"]
    assert 3.0 <= stt.heard_s[0] <= 4.6, stt.heard_s     # what was said before the mute, not a fragment
    assert s.listening is False
    ws.hang_up(); await task


async def test_real_detector_mute_in_a_quiet_room_sends_nothing():
    s, ws, stt, submitted = real_session()
    task = asyncio.create_task(s.run())
    ws.push_json({"type": "start"}); await settle(5)
    push(ws, np.zeros(32000, "<i2").tobytes())
    ws.push_json({"type": "pause", "end_turn": True}); await settle(40)
    assert not submitted and not ws.json_of("eot") and stt.heard_s == []
    ws.hang_up(); await task
