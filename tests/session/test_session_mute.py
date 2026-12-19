"""Mute is the microphone only: what the listener said before it is their turn (1.7.1).

A sentence that was still open when Mute was pressed used to be discarded with the turn
detector's state: in a noisy room (other voices keep the sentence open) the listener spoke,
muted, and no answer came. The Mute button's `pause {end_turn: true}` now takes its place in the
uplink audio (`_MuteCut`); when the audio worker reaches it, an open sentence ends there as a
turn. With a reply on its way or playing, open speech is talk over it and is dropped as before;
the reply carries on. A bare `pause` (the page hidden, the Type button, Settings, an older
client) still drops a half-heard sentence.
"""
from __future__ import annotations

import asyncio
import threading

from fakes import FakeSTT, FakeTTS, FakeWS, ScriptedDetector, utterance

from dispatch_voice.host.config import VoiceSettings
from dispatch_voice.host.session import VoiceHost, VoiceSession
from dispatch_voice.host.vad_turn import SpeechStart, TurnEnd
from session.test_session import settle, wait_until
from session.test_session_s3 import QUESTION, FakeStreamingSTT
from session.test_session_s3 import make as make_streaming
from session.test_session_s3 import start as start_streaming

THREAD = "t-1"
MUTE = {"type": "pause", "end_turn": True}      # the Mute button, Space, the tap
JOKE = "Why did the cat sit on the laptop? For the warmth."


class OpenDetector(ScriptedDetector):
    """ScriptedDetector plus the detector's `end_turn`: a sentence is open from a SpeechStart to
    its TurnEnd; `confirmed=False` is a sound that never reached the minimum speech."""

    def __init__(self, script, *, confirmed: bool = True, gated: bool = False):
        super().__init__(script)
        self.open = False
        self.confirmed = confirmed
        #: `gated`: feed() waits here (it runs in a worker thread), so a test decides what the
        #: detector has seen when a control message is handled.
        self.gate = threading.Event()
        if not gated:
            self.gate.set()
        self.feeding = threading.Event()
        self.ended: list[str] = []

    def feed(self, pcm):
        self.feeding.set()
        assert self.gate.wait(10), "the test never opened the gate"
        events = super().feed(pcm)
        for ev in events:
            if isinstance(ev, SpeechStart):
                self.open = True
            elif isinstance(ev, TurnEnd):
                self.open = False
        return events

    def reset(self):
        super().reset()
        self.open = False

    def end_turn(self, reason, prob=None):
        if not self.open or not self.confirmed:
            return None
        self.open = False
        self.ended.append(reason)
        return utterance(reason=reason)


def make(script, **det_kw):
    ws = FakeWS()
    submitted = []

    async def submit(tid, text):
        submitted.append((tid, text))
        return "m-user"

    tts = FakeTTS()
    s = VoiceSession(ws, thread_id=THREAD,
                     settings=VoiceSettings(flag="1", ack_after_s=0.05, merge_window_s=0.15),
                     detector=OpenDetector(script, **det_kw), stt_engine=FakeSTT("what's the weather"),
                     tts_engine=tts, host=VoiceHost(submit=submit))
    return s, ws, tts, submitted


def answer(s, text=JOKE):
    s.on_app_frame({"type": "message", "thread_id": THREAD,
                    "message": {"id": "m-user", "role": "user", "content": "what's the weather"}})
    s.on_app_frame({"type": "thinking", "thread_id": THREAD, "state": "started"})
    s.on_app_frame({"type": "stream_chunk", "thread_id": THREAD, "message_id": "run:1", "text": text})
    s.on_app_frame({"type": "stream_done", "thread_id": THREAD, "provisional_id": "run:1", "message_id": "m-9",
                    "message": {"id": "m-9", "role": "assistant", "content": text}})


def states_after_mute(ws) -> list[str]:
    states = [m["state"] for m in ws.json_of("state")]
    return states[states.index("paused"):]


async def test_mute_mid_sentence_sends_what_was_said_and_the_answer_is_spoken():
    s, ws, tts, submitted = make([[SpeechStart()]])
    task = asyncio.create_task(s.run())
    ws.push_json({"type": "start"}); ws.push_audio(); await settle(5)
    assert s.detector.open and not submitted
    ws.push_json(MUTE)
    assert await wait_until(lambda: submitted), "the open sentence was discarded with the mute"
    assert submitted == [(THREAD, "what's the weather")] and s.detector.ended == ["mute"]
    assert [m["reason"] for m in ws.json_of("eot")] == ["mute"]
    assert ws.json_of("transcript")[0]["text"] == "what's the weather"
    answer(s)
    assert await wait_until(lambda: len(tts.said) >= 2)
    assert tts.said == ["Why did the cat sit on the laptop?", "For the warmth."] and ws.json_of("audio")
    assert s.listening is False and "listening" not in states_after_mute(ws)
    ws.hang_up(); await task


async def test_audio_sent_before_the_mute_is_heard_before_the_cut():
    """The `pause` message overtakes audio still in the queue: the cut waits for it. The words
    here are in audio the detector has not seen when the mute is handled."""
    s, ws, _tts, submitted = make([[], [SpeechStart()]], gated=True)
    task = asyncio.create_task(s.run())
    ws.push_json({"type": "start"}); await settle(5)
    ws.push_audio(); ws.push_audio(); ws.push_json(MUTE)
    assert await wait_until(lambda: {"type": "state", "state": "paused"} in ws.sent)
    assert await wait_until(s.detector.feeding.is_set)
    assert not s.detector.open and not submitted, \
        "the mute answers at once; the cut comes with the audio"
    s.detector.gate.set()
    assert await wait_until(lambda: submitted)
    assert s.detector.ended == ["mute"] and s.listening is False
    ws.hang_up(); await task


async def test_a_turn_that_ended_in_the_audio_before_the_mute_is_not_followed_by_a_second_one():
    """The question ends by itself in audio still queued when Mute is pressed, and more speech
    (the room) follows it before the mute. At the cut the answer to the question is on its way:
    the later speech is talk over it and is dropped, never a second turn that replaces the
    question."""
    s, ws, tts, submitted = make([[SpeechStart(), utterance()], [SpeechStart()]], gated=True)
    task = asyncio.create_task(s.run())
    ws.push_json({"type": "start"}); await settle(5)
    ws.push_audio(); ws.push_audio(); ws.push_json(MUTE)
    assert await wait_until(lambda: {"type": "state", "state": "paused"} in ws.sent)
    assert not submitted                    # judged at the mute: no reply on its way yet
    s.detector.gate.set()
    assert await wait_until(lambda: submitted)
    assert await wait_until(lambda: s._mute_pending == 0 and not s.detector.script)
    await settle()
    assert len(submitted) == 1 and s.detector.ended == [] and s.detector.open is False
    assert len(ws.json_of("eot")) == 1
    answer(s)
    assert await wait_until(lambda: len(tts.said) >= 2)
    ws.hang_up(); await task


async def test_a_bare_pause_still_drops_a_half_heard_sentence():
    """The page going hidden, the Type button, Settings and older clients send `pause` with no
    `end_turn`: nothing is submitted for them (a phone screen switching off mid-sentence must
    not send the fragment)."""
    s, ws, _tts, submitted = make([[SpeechStart()]])
    task = asyncio.create_task(s.run())
    ws.push_json({"type": "start"}); ws.push_audio(); await settle(5)
    assert s.detector.open
    ws.push_json({"type": "pause"}); await settle()
    assert not submitted and not ws.json_of("eot") and s.detector.ended == []
    assert s.detector.open is False and s._mute_pending == 0 and s.listening is False
    ws.hang_up(); await task


async def test_audio_after_the_mute_is_not_heard():
    s, ws, _tts, submitted = make([[SpeechStart()], [SpeechStart(), utterance()]])
    task = asyncio.create_task(s.run())
    ws.push_json({"type": "start"}); ws.push_audio(); await settle(5)
    ws.push_json(MUTE)
    assert await wait_until(lambda: submitted)
    ws.push_audio(); ws.push_audio(); await settle()
    assert len(submitted) == 1 and len(ws.json_of("eot")) == 1
    assert len(s.detector.script) == 1, "audio after the mute reached the detector"
    ws.hang_up(); await task


async def test_mute_with_nothing_said_sends_nothing():
    s, ws, _tts, submitted = make([[]])
    task = asyncio.create_task(s.run())
    ws.push_json({"type": "start"}); ws.push_audio(); await settle(5)
    resets = s.detector.resets
    ws.push_json(MUTE)
    assert await wait_until(lambda: s.listening is False and s._mute_pending == 0)
    await settle()
    assert not submitted and not ws.json_of("eot") and s.detector.resets == resets + 1
    ws.hang_up(); await task


async def test_a_sound_that_never_became_speech_is_not_a_turn():
    s, ws, _tts, submitted = make([[SpeechStart()]], confirmed=False)
    task = asyncio.create_task(s.run())
    ws.push_json({"type": "start"}); ws.push_audio(); await settle(5)
    ws.push_json(MUTE)
    assert await wait_until(lambda: s.listening is False and s._mute_pending == 0)
    await settle()
    assert not submitted and not ws.json_of("eot") and s.detector.ended == []
    assert s.detector.open is False, "the detector was not cleared"
    ws.hang_up(); await task


async def test_speech_over_an_answer_on_its_way_is_dropped_and_the_answer_is_spoken():
    """Open speech while a reply is on its way is talk over it (the listener's or the room's):
    the mute drops it, as before, and the reply carries on."""
    s, ws, tts, submitted = make([[SpeechStart(), utterance()], [SpeechStart()]])
    task = asyncio.create_task(s.run())
    ws.push_json({"type": "start"}); ws.push_audio()
    assert await wait_until(lambda: submitted)
    ws.push_audio(); await settle(5)
    assert s.detector.open
    ws.push_json(MUTE); await settle()
    assert s.detector.open is False and s.detector.ended == [] and len(submitted) == 1
    answer(s)
    assert await wait_until(lambda: len(tts.said) >= 2)
    assert not ws.json_of("barge_in") and len(ws.json_of("eot")) == 1
    ws.hang_up(); await task


async def test_unmute_before_the_cut_is_reached_still_cuts_in_its_place():
    """Mute, then Unmute, while the audio before the mute is still queued: the unmute neither
    cuts early nor clears the detector (the sentence is not in it yet); the cut comes in its
    place and what was said before the mute is sent once."""
    s, ws, _tts, submitted = make([[SpeechStart()]], gated=True)
    task = asyncio.create_task(s.run())
    ws.push_json({"type": "start"}); await settle(5)
    resets = s.detector.resets
    ws.push_audio(); ws.push_json(MUTE); ws.push_json({"type": "start"})
    assert await wait_until(lambda: s.listening and {"type": "state", "state": "paused"} in ws.sent)
    assert s._mute_pending and s.detector.resets == resets and not submitted
    s.detector.gate.set()
    assert await wait_until(lambda: submitted)
    await settle()
    assert len(submitted) == 1 and s.detector.ended == ["mute"]
    assert s.listening is True and s._mute_pending == 0
    ws.hang_up(); await task


async def test_a_second_mute_does_not_send_twice():
    s, ws, _tts, submitted = make([[SpeechStart()]])
    task = asyncio.create_task(s.run())
    ws.push_json({"type": "start"}); ws.push_audio(); await settle(5)
    ws.push_json(MUTE); ws.push_json(MUTE)
    assert await wait_until(lambda: submitted)
    await settle()
    assert len(submitted) == 1 and s.detector.ended == ["mute"]
    ws.hang_up(); await task


async def test_streaming_recogniser_mute_mid_sentence_ends_the_turn():
    """The streaming path (speech-to-text as the listener talks): the same cut, through the
    streaming end of turn."""
    s, ws, _tts, host, det = make_streaming([[SpeechStart()]], sstt=FakeStreamingSTT(final=QUESTION))
    task = await start_streaming(s, ws)
    ws.push_audio(); await settle(5)
    assert det.active
    ws.push_json(MUTE)
    assert await wait_until(lambda: [c for c in host.calls if c[0] == "submit"])
    assert [c[1] for c in host.calls if c[0] == "submit"] == [QUESTION]
    assert det.ended == [("mute", None)] and [m["reason"] for m in ws.json_of("eot")] == ["mute"]
    assert s.listening is False
    ws.hang_up(); await task
