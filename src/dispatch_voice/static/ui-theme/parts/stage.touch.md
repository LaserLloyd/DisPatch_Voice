# stage: poke it

For the soft parts of a character on the page ([stage.soft.md](stage.soft.md)). Nothing to call: a mouse or a finger on the character moves the part under it while it
talks on. Pressed, a part gives way from where the finger is and keeps its dent; dragged, it goes along; let go, it swings out in under a second. What is worn
goes with it, and the other half stirs a little (not where one lies in front). `touch: false` in the options turns it off; the calls below still work.

It takes nothing from the page: a tap still gives `tap`, a button around the stage still works, and when the app drags the whole figure along, the part is not
pulled. Only a finger that starts on a soft part does not scroll the page until it is lifted. An element that lies over the stage gets the pointer instead: pass the place on.

```js
bot.on('touch', ({ on, phase }) => { });                        // on: ['chest'], phase: 'press', later 'release'
const at = bot.place(event.clientX, event.clientY);              // a place of the character; null when there is none
bot.touch('poke', { at });                                       // → ['chest'], the parts it landed on; [] when none
const hand = bot.press({ at }); hand.to([20, -8, -10]); hand.free();
```

| Call | What it does |
|---|---|
| `place(x, y)` | from a point of the window to the units of the package, wherever the figure is then |
| `touch(name, { at, to, hard, size })` | `poke` `pat` `slap` `squeeze`, at a place, in a direction |
| `hit({ at, to: [x, y, z], hard, size })` | one blow; z goes in when it is below 0. Gives the parts it landed on |
| `press({ at, size })` | a hand that stays. `to([x, y, z])`: how far it has gone since, in units of the package; `free()` lets go; `on`: the parts under it |

**How far it is now:** `bot.swings` gives `[{ on, name, x, y }]`, one for each soft part, each half of a pair by itself: how far it is
from how it was drawn, where it has gone furthest, in pixels of the screen. For a graph or a test.

`on` has the `name` of a part, else its `group`, else its `kind`. A hand that is held stays through another `view` and another character. With less motion nothing is touched. On a character an app draws by itself the
same calls are on `bot.standIn()`. The numbers of a finger, by eye: `src/parts/stage/hand.js`.
