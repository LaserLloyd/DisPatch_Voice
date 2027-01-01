# stage: what sets soft parts in motion

For the soft parts of a body ([stage.soft.md](stage.soft.md)) on a stage. Nothing to call: it comes with the character's own behaviour.

Somebody who talks, breathes and stands on two legs moves the trunk all the time. One picture does not show that, so the soft parts are told:
they feel how the trunk would go, in shares of half their width, and nothing else of the figure is drawn elsewhere. What they make of it is the
same sum as for a jump. So softness, weight and the most a part may go stay as they are.

| Cause | What it does | Its share in `inputs` |
|---|---|---|
| a phrase, and words that count | a breath before the first word, then a small bounce every second or so | `talk` |
| the head turns, nods | the shoulders go along a little, one half forward and one back | `turn` `nod` |
| a mood comes | happy: two bounces; surprised: one; sad, concerned, relaxed: a sigh that sinks | `mood` |
| now and then | the weight goes to the other leg, and the body sinks into it; not asleep | `idle` |
| breath | lifts the ribs, so a part hangs a little lighter | `breath` |
| a laugh, a hop, a lean | as they are drawn | `laugh` `rise` `sway` `push` |

`"inputs": { "talk": 1.5, "idle": 0 }` in a soft part: 1 as it comes, 0 none of it. What is not named counts as 1, also in a file that was saved before
this was there. How much all of it moves: `lively`, by the names of `UIComponents.stage.strengths`: `calm`, `natural` (as it comes), `lively`.

**Seen small.** A part whose half width is less than 34 pixels on the screen is moved by as much more, up to 2.2 times, so it is still seen at the size of a
chat. That is a larger movement of the trunk, not a softer part; a film and a large view get none of it.

**How soon it is still.** As it comes, and calm, natural or lively, a part is still within a second when what carries it stops dead. That holds for these
settings and not for every number: `weight` 10 swings for about three seconds, `bounce` 4 for one and a half, `weight` 3 a little over one. Nothing holds such numbers back.
`lively` is how much a part moves by itself. A touch goes as far on a calm part as on a lively one, and `lively: 0` is still for everything.

`personality: { life: 0 }` turns it off together with the small sway of the head. With less motion there is none of it. The numbers, by eye: `src/parts/stage/life.js`.
