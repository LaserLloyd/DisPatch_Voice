# stage: saying, reacting, showing the words

```js
const bot = UIComponents.stage(host, { avatar: UIComponents.stage.rigs.mira, captions: line, watch: true });
bot.speak('Your parcel is here.');        // needs a tap on the page first, like all sound
bot.react('celebrate');
```

| Call or option | |
|---|---|
| `speak(text, { voice, rate, pitch, lang })` | in the voice of the device, the mouth on the words. Where the device has none it is read without sound. `.done` says which: `'end'`, `'stopped'`, or why not; `.stop()` |
| `react('laugh')` | a movement and a mood that goes again by itself: `agree` `disagree` `laugh` `surprise` `celebrate` `wink` `greet` `sympathy` |
| `captions: element` | an element of yours shows the words as they are said, a line at a time. The word of the moment has `data-ui-now` |
| `on('word', fn)` | the same for your own code: `{ text, index, start, end }`. With `say`, `read` and `speak` |
| `watch: true`, `watch(on)` | the eyes follow the pointer while it moves |
| `shape: 'full'` | the whole picture in a frame, instead of a face in a circle |

**Its mouth on a person's voice** (a puppet): `bot.audio(microphoneStream)`. `bot.mic(stream)` is the other thing: it listens to you.

**The voice of the device** is the browser's `speechSynthesis`. It tells no page what it sounds like, only, with most voices, which word it has
reached. So the mouth follows a plan of the words, and each word it reaches sets the plan right. A voice from a service of yours is better:
play it, and give the stage the player (`audio`) and, where you have them, the times of the words (`say`).

**From spelling to mouth shapes** (`say`, `read`, `speak`): pairs of letters that are one sound (th, sh, oo, ea) and a silent e are known, and
vowels last longer. It is made for English; other languages with Latin letters get plausible mouths, other scripts a rhythm.

**A reaction** ends by itself and gives the mood back. When the app sets another mood meanwhile, that one stays. A character that has no such
part leaves it out: a wink needs a picture that is bent, a wave a piece that waves.
