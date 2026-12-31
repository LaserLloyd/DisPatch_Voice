# stage: soft parts of a figure in space

For a 3D model with bones that your app draws itself. The physics is the one of [stage.soft.md](stage.soft.md): the same body, kinds and
numbers, with contact between two halves and cloth over them. Here all three directions are real. It draws nothing and needs no 3D
library: plain numbers go in, and one offset for each place comes out. Comes with the part `stage`.

```js
const soft = UIComponents.stage.sums.softFigure(masses, places, { height: 1.7 });
soft.step(1 / 60, bones, { left: true });      // once a picture; the left heel landed in it
soft.shift                                     // x, y, z for each place: add it before the bones move the point
```

Everything is in metres of the figure **at rest**, y up.

**masses**, a list:

| Key | What it is |
|---|---|
| `name` | `leftBreast` `rightBreast` `leftButtock` `rightButtock` `belly` `leftThigh` … `left…` and `right…` of one name are a pair |
| `kind` | `bust` `buttocks` `belly` `thigh` `cheek` `flesh`; left out, it is known by the name |
| `bone` | the bone that carries it |
| `centre` `radius` | its middle on the surface, and how far it reaches |
| `axis` | the way it stands out of the body |
| `material` `lively` `weight` `bounce` | as in stage.soft.md; under a cloth it is held by that when it names no material |
| `set` | numbers of the kind by name: `{ hz: 2.6, far: .5 }` |

**places**: `{ pos, nor, W, inv, E, D }`, lists of numbers, typed or not. They may be all points of the soft region; a few hundred spread over it, with
the fine points following them, cost far less.

| Key | What it is |
|---|---|
| `pos` `nor` | x, y, z of each place, and its way out of the body |
| `W` | how much it has of each mass, 0 to 1: one number for each mass, place after place. It should fade to 0 at the edge |
| `inv` | for what is worn: how free it is, 0 to 1. 0 for skin, and for a border that is sewn on |
| `E` `D` | threads of the cloth: two places for each, and how long it is |

Without cloth leave out the last three. Cloth has places of its own, just over the skin it covers.

**bones**: `{ chest: { R, p, r } }`: `R` nine numbers in rows, how it has turned since rest; `p` where it is now; `r` where it is at rest. A fourth
argument of `step` is the way weight pulls in the world, `[0, -1, 0]` when not said. A bone that jumps further than a body can was
set down somewhere else: that is no blow.

| Call | What it does |
|---|---|
| `touch(kind, at, to, { hard, size })` | `slap` `pat` `poke` `press`, at a place of the surface at rest, in a direction. Gives `{ on, deep, move, free }`: the masses it landed on; for `press` how deep, where, and let go |
| `set` | `amount` how much of the movement it feels, `heavy`, `bounce`, all 1; `cloth`: 0 loose to 1 tight, or `'tight'` `'loose'` `'bra'` `'sport'` `'stiff'`. Change them at any time |
| `rests` | nothing moves: nothing has to be read or drawn again |
| `gaps` | for each pair, how far apart the halves are, row by row |
| `restart()` | after a cut |

**How it feels a bone.** Each mass has a grid of about 20 by 20 on the plane it is fixed to. What the bone does is turned into the bone's own
frame first: how it speeds up, how it turns about each of its three lines (what hangs beside the line goes against the turn, and is thrown
out by it), and which way weight pulls now. So a turn of the trunk carries one half forward and the other back.

**Cost**, on one core of a desktop computer: about .1 ms a picture for each mass with 200 to 600 places, and .5 ms for a cloth of 500 places;
at rest nothing. Making seven masses takes 30 to 50 ms, and so does a change of `heavy`, `bounce` or `cloth`.

**Not in it.** It does not know arms, legs or the floor. A normal has to be made from the moved places. A touch moves the
mass; the sharp edge of a dent is finer than its grid, so draw that over it if you want to see it. The surface can crease where a mass
fades out over a short way: let `W` fade over half the radius or more.

The same steps give the same numbers.

**Based on.** As stage.soft.md; cloth by position based dynamics (Müller and others, 2007). Own code.
