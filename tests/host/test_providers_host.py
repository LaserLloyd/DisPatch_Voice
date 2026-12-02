"""The provider catalog as the host builds it."""
from __future__ import annotations

import json
import logging

import httpx
import numpy as np
import pytest

from dispatch_voice.host import providers as P


def test_the_builtin_catalog_lists_cpu_rig_and_openai(host_env):
    from dispatch_voice.host.config import load_settings
    cat = P.REGISTRY.catalog(load_settings())
    ids = {(d["kind"], d["id"]) for d in cat}
    assert {("stt", "cpu"), ("stt", "rig"), ("stt", "openai"), ("tts", "cpu"), ("tts", "rig"),
            ("tts", "openai"), ("vad", "cpu")} <= ids
    assert all(d["health"]["state"] in P.STATES and "capabilities" in d for d in cat)
    json.dumps(cat)


def test_the_openai_factories_read_the_servers_allow_list(host_env):
    """`rig_allow` lives on VoiceSettings (not on RigSettings): a public server the administrator
    allow-listed must not be reported `url_not_allowed` by the catalog."""
    from dispatch_voice.host.config import VoiceSettings
    s = VoiceSettings(stt_provider="openai", stt_url="https://stt.example.com/", hq_url="https://tts.example.com/",
                      rig_allow=("stt.example.com", "tts.example.com"))
    assert P.REGISTRY.build("stt", "openai", s).health().state == "ok"
    assert P.REGISTRY.build("tts", "openai", s).health().state == "ok"
    bare = VoiceSettings(stt_provider="openai", stt_url="https://stt.example.com/", hq_url="https://tts.example.com/")
    assert P.REGISTRY.build("stt", "openai", bare).health().code == "url_not_allowed"
    assert P.REGISTRY.build("tts", "openai", bare).health().code == "url_not_allowed"


def test_the_minimax_engine_builds(host_env, monkeypatch):
    """1.6.0 put `import os` inside build_engine's HQ branch, which made `os` a local for the
    whole function: `tts_engine: minimax` raised UnboundLocalError before reaching MiniMax."""
    from dispatch_voice.host import tts
    from dispatch_voice.host.config import VoiceSettings
    monkeypatch.setenv("MINIMAX_API_KEY", "k-not-real")  # scrub-ok: test fixture
    eng = tts.build_engine(VoiceSettings(tts_engine="minimax"))
    assert isinstance(eng, tts.MiniMaxTTS)


def test_the_network_policy_applies_when_a_remote_address_is_used_not_only_on_patch(host_env, monkeypatch, caplog):
    """An address from the environment never went through PATCH: the HQ server is not wrapped in and
    the transcription server counts as missing when the policy refuses the address."""
    import logging

    from dispatch_voice.host import tts
    from dispatch_voice.host.config import VoiceSettings
    monkeypatch.setenv("MINIMAX_API_KEY", "k-not-real")  # scrub-ok: test fixture
    caplog.set_level(logging.WARNING, logger="dispatch.voice")
    blocked = VoiceSettings(tts_engine="minimax", hq_url="http://169.254.169.254/")
    assert isinstance(tts.build_engine(blocked), tts.MiniMaxTTS)                # no FallbackTTS(HQTTS) in front
    assert "url_blocked_metadata" in caplog.text
    fine = VoiceSettings(tts_engine="minimax", hq_url="http://127.0.0.1:8000/")
    assert isinstance(tts.build_engine(fine), tts.FallbackTTS)
    stt = VoiceSettings(stt_provider="openai", stt_url="http://2852039166/")       # 169.254.169.254 in decimal
    assert any("network policy" in m and "url_blocked_metadata" in m for m in stt.missing())
    assert not any("network policy" in m for m in VoiceSettings(stt_provider="openai", stt_url="http://10.0.0.5/").missing())  # scrub-ok: address-range fixture


def test_a_chosen_provider_the_session_does_not_build_is_reported(host_env):
    """The PATCH accepts any registered provider id, but the voice session builds only cpu/openai
    (stt.shared_engine, tts.build_engine): the health list must say a plugin's provider (or
    stt_provider 'rig') is not what speaks, instead of reporting nothing."""
    from dispatch_voice.host import health
    from dispatch_voice.host.config import VoiceSettings
    P.REGISTRY.register("stt", "fancy", "Fancy STT", lambda s: None, origin="plugin")
    P.REGISTRY.register("tts", "fancy", "Fancy TTS", lambda s: None, origin="plugin")
    try:
        by_id = {e["id"]: e for e in health.report(VoiceSettings(stt_provider="fancy", tts_provider="fancy"))}
        assert by_id["stt_provider"]["code"] == by_id["tts_provider"]["code"] == "provider_not_used"
        assert by_id["stt_provider"]["state"] == "degraded"
        assert health.report(VoiceSettings(stt_provider="rig"))[-1]["code"] == "provider_rig_via_switch"
        assert health.report(VoiceSettings(stt_provider="gone"))[-1]["code"] == "provider_missing"
        ids = {e["id"] for e in health.report(VoiceSettings(stt_provider="openai", tts_provider="auto"))}
        assert "stt_provider" not in ids and "tts_provider" not in ids
    finally:
        P.REGISTRY.drop_plugins()


def test_removing_the_speech_server_from_the_allow_list_stops_the_cached_engine_using_it(host_env):
    """build_engine checks hq_url against the policy once per build and shared_engine caches the
    result: without the verdict in the cache key a server dropped from rig.allow kept receiving
    the reply text until DisPatch restarted."""
    from dispatch_voice.host import registry, tts
    from dispatch_voice.host.config import VoiceSettings

    class Local:
        sample_rate = 24000
        streaming = False

        def stream(self, text, profile_id=None, stop=None):
            yield b""

    registry.register_engine("local", lambda s: Local())
    url = "http://192.0.2.5:9/"                                     # public (TEST-NET): needs the allow-list
    allowed = VoiceSettings(tts_engine="local", hq_url=url, rig_allow=("192.0.2.0/24",))
    assert isinstance(tts.shared_engine(allowed), tts.FallbackTTS)
    dropped = VoiceSettings(tts_engine="local", hq_url=url, rig_allow=())
    assert not isinstance(tts.shared_engine(dropped), tts.FallbackTTS)


# --------------------------------------------------------------------------- #
# the speech-server keys reach the live engines (providers.speech_key: environment, then saved)
# --------------------------------------------------------------------------- #

SAVED = "sk-saved-7f3e9a1c-not-a-real-key"     # scrub-ok: test fixture
ENVKEY = "sk-env-5d2b8c4e-not-a-real-key"      # scrub-ok: test fixture
SERVER = "192.0.2.5"                            # TEST-NET: never routed, the transport is mocked
OTHER = "192.0.2.6"                             # another server on the allow-list


@pytest.fixture
def saved_keys(host_env, monkeypatch, tmp_path):
    from dispatch_voice.host import rig
    monkeypatch.setattr(P, "speech_keys_path", lambda: tmp_path / "state" / "speech-keys.json")
    monkeypatch.setattr(rig, "_secret_store", lambda: None)

    def save(kind, value, host=SERVER):
        assert P.write_speech_key(kind, value, f"http://{host}:9/") == "file"
    return save


class _Recorder:
    def __init__(self, status=200, content=b""):
        self.requests, self.status, self.content = [], status, content

    def __call__(self, request):
        self.requests.append(request)
        return httpx.Response(self.status, content=self.content, headers={"content-type": "application/json"})

    def transport(self):
        return httpx.MockTransport(self)


def _settings(**kw):
    from dispatch_voice.host.config import VoiceSettings
    return VoiceSettings(rig_allow=(f"{SERVER}/32", f"{OTHER}/32"), **kw)


def _stt_call(rec, host=SERVER):
    from dispatch_voice.host import stt
    eng = stt.remote_engine(_settings(stt_provider="openai", stt_url=f"http://{host}:9/"))
    eng.provider.transport = rec.transport()
    return eng.transcribe(np.zeros(16000, np.float32))


def _tts_engine(host=SERVER):
    from dispatch_voice.host import registry, tts

    class Local:
        sample_rate = 24000
        streaming = False

        def stream(self, text, profile_id=None, stop=None):
            yield b""

    registry.register_engine("local", lambda s: Local())
    eng = tts.build_engine(_settings(tts_engine="local", hq_url=f"http://{host}:9/"))
    assert isinstance(eng, tts.FallbackTTS) and isinstance(eng.primary, tts.HQTTS)
    return eng.primary


def _tts_call(hq, rec):
    hq.transport = rec.transport()
    return hq.synth("A short test sentence.")


def _auth(rec, host=SERVER):
    assert rec.requests and {r.url.host for r in rec.requests} == {host}, "only the configured server"
    return [r.headers.get("authorization") for r in rec.requests]


def test_a_saved_transcription_key_is_the_bearer_of_the_live_request(saved_keys):
    saved_keys("stt", SAVED)
    rec = _Recorder(content=b'{"text": "hello"}')
    assert _stt_call(rec) == "hello"
    assert _auth(rec) == [f"Bearer {SAVED}"]


def test_a_saved_speech_key_is_the_bearer_and_a_change_applies_without_a_rebuild(saved_keys):
    hq = _tts_engine()
    rec = _Recorder(content=b"\x00\x00" * 10)
    saved_keys("tts", SAVED)
    _tts_call(hq, rec)
    assert _auth(rec) == [f"Bearer {SAVED}"]
    P.clear_speech_key("tts")                         # same cached engine, key removed on the page
    _tts_call(hq, rec)
    assert _auth(rec)[-1] is None


@pytest.mark.parametrize("kind", ["stt", "tts"])
def test_the_environment_key_wins_over_the_saved_one(saved_keys, monkeypatch, kind):
    saved_keys(kind, SAVED)
    monkeypatch.setenv(P.SPEECH_KEYS[kind][1], ENVKEY)
    rec = _Recorder(content=b'{"text": "x"}' if kind == "stt" else b"\x00\x00")
    _stt_call(rec) if kind == "stt" else _tts_call(_tts_engine(), rec)
    assert _auth(rec) == [f"Bearer {ENVKEY}"]


@pytest.mark.parametrize("kind", ["stt", "tts"])
def test_with_no_key_the_request_has_no_authorization_header(saved_keys, kind):
    rec = _Recorder(content=b'{"text": "x"}' if kind == "stt" else b"\x00\x00")
    _stt_call(rec) if kind == "stt" else _tts_call(_tts_engine(), rec)
    assert _auth(rec) == [None]


@pytest.mark.parametrize("kind", ["stt", "tts"])
def test_a_refused_key_never_shows_in_the_error_the_log_or_the_health(saved_keys, caplog, kind):
    caplog.set_level(logging.DEBUG)
    saved_keys(kind, SAVED)
    rec = _Recorder(status=401, content=b'{"error": "bad key"}')
    with pytest.raises(Exception) as exc:
        if kind == "stt":
            from dispatch_voice.host import stt
            eng = stt.remote_engine(_settings(stt_provider="openai", stt_url=f"http://{SERVER}:9/"))
            eng.provider.transport = rec.transport()
            try:
                eng.transcribe(np.zeros(16000, np.float32))
            finally:
                health = eng.provider.health()
                assert SAVED not in repr(health)
        else:
            _tts_call(_tts_engine(), rec)
    assert _auth(rec) == [f"Bearer {SAVED}"]
    text = "".join([str(exc.value), repr(exc.value), "".join(map(str, exc.value.args)), caplog.text])
    assert SAVED not in text
    assert SAVED not in json.dumps(P.speech_key_status())


@pytest.mark.parametrize("kind", ["stt", "tts"])
def test_a_key_saved_for_one_server_is_never_sent_to_another(saved_keys, kind):
    """Review M1: the address moved from SERVER to OTHER after the key was saved."""
    saved_keys(kind, SAVED, SERVER)
    body = b'{"text": "x"}' if kind == "stt" else b"\x00\x00"
    rec = _Recorder(content=body)
    _stt_call(rec, OTHER) if kind == "stt" else _tts_call(_tts_engine(OTHER), rec)
    assert _auth(rec, OTHER) == [None]
    assert P.speech_key_status({kind: f"http://{OTHER}:9/"})[kind]["other_server"] is True
    saved_keys(kind, SAVED, OTHER)                  # saved again for the server in use
    rec = _Recorder(content=body)
    _stt_call(rec, OTHER) if kind == "stt" else _tts_call(_tts_engine(OTHER), rec)
    assert _auth(rec, OTHER) == [f"Bearer {SAVED}"]
    rec = _Recorder(content=body)
    _stt_call(rec, SERVER) if kind == "stt" else _tts_call(_tts_engine(SERVER), rec)
    assert _auth(rec, SERVER) == [None], "and no longer to the first one"


@pytest.mark.parametrize("kind", ["stt", "tts"])
def test_a_redirect_to_another_host_is_not_followed(saved_keys, kind):
    saved_keys(kind, SAVED)

    sent = []

    def handler(request):
        sent.append(request)
        return httpx.Response(307, headers={"location": f"http://{OTHER}:9/elsewhere"})
    transport = httpx.MockTransport(handler)
    with pytest.raises(Exception):
        if kind == "stt":
            from dispatch_voice.host import stt
            eng = stt.remote_engine(_settings(stt_provider="openai", stt_url=f"http://{SERVER}:9/"))
            eng.provider.transport = transport
            eng.transcribe(np.zeros(16000, np.float32))
        else:
            hq = _tts_engine()
            hq.transport = transport
            hq.synth("A short test sentence.")
    assert [r.url.host for r in sent] == [SERVER], "the key went to the configured host only"


def test_the_speech_server_request_ignores_proxy_settings(saved_keys, monkeypatch):
    """Review m3: like speech to text, text to speech never hands the bearer to an HTTP(S)_PROXY."""
    monkeypatch.setenv("HTTPS_PROXY", "http://198.51.100.9:3128")
    monkeypatch.setenv("HTTP_PROXY", "http://198.51.100.9:3128")
    saved_keys("tts", SAVED)
    seen = {}

    def fake_post(url, **kw):
        seen.update(kw, url=url)
        return httpx.Response(200, content=b"\x00\x00", request=httpx.Request("POST", url))
    monkeypatch.setattr(httpx, "post", fake_post)
    hq = _tts_engine()
    hq.synth("A short test sentence.")              # the production branch (no test transport)
    assert seen["trust_env"] is False and seen.get("follow_redirects") is False
    assert seen["headers"] == {"Authorization": f"Bearer {SAVED}"}


def test_the_transcription_request_ignores_proxy_settings(saved_keys, monkeypatch):
    monkeypatch.setenv("HTTP_PROXY", "http://198.51.100.9:3128")
    saved_keys("stt", SAVED)
    made = []
    real = httpx.Client

    def client(**kw):
        made.append(kw)
        kw["transport"] = _Recorder(content=b'{"text": "x"}').transport()
        return real(**kw)
    monkeypatch.setattr(httpx, "Client", client)
    from dispatch_voice.host import stt
    stt.remote_engine(_settings(stt_provider="openai", stt_url=f"http://{SERVER}:9/")).transcribe(
        np.zeros(16000, np.float32))
    assert made and made[0]["trust_env"] is False
