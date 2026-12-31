# hearing

Mouth shapes heard in a voice by a small network, for speech that comes without times. The [stage](stage.md) moves a mouth with loudness by itself; this
hears which sound it is. 10 KB of script and a file of 1 MB, loaded at the first use. It has no stylesheet.

```js
const ears = UIComponents.hearing({ from: '/static/viseme-model/' });
const clip = await (await fetch('/speech.mp3')).arrayBuffer();
bot.say({ visemes: await ears.hear(clip) }, () => player.currentTime * 1000);      // then play it
```

**Copy the model once.** It is part of [talking-avatar](https://github.com/interviewflowai/talking-avatar) by InterviewFlowAI (its license is MIT; trained on
LibriTTS-R, CC BY 4.0). Copy the folder `vendor/viseme-model/` of the ThemeForge repository into your static files, whole, with its `LICENSE`, and name its
address as `from`. Nothing is loaded from another site, and no sound leaves the browser.

| Use | For |
|---|---|
| `await ears.hear(clip)` | **best:** a finished clip (`AudioBuffer`, bytes of a file or `Blob`), heard through before it plays. Gives `[[ms, number]]` for `say`; give `say` the `words` too when you have them |
| `bot.lips(ears)`, or the option `lips` | a voice as it comes. The stage needs its sound: a Web Audio node, a stream or an element |
| `ears.on`, `ears.why`, `ears.ready` | whether it listens now, what stopped it, a promise for the start |
| `ears.destroy()` | ends the worker |
| options | `late`: seconds your speakers are behind the voice (below); `script`: the address of `ui-hearing.js`, when a bundler hides it (it starts itself again as a worker) |

**A live voice needs a little delay on the speakers**, because the network knows a sound only 20 ms after it, and a mouth has to be there before it:

```js
voice.connect(new DelayNode(ctx, { delayTime: .06 })).connect(ctx.destination);
const bot = UIComponents.stage(host, { avatar, audio: voice, lips: UIComponents.hearing({ from, late: .06 }) });
```

**How good.** Measured with two synthetic English voices, through the stage's own mouth, before it had strips (four groups of mouths; right times would give 86%):

| | Right | Lips shut on p, b, m |
|---|---|---|
| loudness | 47% | 81%, because it shuts all the time |
| [lips](lips.md) | 46% | 51% |
| this, live, no delay | 54% | 77% |
| this, live, speakers 0.06 s late | 71% | 86% |
| this, a finished clip | 71% | 69% |

Noise and music take much of that away; Japanese was 63% with the delay. Times from your voice service are better than any of this: then use `say` alone.

**When it does not work** (no https, no worklets, the file is missing) `hear` fails with the reason, and a live mouth follows loudness as before.
