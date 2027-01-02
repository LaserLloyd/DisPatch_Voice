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
- Speak into the message box instead of typing: the words appear while you talk, and you send them yourself ([details](docs/voice-chat/client.md#speaking-into-the-message-box))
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

As of December 2026, from each product's own documentation.

DisPatch Voice is an add-on, so each alternative here is the voice mode of another chat app.

| | DisPatch Voice | [Open WebUI voice mode](https://docs.openwebui.com/features/chat-conversations/chat-features/voice-mode/) | [LibreChat speech](https://www.librechat.ai/docs/configuration/stt_tts) | [ChatGPT Voice](https://help.openai.com/en/articles/8400625-voice-mode-faq) |
| --- | --- | --- | --- | --- |
| The chat app it belongs to | DisPatch Chat | Open WebUI | LibreChat | ChatGPT, on the web and in its phone and desktop apps |
| Hands-free conversation | Yes: it detects the end of your turn and speaks the reply | Yes: it sends what you said after about two seconds of silence | Yes: a conversation mode chains transcription and playback | Yes |
| Talk over the bot to interrupt it | Yes | Yes, with a setting that is off by default | Not found in the page we read | Yes, in its Live voice |
| Speech engines | The DisPatch machine's CPU, your own GPU speech server, or an OpenAI-compatible server | Chosen by an administrator, local or hosted | Browser, OpenAI, Azure OpenAI, ElevenLabs and LocalAI among them | OpenAI's own |
| A voice cloned from a recording | Yes, with consent recorded for each voice | Not found in the pages we read | Not found in the page we read | Not found in its FAQ, which lists preset voices |

When something else fits better: the voice mode of the chat app you already use is the better pick, because it comes with that app and needs no add-on. Your phone's own dictation is enough when you only want to speak your messages and read the replies; it does not speak the bot's answers back to you. Choose DisPatch Voice when you use DisPatch Chat and want a full spoken conversation with its bots, in a voice of your own if you like.

<!-- themeforge:start -->
## Interface

The look, the controls and some of the scripts come from [CoreForge](https://github.com/LaserLloyd/CoreForge) and are committed here, so nothing has to be downloaded. How the interface works and how to change it: [docs/UI.md](docs/UI.md).
<!-- themeforge:end -->

## License and contact

MIT No Attribution ([MIT-0](LICENSE)). Releases up to 1.6.0 were MIT. The speech models and libraries it downloads keep their own licences: see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Changes: [CHANGELOG.md](CHANGELOG.md). Questions and bugs: open an issue on this repository.

## Recent updates

- **2027-01-03:** Replies read aloud one after another: a third one waiting no longer silences them all.
- **2027-01-01:** A voice chat shows a character in the frame that was set by hand for it in DisPatch's character maker.
- **2027-01-01:** The interface kit is refreshed, the same as DisPatch Chat.
- **2027-01-01:** The interface kit is refreshed, the same as DisPatch Chat: the halves of a chest lie on layers of their own.
- **2027-01-01:** The interface kit is refreshed, the same as DisPatch Chat: a chest moves when the character talks, breathes and turns. A tap on the picture in a voice chat mutes, as always.
- **2027-01-01:** In a voice chat the picture or the talking character is round and fills the ring, however much of it shows.
- **2027-01-01:** The interface kit is refreshed, the same as DisPatch Chat: a chest moves with the cloth over it, and the voice chat shows as much of a character as was chosen for it.
- **2027-01-01:** The preview of a talking character in DisPatch speaks in the bot's own voice. A character shown as a whole picture is whole in the voice chat too.
- **2027-01-01:** The interface kit is refreshed, the same as DisPatch Chat: soft parts of a talking character go on moving while it turns its head.
- **2027-01-01:** The interface kit is refreshed, the same as DisPatch Chat: a talking character's first turn of the head is smooth.
- **2027-01-01:** The interface kit is CoreForge 3.0.0 (a development build until its release), the new name of ThemeForge, the same as DisPatch Chat. The speaker button for reading replies aloud stands beside the talking character.
- **2027-01-01:** Muting the microphone or the speaker in a voice chat turns the ring grey and nothing else: the character stays alive.
- **2026-12-31:** Hear what a bot writes: a speaker button in the chat reads the replies aloud in the bot's voice while they arrive, and its talking character says them. It needs an up-to-date DisPatch Chat.
- **2026-12-31:** In a voice chat the character's mouth follows the words themselves, not only how loud they are, on desk and phone. New characters turn their head and their hair swings. It needs an up-to-date DisPatch Chat.
- **2026-12-31:** The interface kit is on its release 2.6.2, the same as DisPatch Chat.
- **2026-12-31:** Dictated words no longer replace a word that is still being written with a Japanese or Chinese input method: they come after it.
- **2026-12-31:** Speak instead of typing: a microphone in the message box of every chat. The words appear while you talk and go in at the cursor; nothing is sent until you send it. It needs an up-to-date DisPatch Chat.
- **2026-12-27:** The voice chat shows a bot's own talking character, the same one as in the rest of DisPatch, on a DisPatch Chat that keeps one.
- **2026-12-26:** The voice chat has a face that talks. The bot's picture shows listening, thinking and speaking inside the ring, and a bot with one of the Animal Friends pictures becomes a drawn character whose mouth follows the reply. It needs an up-to-date DisPatch Chat; with an older one the picture and the ring stay as they were.

Older changes are in the [changelog](CHANGELOG.md).
