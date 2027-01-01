# stage: saying, reacting, showing the words

```js
const bot = UIComponents.stage(host, { avatar: UIComponents.stage.rigs.mira, captions: line, watch: true });
bot.speak('Your parcel is here.');        // needs a tap on the page first, like all sound
bot.react('celebrate');
```

| Call or option | |
|---|---|
| `speak(text, { voice, rate, pitch, lang })` | in the voice of the device, the mouth on the words. Where the device has none, or it has not begun after two seconds, it is read without sound. `.done` says which: `'end'`, `'stopped'`, or why not; `.stop()` |
| `react('laugh')` | a movement and a mood that goes again by itself: `agree` `disagree` `laugh` `surprise` `celebrate` `wink` `greet` `sympathy` |
| `captions: element` | an element of yours shows the words as they are said, a line at a time. The word of the moment has `data-ui-now` |
| `on('word', fn)` | the same for your own code: `{ text, index, start, end }`. With `say`, `read` and `speak` |
| `watch: true`, `watch(on)` | the eyes follow the pointer while it moves |
| `shape` | `'full'`: the whole picture in a frame; `'circle'`: a face in a circle. Without it, as the character's file says |

**Its mouth on a person's voice** (a puppet): `bot.audio(microphoneStream)`. `bot.mic(stream)` is the other thing: it listens to you.

**The voice of the device** is the browser's `speechSynthesis`. It tells no page what it sounds like, only, with most voices, which word it has
reached. So the mouth follows a plan of the words, and each word it reaches sets the plan right. A voice from a service of yours is better:
play it, and give the stage the player (`audio`) and, where you have them, the times of the words (`say`).

**How much is seen:** `view: 'shoulders'`, or `bot.view('waist')` at any time: `face`, `shoulders`, `waist`, `whole`, or `{ x, y, w, shape }` in the picture's units. `bot.views` and `UIComponents.stage.views(rig)`
list the ones this character has; of one it does not have, the widest before it is taken. `view('')` is what the file says (`focus`, and `shape: 'full'`). The file does not change: your app keeps the name. It comes before `shape`. A view somebody set by hand in the maker is in the file (`views`), so the name
shows that one everywhere; `whole` is then a square, as is a frame of your own with `shape: 'full'`.

**From spelling to mouth shapes** (`say`, `read`, `speak`): pairs of letters that are one sound (th, sh, oo, ea) and a silent e are known, and
vowels last longer. It is made for English; other languages with Latin letters get plausible mouths, other scripts a rhythm.

**A reaction** ends by itself and gives the mood back. When the app sets another mood meanwhile, that one stays. A character that has no such
part leaves it out: a wink needs a picture that is bent, a wave a piece that waves.

**A picture that is bent** speaks as a person does, with few movements: of a sentence only the vowels that count and some consonants get a shape of
their own, six a second at most, larger where the word is stressed. The mouth starts 0.12 s before the sound, light lips go before a heavy jaw, and
the lips really shut for p, b and m. Head and brows underline a stressed word, the eyes go before the head, a phrase often ends with a blink. Give
`say` the words beside the sounds: from them it knows the stress. All the numbers are in `UIComponents.stage.pace` (`src/parts/stage/timing.js`).
Further pictures of the head make it better: [takes](../RIGS.md#takes-other-pictures-of-the-same-head).
