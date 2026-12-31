"""``/ws/voice-read/{thread}``: a reply's text in, its sentences as sound out; the
voice chat's own voice, role-play mode and refusals; nothing sent to a bot, nothing logged."""
from __future__ import annotations

import asyncio
import logging

import pytest

from dispatch_voice.host import read_aloud, routes, setup, tts
from dispatch_voice.host import ws as voice_ws
from dispatch_voice.host.config import VoiceSettings
from dispatch_voice.host.engines import chatterbox
from fakes import FakeTTS

THREAD = "t-voice-1"


@pytest.fixture
def desk(host_env, monkeypatch, no_models):
    engine = FakeTTS()
    monkeypatch.setattr(chatterbox, "available", lambda: False)
    monkeypatch.setenv("DISPATCH_VOICE", "1")
    monkeypatch.setattr(VoiceSettings, "missing_to_speak", lambda self: [])
    monkeypatch.setattr(tts, "shared_engine", lambda settings: engine)
    setup(host_env)
    return host_env, engine


async def read(ctx, fake_engines, *pieces, end=True):
    ws = fake_engines.FakeWS()
    for p in pieces:
        ws.push_json({"type": "text", "text": p})
    if end:
        ws.push_json({"type": "end"})
    else:
        ws.hang_up()
    await ctx.connect("voice-read", THREAD, ws)
    return ws


async def test_a_streamed_reply_comes_back_sentence_by_sentence(desk, fake_engines, caplog):
    ctx, engine = desk
    caplog.set_level(logging.DEBUG)
    ws = await read(ctx, fake_engines, "The harbour is quiet to", "night. The boats are ", "all in and the lamps are lit.")
    assert engine.said == ["The harbour is quiet tonight.", "The boats are all in and the lamps are lit."]
    assert [(m["rate"], m["pause_ms"]) for m in ws.json_of("say")] == [(24000, 0), (24000, 0)]
    assert len(ws.json_of("said")) == 2
    assert ws.json_of("done") and ws.closed_with == 1000
    assert not ctx.calls_to("submit_turn") and not voice_ws._SESSIONS
    assert "harbour" not in caplog.text


async def test_code_and_tables_are_a_pause_and_links_their_words(desk, fake_engines):
    ctx, engine = desk
    ws = await read(ctx, fake_engines, "Run this in your shell:\n``", "`sh\nrm -r old\n```\nThen read [the guide](https://example.com/g) once.\n",
                    "\n| a | b |\n|---|---|\n| 1 | 2 |\n\nThat is all there is to it.")
    said = " ".join(engine.said)
    assert "rm" not in said and "example" not in said and "1" not in said
    assert "Then read the guide once." in said and said.endswith("That is all there is to it.")
    assert [m["pause_ms"] for m in ws.json_of("say")] == [0, read_aloud.PAUSE_MS, read_aloud.PAUSE_MS]


async def test_a_page_that_leaves_stops_the_voice(desk, fake_engines):
    ctx, engine = desk
    ws = await read(ctx, fake_engines, "One sentence is here. ", end=False)
    assert not ws.json_of("done") and not voice_ws._SESSIONS


async def test_a_voice_that_fails_says_so(desk, fake_engines, monkeypatch):
    ctx, engine = desk
    def broken(*a, **k):
        raise RuntimeError("made up")
    monkeypatch.setattr(engine, "stream", broken)
    ws = await read(ctx, fake_engines, "One sentence is here.")
    assert ws.closed_with == 1011 and not ws.json_of("done")


async def test_refused_when_voice_is_off(host_env, monkeypatch, fake_engines, no_models):
    monkeypatch.setattr(chatterbox, "available", lambda: False)
    setup(host_env)
    ws = await read(host_env, fake_engines, "x")
    assert ws.closed_with == 1013 and ws.close_reason == routes.OFF_SETTINGS


@pytest.mark.parametrize("size", [1, 2, 5, 1000])
def test_readable_is_the_same_however_the_text_arrives(size):
    text = "Before `code` | here.\n\n```py\nx = 1\n```\nBetween\n~~~\ny\n~~~\n| t |\n| u |\nAfter it. ```one``` line\n```z```\nEnd"
    r = read_aloud.Readable()
    got = [p for i in range(0, len(text), size) for p in r.push(text[i:i + size])] + r.push("", last=True)
    merged = "".join("<>" if p is None else p for p in got)
    assert merged == "Before `code` | here.\n\n<>Between\n<><>After it. ```one``` line\n<>End"
