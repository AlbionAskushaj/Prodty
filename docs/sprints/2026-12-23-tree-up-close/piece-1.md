# Piece 1: your notes in the stag

The owner approved the clickable mockup ("It's absolutely beautiful"). Match it: `stag/mockup/index.html` in this folder, pictures beside it in `stag/`. Port its good parts (drawings, ropes, breath, fireflies, look closer); do not copy its compressed style of code.

**What the person sees.** Tapping any tree at the camp takes them under the sleeping stag. Every open task hangs there as a parchment board with a readable title and a true glimpse of what is on it. Point at one (hold on a phone) and it swings close; its checklist can be ticked there. Click or tap and the real board opens. Between 6 in the morning and 6 in the evening it is dawn, otherwise blue hour. What is finished or let go is tucked into the hollow at the roots of the antlers.

Until the other five trees are painted, every tree is the stag. `placeFor(treeName)` is the one spot that will choose.

Not in this piece: dragging, tying, the lantern in the hand, the fire. The layout already understands `tied`, so piece 2 only adds hands.

## The parts and what they promise each other

Shared shapes are in `app/src/tree/types.ts` (nobody changes it without saying).

**1. The place.** Owns `tools/prepare_tree.py`, `app/public/art/tree/**`, `app/src/tree/Place.tsx`, `place.css`, `stag.ts`, `daylight.ts` and tests beside them.
- `prepare_tree.py` reads `assets/art/tree/stag/pieces/` and writes `app/public/art/tree/stag/`. It bakes each parchment twice, `parch-<sheet>-night.webp` and `parch-<sheet>-dawn.webp`, with the mockup's candle glow, its light and a soft shadow, at twice the size drawn, so no board needs a canvas. Pictures loaded for one layout and one light stay under 2.5 MB; the other light loads only when needed.
- `daylight.ts`: `lightAt(date: Date): Light`, and `useLight(): Light`, which changes by itself while the screen is open. `#dawn` and `#bluehour` in the address force one.
- `stag.ts`: `STAG: Record<Size, Scene>`, `placeFor(treeName: string)`, `PARCH: Record<Sheet, { w; h; pad; knot; top; left; width }>` (natural size, where the knot, the paper and the clean writing area are, as fractions).
- `Place.tsx`: `<Place size light front={ReactNode}>{children}</Place>` draws the scene, breath, mist, fireflies or petals, runes and near plants; `children` sit in scene units among the antlers; the wizard has an element `.lantern-target` at his flame. It scales, centres and scrolls: on a phone it opens at the foot and scrolls up. `useSize(): Size` (700 px and up is wide). Cross-fades about 2 seconds when the light changes. The scene is also drawn for `scene-to-screen` needs through `onView?(toScreen: (x, y) => { x; y; scale })`.

**2. The truth.** Owns `app/src/board/peek.ts`, `storage.ts`, `Board.tsx`, `app/src/state/types.ts`, `store.ts`, `app/src/tree/layout.ts`, `tick.ts` and tests beside them.
- `peekOf(doc): Peek | null` picks the most telling thing standing on a board: a checklist with lines first, then a picture (a small thumbnail, 12 KB at most), then two or more cards (up to 5, first words of each), then one writing or card, then ink. Never the raw message (`seed-said`) on its own. `BoardSummary` gains `peek?: Peek | null`; the board writes it where it writes progress, and also when it closes, so a quick visit counts. Making a thumbnail must never slow the board.
- `peekFor(task): Peek | null` for the tree: the saved peek, or, for a leaf never opened, its `note` as words, or null. Null shows nothing; never invent lines.
- `fillPeeks(tasks): Promise<boolean>` for boards made before today: opens each saved board without a peek once, quietly, one at a time, writes its peek, closes it. True when anything changed. It must never create a board that is not there, seed one, or change anything on one.
- `tick(task, thing, item, done): Promise<{ done: number; total: number; peek: Peek | null }>` changes one line on the real board, waits until the device holds it, updates the summary, closes. Rejects if it was not kept. Two quick ticks on one board must both land.
- `Task` gains `tied?: string` (the task it is tied to) and `spots?: { wide?: Spot; phone?: Spot }`. `hangTasks(state, size, spots: Record<string, Spot>): AppState` keeps them. Old saved state loads as before.
- `layout(tasks, scene, size, isBig): { hung: Hung[]; rest: string[] }`: pure. Keeps a saved spot when it still fits; hangs the others in the order they were made on the nearest good bough, with a longer rope where that finds clear air; ties families under their board. No board covers another, a title, or `keepClear`. Adding or finishing one never moves the others. 20 loose tasks all fit at both sizes; past what fits, `rest` holds the newest. Board sizes come from the mockup (its `C` table) and keep each parchment's own shape.

**3. The boards.** Owns `app/src/components/TreeView.tsx`, `app/src/tree/Hanging.tsx`, `Glimpse.tsx`, `Closer.tsx`, `Hollow.tsx`, `boards.css`, `app/src/App.tsx`, `chrome.css`, `index.css`.
- Titles 16 px or more on a wide screen, 15 or more on a phone, on clean parchment, never cut; a very long title may end in an ellipsis on the board and shows whole when closer. `due` in small italic ink. Progress stays readable as `2 of 5`.
- Keep these names, the checks use them: `.tree-view` around the screen, `button.leaf-tag` for a board, `.tag-progress`, `data-task` on each hanging board, one `.lantern-target`.
- Look closer: 170 ms of pointing, or a 340 ms hold; the board swings close with all its lines; a tick calls `tick` and shows at once, and goes back with one plain line if it was not kept. Leaving, Escape or a tap elsewhere sends it home. Keyboard: Tab reaches boards, Enter opens.
- Finishing: a task just finished shows gilded for a moment, the ember flies from it to the lantern (`lib/ember.ts`, unchanged), then it lowers out of sight into the hollow.
- The hollow: a small wooden tag, "Tucked away", by the dark hollow at the antlers' roots, only when there is something in it. It opens a parchment list, newest first, finished ones with a blossom, let-go ones with a falling leaf. Each opens its board. No total.
- `rest`: a rolled bundle on a low bough saying "and 4 more", which opens the same kind of parchment list.
- An empty tree says "Nothing on this tree yet. Tell the wizard what belongs here." with his name if he has one.
- The scene fills the window. The camp's signs, sound button, his words and the log stay, as at the camp and in the mockup, with the tree's name on a hanging sign and a "Camp" sign to go back (`aria-label="Back to the camp"`). Colours a little cooler at night, as in the mockup.
- Remove what only the old tree screen used: `TreeSprite.tsx`, `Forest.tsx` and their styles, if nothing else needs them.

Everyone: about 45 moving layers on a phone, 70 wide; move only position, size and opacity; all of it still under reduced motion. No package added.

## What the review said the next pieces must handle

- Drag: `touch-action: pan-x pan-y` on a board gives a held finger's movement to scrolling; with a mouse the close-up covers the board after 170 ms.
- A dropped spot that does not fit is replaced and saved over; tying: old spots win over `tied`, and `hangTasks` cannot clear them for either size.
- Fire: `visibleTasks` removes a let-go task at once, leaving nothing to burn.
- The first time a tree overflows, making room for the bundle can move one hung board.
