# Piece 2: hang it where you want, tie things together

The owner chose this on day one ("Sort things out": move, group) and approved it in the clickable mockup. Things that belong together hang together, tied under one board. Everything stays where it was hung.

**What the person does.** Drags any board (mouse: press and move; phone: hold until it swings up, then move the same finger). It lifts, its rope trails, and places it may go glow softly: open branch, or another board, which bows a little when it would take it. Let go over a board: it is tied beneath. Let go over a branch: it hangs there, untied. Let go where nothing fits: it goes to the nearest place that does, or swings home. Dragging the board at the head of a family carries the whole family. On a phone the view scrolls when the finger nears the top or the foot. Nothing else moves, except the family it joins.

A family can have a name: a small wooden tag on the head board's rope. It appears faintly as "name these" after the first tie, can be ignored for ever, and is written in place.

When the head is finished or let go, the next one takes its place, and keeps the name. Nobody else moves.

Telling Bill still works for everything; none of this is needed to use the app. There is a keyboard way: on a focused board, a small menu key or Shift+F10 offers "Tie to…" and "Hang by itself".

## The saving side (state/store.ts, state/types.ts, tree/layout.ts)

- `Task.family?: string`: the name, kept on the head.
- `hangAt(state, id, size, spot)`: unties it and keeps the spot; anything tied beneath comes along and is laid out afresh beneath it (their spots cleared at both sizes). If it was tied, its spot for the other size is cleared.
- `tieTo(state, id, host)`: ties it and what hangs beneath it to `host`, clearing their spots at both sizes. Refuses a loop, itself, another tree, a closed task: the same state back.
- `nameFamily(state, id, name)`: on the head of whatever family `id` is in. Trimmed, 28 letters at most; empty removes it.
- Closing a head, by any road (the board, telling the wizard, letting go): the oldest open one tied to it becomes the head, the others tie to that one, the name goes with it, and no spot changes. Finishing one in the middle ties its own to the one above it. Bringing a closed task back leaves it hanging by itself.
- `dropAt(tasks, scene, size, isBig, id, at: Spot): { spot: Spot; host?: string } | null`: where it would go if let go with its knot at `at`: over a board that can take it, `host` and a place beneath; otherwise the nearest place on a branch, within easy reach of the finger. Null: swing home. Fast enough for every move of the pointer (4 ms on a laptop, so 16 on a phone).
- `layout`: ties beat old spots. A family's spots are only kept while they really hang beneath it. The first overflow must not move a board that is already hung: the bundle takes the place of the newest instead.
