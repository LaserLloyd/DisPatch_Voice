# stage: soft parts of a figure

A soft part of a [character](stage.md) from one picture, moving with weight, from any side, any way up. A slap
or a poke is a dent, a wave that runs out from it, and a rebound. Comes with the part `stage`.

`soft` in the face of a picture ([RIGS.md](../RIGS.md)) lists the parts. In dots of the picture, y down:

```json
"gravity": [0, 1],
"soft": [
  { "kind": "bust", "name": "chest", "at": [512, 700], "size": [190, 130], "fold": [[512, 610], [512, 800]], "material": "tight" },
  { "kind": "buttocks", "at": [500, 900], "size": [210, 150], "turn": 8, "lively": "lively" },
  { "kind": "belly", "mask": "belly-mask", "hold": "left", "floor": [[300, 980], [760, 980]],
    "rides": [{ "outline": [[380, 820], [470, 800], [480, 850], [390, 870]], "hold": [380, 850] }] }
]
```

| Key | What it is |
|---|---|
| `kind` | `bust` `buttocks` `belly` `thigh` `cheek`, or `flesh` for anything else round. The older kinds (`hair`, `chest`, `soft`) are springs, as before |
| `at` `size` `turn` | its middle, half its width and height, its turn in degrees. Lay the oval on the drawn outline: that goes along, and a ring around it lets go; above, where it hangs, it lets go inside |
| `mask` | the name of a picture, white where something may move; beside or instead of `at` and `size`. What it leaves out (an arm) stays |
| `hold` | where it is attached: `"behind"` (as when not said) for a part seen from the front or back; seen from the side, a side of the oval (`"top"` `"bottom"` `"left"` `"right"`, turned with it) or a point |
| `fold` | two points: the line where two halves meet. Each swings by itself and knocks on the other |
| `floor` | two points: the ground it lies on. There it stays, and goes to the sides instead |
| `rides` | up to 6 things that lie on it stiff, a hand, a pendant: `outline` (3 to 40 points) or a `mask`; `hold`: the point it turns about. |
| `material` | what lies over it: `bare` `tight` `loose` `stiff` (armour). It sets how much movement is left and how wide the ring is |
| `lively` | `"subtle"` `"natural"` `"lively"`, or a number: 1 as it comes |
| `weight` `bounce` | heavier is slower, and so is what is big beside the head; bouncier swings longer. 1 as it comes |
| `on` | what carries it: `"head"`, `"body"`, or a name your app carries (`carry`, below) |
| `inputs` | how much of each cause it feels: `turn` `nod` `tilt` `sway` `rise` `breath` `laugh` `push` |
| `name` | what the events call it; else its kind |

Every number of a preset can be set by its name, and counts as it is: `hz` (swings in a second), `damp`, `ripple` (0 a lump,
near 1 waves run across it), `wave` (the ring a blow sends out), `rise` (how much harder it goes up than down), `late` (seconds the far end lags),
`wide` (how much broader it gets as it sinks), `held` (how far down it is held from above), `firm`, `far` (the most it moves) and `thick`, shares of
half its width, `sag` (how far it hangs, a share of `far`), `gain` (how much of its carrier's movement it feels), `depth` (how much light and size
show of a dent), `along` (how wide the ring is).

**Which way weight pulls.** `gravity` in the face is the pull the picture was drawn with, `[0, 1]` when not said, also for a figure drawn
lying down; a picture stored on its side has `[1, 0]`, one from straight above `[0, 0]`. Standing still, a figure is its picture, dot for dot.

## Events

On the character's stand-in, drawn by your own steps:

```js
const she = bot.standIn();
she.draw(g, 512, 1 / 60);                                        // canvas context, side, seconds
she.touch('slap', { at: [420, 880], to: [1, 0], hard: 1 });      // → ['buttocks'], the parts it landed on
const hand = she.press({ at: [512, 700] });  hand.to([20, -8, 0]);  hand.free();
```

| Call | What it does |
|---|---|
| `touch(name, { at, to, hard, size, nudge })` | `slap` `pat` `poke` `squeeze`. `at` is a place of the package, `to` a direction; a squeeze closes along it. `size` in dots. `nudge`: how much the whole figure gives; not said, it stands |
| `hit({ at, to: [x, y, z], hard, size, nudge })` | one blow; z towards us, so `[0, 0, -1]` goes straight in, as when `to` is not said |
| `press({ at, size })` | a pointer or a hand that stays. `to([x, y, z])`: how far it has gone since, in dots; `free()` lets go. `on`: the parts under it |
| `move(name)` | the whole figure: `jump` `hop` `bob` `land` `startle` `step` `sway` `lean` `hit` |
| `gravity([x, y])` | which way weight pulls now |
| `carry([x, y, angle], part)` | your app moves and turns the picture itself (dots, radians about its middle). With `part`, a part that regions name in `on`. Only what hangs on it moves |

A place is seen only once the character has been drawn. The same steps and events give the same pictures. With less motion soft parts stand still.

**Based on.** Linear elasticity on a grid, blows as in Dynamic Kelvinlets (de Goes and James, 2018), semi-implicit Euler. The picture: inverse
warping (Gustafsson, 1993) by fixed-point iteration (Chen and others, 2008), the map read by cubic B-spline (Sigg and Hadwiger, 2005). Own code.
