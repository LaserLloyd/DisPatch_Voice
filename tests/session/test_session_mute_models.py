"""The server half of the device-side Mute (1.7.1), with the REAL turn detector, marker ``models``.

Muted with the Mute button, the client sends silence in place of the microphone and tells the
server nothing (tests/js/worklet.test.js, drive.test.js). This proves the other half on the
production detector (Silero VAD + the endpointer): the listener is part-way through a recorded
7 s sentence, the audio turns to digital silence, no `pause` arrives, and what was said is their
turn, ended the ordinary way. Skipped when the speech models are not on disk.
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


def clip(name: str, seconds: float) -> bytes:
    with wave.open(str(CLIPS / f"{name}.wav")) as w:
        assert (w.getframerate(), w.getnchannels(), w.getsampwidth()) == (16000, 1, 2)
        return w.readframes(int(seconds * 16000))


def silence(seconds: float) -> bytes:
    return np.zeros(int(seconds * 16000), "<i2").tobytes()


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


async def test_words_then_the_silence_of_a_muted_microphone_end_the_turn_with_no_pause_message():
    s, ws, stt, submitted = real_session()
    task = asyncio.create_task(s.run())
    ws.push_json({"type": "start"}); await settle(5)
    push(ws, silence(0.5)); push(ws, clip("medium", 4.0)); push(ws, silence(3.0))
    assert await wait_until(lambda: submitted), "the sentence before the mute was never sent"
    assert submitted == ["can you remind me to call the dentist"]
    assert len(ws.json_of("eot")) == 1 and ws.json_of("eot")[0]["reason"] != "mute"
    assert 3.0 <= stt.heard_s[0] <= 4.8, stt.heard_s      # what was said, not a fragment
    assert s.listening is True, "the server was told nothing: it is not paused"
    ws.hang_up(); await task


async def test_a_muted_microphone_in_a_quiet_room_sends_nothing():
    s, ws, stt, submitted = real_session()
    task = asyncio.create_task(s.run())
    ws.push_json({"type": "start"}); await settle(5)
    push(ws, silence(4.0)); await settle(40)
    assert not submitted and not ws.json_of("eot") and stt.heard_s == []
    ws.hang_up(); await task
