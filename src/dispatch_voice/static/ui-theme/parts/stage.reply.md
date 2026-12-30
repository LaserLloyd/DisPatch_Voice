# stage: a face for a model's reply

It thinks while the model thinks, works while a tool runs, talks with the answer, and reacts to what it says. Comes with the part `stage`.

```js
const text = UIComponents.markdown(element, options), face = bot.reply();      // the same verbs, so one loop feeds both
for await (const piece of answer(question)) [text, face].forEach((x) => x.push(piece));
[text, face].forEach((x) => x.done());
```

| Verb | |
|---|---|
| `push(piece)` | the reply as it comes, cut anywhere, marks of reasoning and all: with the part [thinking](thinking.md) loaded, `<think>` and its many cousins are understood. Markdown, code and addresses are not said |
| `think()` | reasoning that your server sends separately |
| `tool({ state })` | `running`: it works. `done`, `failed`, `denied`: it thinks again |
| `done()` `stop()` `fail()` | it says the rest; it is cut off; it shows the error for a moment |

`reply({ pace, behind, sense })`: the pace is that of [`read`](stage.chat.md).

**What it reacts to** is a small table: `UIComponents.stage.senses`, `[[pattern, reaction], …]`, first match wins. It looks at each finished
sentence: signs (`!?`), emoji, and plain English words such as "unfortunately", "congratulations", "just kidding", `*laughs*`. There is no model in it, and nothing
leaves the page. The reaction comes when the mouth reaches that sentence, and not more often than every 3.5 seconds (`stage.feel.between`).

```js
UIComponents.stage.senses.unshift([/\bleider\b/i, 'sympathy']);               // more words, another language
bot.reply({ sense: (sentence) => myOwn(sentence) || '' });                      // or a function of yours: a reaction, or '' for none
```

`UIComponents.stage.sense('Wow!')` asks the table. The reactions are those of [`react`](stage.speak.md).
