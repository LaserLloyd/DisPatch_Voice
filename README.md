# DisPatch Voice

Talk to your [DisPatch Chat](https://github.com/LaserLloyd/DisPatch_Chat) bots out loud: you speak, the bot answers in its own voice, and you can interrupt it.

![License MIT-0](https://img.shields.io/badge/license-MIT--0-blue)

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/settings-voice.png" alt="DisPatch Settings, Voice tab: the status band saying voice chat is ready, and the Voice chat card with the switch, input mode, default voice, speaking speed, microphone, speaker and microphone test"><br><sub><b>Settings &rarr; Voice.</b> One line says whether voice chat is ready. The everyday settings sit in one card.</sub></td>
    <td width="50%"><img src="docs/screenshots/settings-voice-providers.png" alt="DisPatch Settings, Voice tab: the Speech to text drop-down with an OpenAI-compatible server chosen, the server form with a loopback address, the whisper-1 model and a saved API key, and the GPU rig rows greyed until the rig is chosen"><br><sub><b>Providers.</b> Choose where speech is recognised and where replies are spoken.</sub></td>
  </tr>
</table>

<sub>Captured in DisPatch Chat 4.4 with this add-on (1.7.0); the voice status and the server address are sample data.</sub>

## Why DisPatch Voice

- Talk to a bot while your hands are busy, instead of typing every turn.
- Speech is recognised and spoken on the machine DisPatch runs on. By default nothing leaves it.
- You choose where speech work happens: this computer, a GPU speech server of your own, or any OpenAI-compatible speech server.
- DisPatch works the same without it. Install it only if you want a microphone button in your chats.

## Features

**Hands-free voice chat.** Press the microphone button in a chat and talk. The add-on detects when you have finished your turn, sends it to the bot and speaks the reply. Talk over the bot to interrupt it, mute yourself, or switch to typing while replies are still spoken.

**Your own speech server.** Recognition and replies run on the CPU of the DisPatch machine out of the box. You can send them instead to a GPU speech server (SpeechForge) for faster replies, or to any server that offers the OpenAI speech endpoints. If a server is slow or away, this computer takes over. Each outside address is checked against a network policy.

**Voices that are yours.** Reply in a stock voice, or in a voice cloned from a short recording of yourself or of someone who agreed to it. Consent is recorded for each voice profile, and profiles stay on your machine.

**Additionally:**
- Acknowledgement lines such as "Mm-hmm" cover the pause before a reply starts ([details](docs/voice-chat/persona-acks-rp.md))
- Works on slow links with Opus audio and replay after a dropped connection ([details](docs/voice-chat/low-bandwidth.md))
- Per-character voices, and role-play speech text ([details](docs/voice-chat/persona-acks-rp.md))
- One Settings page with a status line and a microphone test ([details](docs/voice-chat/client.md))
- A standalone Voices page to try voice cloning without DisPatch ([details](docs/voice-chat/standalone-and-voices.md))
- Optional built-in voices through a plugin, and an optional MiniMax voice ([settings](docs/voice-chat/settings.md))
- The speech engines are a separate package, `forge-voice-core`, that other apps can embed ([install notes](docs/voice-chat/install.md))

## Quick start

On a Linux machine with Docker and Git, to run DisPatch with voice:

```bash
git clone https://github.com/LaserLloyd/DisPatch_Chat.git
cd DisPatch_Chat
echo "VOICE=1" >> .env
sudo docker compose up -d --build
sudo docker compose logs app | grep "SETUP TOKEN"
```

Open <http://localhost:8765>, create the first account with that token, then go to **Settings, Voice**, switch it on and press **Download** for the speech models (about 1.4 GB). A microphone button now appears in each chat.

Other ways in (native DisPatch with uv, Windows, macOS, a release checkout): [docs/voice-chat/install.md](docs/voice-chat/install.md).

## Requirements

- DisPatch Chat 2.2.0 or later (3.0 or later recommended).
- `ffmpeg` to clone a voice, and `libopus` (optional). The DisPatch container image includes both.
- Python 3.12 or later when you install it by hand. English speech only for the built-in voice.

## Documentation

| Topic | Document |
|---|---|
| Install, upgrade, remove | [install.md](docs/voice-chat/install.md) |
| Settings and environment variables | [settings.md](docs/voice-chat/settings.md) |
| The voice chat screen | [client.md](docs/voice-chat/client.md) |
| Speech engine and GPU rig | [engine-and-rig.md](docs/voice-chat/engine-and-rig.md), [rig.md](docs/voice-chat/rig.md) |
| Standalone use, voice profiles | [standalone-and-voices.md](docs/voice-chat/standalone-and-voices.md) |
| How it plugs into DisPatch | [host.md](docs/voice-chat/host.md) |
| Turn taking, protocol, low bandwidth | [turn-taking.md](docs/voice-chat/turn-taking.md), [protocol.md](docs/voice-chat/protocol.md), [low-bandwidth.md](docs/voice-chat/low-bandwidth.md) |
| Practices, tests, limits | [development.md](docs/voice-chat/development.md) |
| All pages | [docs/voice-chat/index.md](docs/voice-chat/index.md) |
| Changelog (current version 1.7.0) | [CHANGELOG.md](CHANGELOG.md) |

## How it compares

As of December 2026.

DisPatch Voice is an add-on, so it has few direct rivals. Open WebUI has a built-in voice call mode in which an administrator picks the speech-to-text and text-to-speech engines, local or hosted ([its documentation](https://docs.openwebui.com/features/chat-conversations/chat-features/voice-mode/)). DisPatch Voice does the same job for DisPatch Chat, with the speech engines either on your own machine, on your own GPU speech server, or on an OpenAI-compatible server. LibreChat has speech-to-text and text-to-speech settings, with browser, OpenAI, Azure OpenAI, ElevenLabs and LocalAI among its engines, and a conversation mode that chains transcription and playback for hands-free back-and-forth ([its documentation](https://www.librechat.ai/docs/configuration/stt_tts)).

ChatGPT Voice lets you speak with ChatGPT and hear a spoken response on the web and in its phone and desktop apps ([its FAQ](https://help.openai.com/en/articles/8400625-voice-mode-faq)). It is the better pick when ChatGPT is the chat app you use.

When something else fits better: Open WebUI's voice call is the better pick if you already use Open WebUI as your chat app: it comes with it, and it needs no add-on. The same goes for LibreChat's conversation mode if LibreChat is your chat app. Your phone's own dictation is enough when you only want to speak your messages and read the replies; it does not speak the bot's answers back to you. Choose DisPatch Voice when you use DisPatch Chat and want a full spoken conversation with its bots.

## License and contact

MIT No Attribution ([MIT-0](LICENSE)). Releases up to 1.6.0 were MIT. The speech models and libraries it downloads keep their own licences: see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Changes: [CHANGELOG.md](CHANGELOG.md). Questions and bugs: open an issue on this repository.
