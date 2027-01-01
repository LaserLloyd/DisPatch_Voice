# stage: two halves, and what is worn over them

For the soft parts of a figure ([stage.soft.md](stage.soft.md)). A chest is two masses, left and right, each with its own weight,
over ribs that stay. What is worn lies over both as a thing of its own. Comes with the part `stage`.

```json
"soft": [
  { "kind": "bust", "name": "chest", "pair": [ { "at": [404, 482], "size": [104, 112] }, { "at": [608, 482], "size": [104, 112] } ] },
  { "kind": "cloth", "name": "top", "over": ["chest"], "material": "tight", "mask": "top-mask",
    "lines": [[[382, 300], [400, 372], [460, 426], [507, 434], [555, 426], [616, 372], [638, 300]]] }
]
```

**A pair.** `pair` stands for `at` and `size`: two of `{ at, size, turn, mask, … }`. What stands beside it counts for both, what stands
in one of them for that one. They are two bodies: where they would run into each other they push each other away, and are never seen in each other. The second is a little
slower, so they are never quite in step (`beat` or `weight` in one of them says otherwise). Other parts that lie beside each other, a chest over a belly, push each other away as well. A touch reports the name of the pair; its halves are
called `chest-1` and `chest-2`, or their own `name`. So may buttocks be.
`anchor`: what it hangs from and swings along, in degrees clockwise from straight above (-180 to 180).
`tied`, 0 to .9: what is worn over both ties them, and a poke on one brings the other that share of its way; the cloth between them goes the way of both. `front`, 1 or 2: that
half lies before the other. They slide over each other, a poke where both are goes to the front one, and each has its own cloth (`over`: `["chest-1"]`, `["chest-2"]`). *One covering over both* is one cloth `over` `["chest"]`.
Each hangs at its own place of the trunk: when the shoulders turn one comes forward while the other goes back, when the trunk leans one goes up while the
other goes down, and in a run they stay nearly together. `inputs`: `twist` and `lean` say how much of that they feel, 1 as it comes. A host that turns the figure
about itself says so in the fourth number of `[x, y, angle, turned]`, in radians, front towards the right. `fold` stays for a part that is one with a line in it.

**A cloth.** What lies under it carries it; it slips a little, comes a little later, and spans the gap between two halves. It has weight, and
what is under it feels that. `loose` cloth with an `outline` or a `mask` hangs free below what it lies on, as a skirt does over hips or a wide top
over a chest: its hem swings furthest, and it gets hardly any longer. It is one sheet in front. It does not know the legs, has no back that swings
through, and does not fly up over itself: for that a 3D cloth is needed.

| Key | What it is |
|---|---|
| `over` | names or kinds of what lies under it; left out: every soft part |
| `mask` or `outline` | where it is; beside it skin is seen. Left out: everywhere |
| `lines` | up to 12 lines of points that stay one curve: a neckline, a seam, a zip, a hem |
| `material` | `tight` `loose` `bra` `sport` `stiff`. A part under it that names no material of its own is held by this one |
| `weight` | how heavy it is, as a share of what is under it: 0 to 1; `tight` .03, `loose` .12, `stiff` .2 |
| `hz` `damp` `bridge` `slide` | by number: how firmly it is dragged along (swings in a second), how soon it stops, how far its own pull carries, how far it slips. The last two are shares of half the width of what is under it |

Bare skin has no cloth.

**One picture, or layers.** In one picture skin and cloth are the same dots: the cloth is what moves there, the skin around it goes along.
Nothing can slide over anything, and of two cloths over one part the first one shows and holds it. With each thing drawn by itself it can.
In a file each is a part with a picture of its own over the face `face`, which then shows what is under them, whole, and stands still there:

```json
{ "id": "chest-1", "z": 1, "art": { "image": "chest-1", "at": [373, 674, 397, 350], "with": "face", "of": "chest-1" } }
```

`with`: the part whose face it goes along with, in the same dots; `of`: the soft part or cloth that carries it, left out for an arm before them.
Order by `z`: `chest-1`, `chest-2`, `top`. The [maker](maker.layers.md) makes them. While a turned head is played its frames show all of it, moving alike. On the points of a mesh:

```js
const soft = UIComponents.stage.sums.softMesh({ regions, size, head: 210, layered: true });
const left = soft.on(pointsOfLeft, 1, 'chest-1'), right = soft.on(pointsOfRight, 1, 'chest-2'), top = soft.on(pointsOfTop, 1, 'top');
soft.step(1 / 60, [x, y, angle]);          // then left.shift, right.shift, top.shift: x, y, z for each point
```

The ribs are not given to it, so they stay. From behind to the front: ribs, the two halves, the cloth. A figure in
space has a form of its own: [stage.figure.md](stage.figure.md).

**Based on.** Contact by a penalty with a damper (Moore and Wilhelms, 1988); a sheet summed implicitly (Baraff and Witkin, 1998), by
successive over-relaxation (Young, 1954). Own code.
