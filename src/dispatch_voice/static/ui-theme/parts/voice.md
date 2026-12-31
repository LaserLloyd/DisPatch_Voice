# voice

A microphone button: speak instead of typing. Files: `ui-voice.js`, `ui-voice.css`. Needs: core, `ui-menus.js`. Try it: `specimen/pieces.html`.

```js
const { voice } = UIComponents;
voice(composer, { transcribe: voice.post('/api/transcribe') });                    // the part composer: the button goes into its place
voice(document.querySelector('#note'), { transcribe: async (file, { signal, language }) => (await mine(file, language, signal)).text });
```

The first argument is a [composer](composer.md), a text field (the button goes into it, the words to the cursor), or any element (button only; take the words in `onText`). A press begins and the next one ends it; held down, it listens until let go, and sliding away cancels. Escape cancels.

**No recogniser comes with it, and nothing is sent anywhere you do not name.**

| `transcribe` | |
|---|---|
| your function `(file, { signal, language, seconds })` | gives the text, or an async iterable of texts: each is all words so far and shows at once |
| `voice.post(address, options)` | posts a form with `file` and `language` ("en") to your server and takes `text` of its JSON, or plain text. Options: `field`, `fields` (more of them), `headers` (also a function), `method`, `credentials`, `read(response)` |
| `voice.browser()` | the browser's own recognition, words while one speaks; `null` where there is none. **Some browsers, Chrome among them, send the sound to their maker for this:** tell your users. `{ local: true }` works on the device only, and is `null` where the browser cannot |
| a function with `live: true` | called when listening begins, `(sound, { signal, language, still })`: `for await (const piece of sound)` gives `Int16Array`s of 16 kHz, 20 ms each, for a socket; yield all words so far. When it returns, listening ends. One that can tell speech from noise may call `still(0)` when somebody speaks and `still(ms)` when it has been quiet for so long: the pause then goes by that, also in a loud room |

```js
const live = Object.assign(async function* (sound, { signal }) { /* send each piece, yield the words */ }, { live: true });
voice(composer, { transcribe: voice.browser() || voice.post('/api/transcribe'), onText: () => composer.send() });       // goes out by itself
```

| Option | Meaning | Default |
|---|---|---|
| `pause` | ms of quiet after a word that end it; `false`: only a press does. Never while the button is held | 2000 |
| `format` | `'wav'`: 16 kHz, mono, 16 bit; `'browser'`: small, WebM or MP4 with Opus or AAC, whatever this browser makes. Your server must take both | `'wav'` |
| `language` | "de-AT", or a function | the page's `lang` |
| `hush` | what is to be quiet meanwhile, and goes on after: a [talk](talk.md), an `<audio>`, anything with `playing`, `pause()` and `play()`; or several | |
| `place` | for a text field in a box of your own: `{ button, above }`, the elements the button and the moving line go into. The field stays where and as it is | round the field |
| `chat` `elsewhere(text, chat)` | for one text field that serves many conversations: a function that says which is open, and what to do with words that were said for one that no longer is. A composer does it by itself | |
| `failed` | your words for a failure, or `(error) => words` | |
| `onText(text, file)` | the words are in the field | |
| `onState(state, why, error)` | `idle` `asking` `listening` `working` `failed` | |

`failed` comes with a reason: `refused` `missing` `insecure` `broken` (the microphone), `failed` (your recogniser: "Try again" uses the same recording), `empty` (no words).

**Returns** `start()`, `stop()` (takes the words), `cancel()`, `retry()`, `state`, `error`, `recording` (the file), `stream` (while it listens, for a character: `bot.mic(voice.stream)`), `microphones()`, `microphone` (an id, kept on the device), `disabled` (lets the microphone go; what was said till then is still written), `button`, `strip`, `destroy()`. `voice.of(composer)` finds one.

**The page** has to be https or localhost. A `Permissions-Policy` header must allow `microphone=(self)`, a frame needs `allow="microphone"`.

**Built in, do not write again:** all sample rates, headsets by radio too; the microphone let go the moment listening ends; the browser's echo and noise filters; words for the conversation that was open when they were said; blanks between words, none in Japanese or Chinese; the choice of a microphone where there are several; how to allow a refused one; one voice at a time; less motion, screen readers, right to left.

**Do not** give the app's key for a speech service to the page: post to your own server and let it ask the service. Not tried yet: Safari, Firefox, real phones.
