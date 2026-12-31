"""``/ws/voice-dictate/{thread}``: sound in, all words so far out, the final words after
``end``; the voice chat's own refusals; nothing sent to a bot, nothing written or logged."""
from __future__ import annotations

import asyncio
import logging

import numpy as np
import pytest

from dispatch_voice.host import dictate, routes, setup, stt, vad_turn
from dispatch_voice.host import ws as voice_ws
from dispatch_voice.host.config import VoiceSettings
from dispatch_voice.host.engines import chatterbox
from settling import pause

THREAD = "t-voice-1"
LOUD = (np.full(1600, 8000, "<i2")).tobytes()        # 100 ms of "speech" for the fake detector
QUIET = np.zeros(1600, "<i2").tobytes()


class Engine:
    """Says one word for each half second it is given."""
    broken = False

    def transcribe(self, audio):
        if self.broken:
            raise RuntimeError("made up")
        return " ".join(["word"] * (audio.size // 8000))


@pytest.fixture
def desk(host_env, monkeypatch, no_models):
    engine = Engine()
    monkeypatch.setattr(chatterbox, "available", lambda: False)
    monkeypatch.setenv("DISPATCH_VOICE", "1")
    monkeypatch.setattr(VoiceSettings, "missing_to_hear", lambda self: [])
    monkeypatch.setattr(stt, "shared_engine", lambda settings: engine)
    monkeypatch.setattr(vad_turn, "SileroVAD", lambda path: lambda frame: float(abs(frame).max() > .1))
    setup(host_env)
    return host_env, engine


async def until(cond, timeout=5.0):
    end = asyncio.get_running_loop().time() + timeout
    while not cond():
        assert asyncio.get_running_loop().time() < end, "not within the time"
        await pause(0.02)


async def test_words_while_speaking_then_the_final_ones(desk, fake_engines, caplog):
    ctx, _ = desk
    caplog.set_level(logging.DEBUG)
    ws = fake_engines.FakeWS()
    task = asyncio.create_task(ctx.connect("voice-dictate", THREAD, ws))
    for _ in range(10):
        ws.push_audio(LOUD)
    await until(lambda: ws.json_of("words"))
    assert voice_ws._SESSIONS and voice_ws.open_count() == 0      # quiet-time renders wait; it is no voice chat
    ws.push_audio(QUIET * 5)
    await until(lambda: len(ws.json_of("quiet")) == 2)
    for _ in range(10):
        ws.push_audio(LOUD)
    ws.push_json({"type": "end"})
    await task
    assert [q["ms"] > 0 for q in ws.json_of("quiet")][:2] == [False, True]
    assert ws.json_of("words")[0]["text"].startswith("word")
    assert ws.json_of("final") == [{"type": "final", "text": "word word word word word"}] and ws.closed_with == 1000
    assert not ctx.calls_to("submit_turn") and not voice_ws._SESSIONS
    assert "word word" not in caplog.text


async def test_a_whole_recording_at_once_and_silence_alone(desk, fake_engines):
    ctx, _ = desk
    ws = fake_engines.FakeWS()
    ws.push_audio(LOUD * 30)
    ws.push_json({"type": "end"})
    await ctx.connect("voice-dictate", THREAD, ws)
    assert ws.json_of("final")[0]["text"] == "word word word word word word"
    ws = fake_engines.FakeWS()
    ws.push_audio(QUIET * 30)
    ws.push_json({"type": "end"})
    await ctx.connect("voice-dictate", THREAD, ws)
    assert ws.json_of("final") == [{"type": "final", "text": ""}]


async def test_a_failing_recogniser_is_a_failure_not_a_hole(desk, fake_engines):
    ctx, engine = desk
    engine.broken = True
    ws = fake_engines.FakeWS()
    ws.push_audio(LOUD * 10)
    ws.push_json({"type": "end"})
    await ctx.connect("voice-dictate", THREAD, ws)
    assert ws.closed_with == 1011 and not ws.json_of("final")


async def test_hang_up_ends_it(desk, fake_engines):
    ctx, _ = desk
    ws = fake_engines.FakeWS()
    ws.push_audio(LOUD * 10)
    ws.hang_up()
    await ctx.connect("voice-dictate", THREAD, ws)
    assert not ws.json_of("final") and not voice_ws._SESSIONS


async def test_refused_when_off_or_without_a_recogniser(host_env, monkeypatch, fake_engines, no_models):
    monkeypatch.setattr(chatterbox, "available", lambda: False)
    setup(host_env)
    ws = fake_engines.FakeWS()
    await host_env.connect("voice-dictate", THREAD, ws)
    assert ws.closed_with == 1013 and ws.close_reason == routes.OFF_SETTINGS
    monkeypatch.setenv("DISPATCH_VOICE", "1")
    monkeypatch.setattr(VoiceSettings, "missing_to_hear", lambda self: ["model x"])
    ws = fake_engines.FakeWS()
    await host_env.connect("voice-dictate", THREAD, ws)
    assert ws.closed_with == 1013 and ws.close_reason == routes.MODELS_MISSING


def test_status_offers_it_without_a_voice_that_speaks(monkeypatch):
    monkeypatch.setenv("DISPATCH_VOICE", "1")
    monkeypatch.setattr(VoiceSettings, "missing_to_hear", lambda self: [])
    monkeypatch.setattr(VoiceSettings, "_tts_missing", lambda self: ["a voice"])
    from dispatch_voice.host.config import load_settings
    st = load_settings().status()
    assert st["dictation"] is True and st["ready"] is False
    monkeypatch.setenv("DISPATCH_VOICE", "0")
    assert load_settings().status()["dictation"] is False
