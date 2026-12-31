# stage: soft parts of a figure

A soft part of a [character](stage.md) from one picture, moving with weight, any way up. A slap
is a dent with one soft shade, a ripple, and a rebound.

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
| `kind` | `bust` `buttocks` `belly` `thigh` `cheek`, or `flesh` for anything else round. `hair`, `chest`, `soft` are the older springs |
| `at` `size` `turn` | its middle, half its width and height, its turn in degrees. Lay it on the drawn outline: that goes along, a ring around it lets go |
| `mask` | the name of a picture, white where something may move; with or instead of `at` and `size` |
| `hold` | where it is attached: `"behind"` (as when not said) for a part seen from the front or back; seen from the side, a side of the oval (`"top"` `"bottom"` `"left"` `"right"`, turned with it) or a point |
| `fold` | two points: the line where two halves meet. Two masses of their own, and cloth over them: [stage.cloth.md](stage.cloth.md) |
| `floor` | two points: the ground it lies on. There it stays, and goes to the sides instead |
| `rides` | up to 6 things that lie on it stiff, a hand, a pendant: `outline` (3 to 60 points) or a `mask`; `hold`: the point it turns about |
| `material` | what lies over it: `bare` `loose` `tight` `bra` `sport` `stiff` `plate` (nothing moves) |
| `lively` | `"subtle"` `"natural"` `"lively"`, or a number: 1 as it comes |
| `weight` `bounce` | heavier (or bigger) is slower; bouncier swings longer. 1 as it comes |
| `on` | what carries it: `"head"`, `"body"`, or a name your app carries (`carry`, below) |
| `inputs` | how much of each cause it feels: `turn` `nod` `tilt` `sway` `rise` `breath` `laugh` `push` |
| `name` | what the events call it; else its kind |

Beside `soft`, `front` and `back` list what stays still before and behind it (a strap; an arm), each `{ outline }` or `{ mask }`.

Numbers by name: `hz` (swings in a second before friction: a chest shows up
to a third less), `damp`, `ripple` (0 a lump,
near 1 waves run across it), `dent` (how deep a blow goes, a share of half its width), `wave` (its ring, a share of that), `sink` (how much stiffer it is going down than up), `late` (seconds the far end lags),
`wide` (how much broader it gets if it stays low), `held` (how much its top is held), `firm`, `far` (its most) and `thick`, shares of
half its width, `sag` (how much of `far` it hangs), `gain` (how much of its carrier's movement it feels), `depth` (how much light and size
show of a dent), `along` (how wide the ring is).

**Weight.** `gravity` in the face is the pull the picture was drawn with, `[0, 1]` when not said, also for a figure drawn
lying down; from straight above `[0, 0]`. Standing still, a figure is its picture, dot for dot.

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
| `hit({ at, to: [x, y, z], hard, size, nudge })` | one blow; z towards us, so `[0, 0, -1]`, as when not said, goes straight in |
| `press({ at, size })` | a pointer or a hand that stays. `to([x, y, z])`: how far it has gone since, in dots; `free()` lets go. `on`: the parts under it |
| `move(name)` | the whole figure: `jump` `hop` `bob` `land` `startle` `step` `sway` `lean` `hit` |
| `gravity([x, y])` | the pull now |
| `carry([x, y, angle], part)` | your app moves and turns the picture itself (dots, radians about its middle). With `part`, a part that regions name in `on`. |

The same steps give the same pictures. With less motion soft parts stand still.

**Rate.** A real chest swings 4 to 5 times a second. In a drawing that trembles, so these are slower on purpose.
**Separate parts.** `UIComponents.stage.sums.softMesh` moves the points of a mesh: `src/parts/stage/flesh-mesh.js`.

**Based on.** Linear elasticity on a grid, blows as in Dynamic Kelvinlets (de Goes and James, 2018), softer up than down (Cai and others, 2018). The picture: a grid
drawn as triangles (Pineda, 1988), read by cubic B-spline (Sigg and Hadwiger, 2005). Own code.
