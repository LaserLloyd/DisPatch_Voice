# Standalone use and voice profiles

Moved from the README. The standalone Voices page, the stock voice, voice profiles and whose voice is whose.

## Standalone use

```sh
git clone https://github.com/LaserLloyd/DisPatch_Voice.git dispatch-voice && cd dispatch-voice
uv sync                                  # core: onnxruntime, no torch
uv sync --extra watermark                # + Perth watermark (CPU torch only, from the pytorch-cpu index)
uv run dispatch-voice fetch-models
uv run dispatch-voice serve --data /tmp/voices-test --port 8769      # the Voices panel: loopback only, no auth, its own folder
uv run dispatch-voice say <profile-id> "Okay, here's the thing [chuckle]." --data /tmp/voices-test -o line.wav
```

As a library, the pieces DisPatch uses are importable on their own:

```python
from dispatch_voice.engine import ChatterboxOnnx
from dispatch_voice.profiles import ProfileStore
from dispatch_voice import speak

store = ProfileStore(DATA_DIR / "voices", ChatterboxOnnx())       # load once (~3 s)
for frame in speak.speak(store, llm_token_stream, profile_id=None, stop=barge_in_event):
    ws.send_bytes(frame)            # 16-bit mono PCM, 24 kHz, 40 ms frames
ack = speak.filler(store)           # a pre-rendered "Mm-hmm." / "Right." in the same voice (standalone use)
```

`dispatch-voice serve` refuses to start without `--data` and refuses DisPatch's own voice store: the page has no login. It answers only a request whose `Host` is its own loopback address (a DNS-rebinding page gets 421).

`router.build_router` refuses to build without an auth dependency (`allow_open=True` only for tests, the standalone page and the DisPatch add-on, whose gate is DisPatch's). Write routes also refuse a browser `Origin` that doesn't match `Host`.

## Stock voice

Chatterbox has no built-in voice, so dispatch-voice ships one: `stock-host`, "Stock voice (synthetic)". It is built from `src/dispatch_voice/stock/synthetic-host.wav`, 12.6 s of fully synthetic speech (Kokoro-82M output, Apache-2.0 weights), so it is not a real person's voice. `fetch-models` builds its tensors once into `<models>/stock/stock-host.npz` (`--no-stock` skips this). `dispatch_voice.stock.ensure_stock(store)` then turns them into an ordinary profile; with `build=True` it builds the tensors itself when the cache is missing. `render_extras` adds the audition line and the fillers. DisPatch uses the stock profile when it has no other voice (inside DisPatch only its audition line is rendered: acknowledgements come from DisPatch's render queue, not the fillers). It never becomes the default on its own.

## Voice profiles

`<data>/voices/<id>/`, directory mode 0700:

| File | What |
|---|---|
| `original.<ext>` | the upload as received (so the profile can be rebuilt with a newer model) |
| `reference.wav` | trimmed, best 20 s window, loudness-normalised to −20 LUFS. This is what was cloned. |
| `voice.npz` | **the generation parameters**: the four speech-encoder tensors (`cond_emb`, `prompt_token`, `speaker_embeddings`, `speaker_features`). Loading takes milliseconds. |
| `profile.json` | name, quality report, match score, consent record, engine, timings |
| `audition.wav` | a fixed test line in the clone, worded unlike the recording script so a clone that parrots its reference is audible |
| `fillers/0-5.wav` | reaction sounds in the clone ("Mm-hmm.", "Right.", "Oh, nice."…), rendered in the background after a build on the standalone page, with fixed seeds (not inside DisPatch, whose voice chat renders its own acknowledgement lines) |

### Whose voice is it (DisPatch 4.0 and later)

Each profile has an `owner`: a profile id (a personal clone) or `household` (no key means household,
which is every voice made before 1.6.0). The add-on enforces this; DisPatch only gates the coarse
permission (`use_voice`, `voice_lab`, `manage_plugins`).

| Action | Who |
|---|---|
| List, pick, hear a sample | household voices and your own clones; never another profile's, not even an Admin |
| Create | a profile with `voice_lab`; the clone is yours. `household=true` only for Admins (422 otherwise) |
| Rename, delete, try a line | the owner; Admins for household voices; anyone else gets a 404 |
| Household <-> personal | Admins only (an Admin's own clone to household, a household one to the Admin's own) |
| Default voice, narrator voice | household voices, set by an Admin |
| Download the recordings (`reference.wav`, `audition.wav`) | the owner; Admins for household voices; nobody else |
| Speak as a bot's voice | household voices for any bot; a personal clone only for a personal bot of the same profile; otherwise the default voice speaks |
| Profile deleted, or User -> Basic | its clones are deleted (folder, the rig's copy, rendered acknowledgement lines); Reset keeps them |

On a DisPatch without these hooks (before 4.0) nothing changes: one tenant, as in 1.5.x.
