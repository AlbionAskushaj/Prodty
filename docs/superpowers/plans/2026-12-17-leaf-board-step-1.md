# Leaf Board, Step 1 (the board on your own device) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tapping a leaf opens an endless parchment board where the owner can write, pin cards, checklists, pictures, links, ink, string, named areas and a timer, at wide-screen and phone size, with everything saved on the device.

**Architecture:** One Yjs document per board holds every thing on it; all changes go through one module of plain functions (`board/doc.ts`), and React reads a snapshot of it. The board is ordinary page elements inside one container moved and scaled by a CSS transform; controls sit in a separate layer that never scales. The document is kept in IndexedDB (`y-indexeddb`), pictures in a second IndexedDB store, and a small summary (checklist progress, last view) in `localStorage` so the tree view never has to load a board.

**Tech Stack:** TypeScript, React 19, Vite 8 (existing). New: `yjs`, `y-indexeddb`, `perfect-freehand`, `@fontsource/im-fell-english-sc`, `@fontsource/caveat`. Dev: `vitest`, `fake-indexeddb`. Browser checks: Playwright scripts in `tools/checks/` (existing pattern).

**Spec:** `docs/superpowers/specs/2026-12-17-leaf-board-design.md`. Only "Step 1" is built here. The look is `docs/superpowers/specs/leaf-board-mockup.html` (open it in a browser; copy its colours, shadows and paper styling, not its code structure).

## Global Constraints

- **Both sizes together.** Every task that changes what is seen ends with its section of `tools/checks/board.cjs` passing at 1440×900 (mouse) and 390×844 (touch), and the screenshots looked at, before it is committed. Layout switches at `min-width: 760px`; gestures switch on `pointerType`, never on width.
- **New packages are limited to** the seven named in Tech Stack. All are MIT, Apache-2.0 or OFL.
- **One script, one stylesheet.** No lazy loading or code splitting: `tools/preview_page.py` publishes exactly one `index-*.js` and one `index-*.css`.
- **Nothing leaves the device.** The board makes no network request. Fonts are imported from `@fontsource/*` (latin subset only) and must end up inside the stylesheet, as EB Garamond does. Asset paths stay relative (`art/...`).
- **Text is text.** Anything typed or pasted is rendered as text nodes. No `dangerouslySetInnerHTML`, no `innerHTML`.
- **Nothing is lost.** Removing a thing marks it fallen. No code path deletes a thing or a stored picture, except `?reset`.
- **The app owns the facts.** Components never touch Yjs types directly; they call functions in `board/doc.ts`.
- **Never guilt.** No "late", "overdue", "missed". Nothing on a board pays embers. Tick boxes never finish a task.
- **Taper's lines:** no exclamation marks, under 220 characters.
- **Paste uses the `paste` event only.** Never `navigator.clipboard.read*` on the board (the hosted preview refuses it).
- **Colours, verbatim:** parchment `#e9d2a0`, card `#f7e9c6`, sepia ink `#3a2a1c`, and the app's `--rust #c8532c`, `--moss #6f7d3c`, `--gold #e3b548`.
- **Lettering:** IM Fell English SC for map and area names, EB Garamond for cards and controls, Caveat for writing on the paper. Any field that can be typed in is at least 16 px, so iPhones do not zoom the page on focus.
- **Controls** reuse `.pill` and `.icon-button`, never scale with the board, and respect `env(safe-area-inset-*)`. On a phone there is no top or bottom bar.
- **Motion** respects `prefers-reduced-motion` (jump instead of glide). `will-change: transform` is set on the world only while it is moving, or zoomed text stays blurred.
- **Targets:** smooth with 500 things on a mid-range phone; a board opens in under one second.
- **No spending.** Nothing in this step uses the owner's Claude credit or art credits.
- **Board code lives in `app/src/board/`.** `doc.ts`, `storage.ts` and `pictures.ts` know nothing about tasks or trees, so a branch or tree can own a board later.

## Review Focus

1. **The device refuses to save** (private window, storage full). The board still opens and works for the session and says plainly that it is not being kept. Never a blank screen. *(Task 2 test, Task 5 line.)*
2. **Pasted text that looks like code or a link but is not safe:** `javascript:alert(1)`, `data:` addresses, `<img onerror=…>`. It appears as plain words and is never clickable or run. *(Task 6 check, Task 8 tests.)*
3. **A picture that is huge, not a picture, or cannot be read** (a 12 MB phone photo, a renamed text file). Big ones are shrunk; bad ones are refused with a kind line and nothing else changes. *(Task 2 test, Task 8 check.)*
4. **The phone keyboard covers what is being typed.** The board slides so the thing being edited stays visible above the keyboard. *(Task 3 test, Task 6 wiring.)*
5. **The same board open in two tabs.** Step 1 has no live sharing, but neither tab's work may be wiped: after both are closed and the board is reopened, both sets of changes are there. *(Task 2 test.)*

## File Map

| File | Holds |
|---|---|
| `app/src/board/types.ts` | The kinds of thing and their fields |
| `app/src/board/doc.ts` | The Yjs document: every read and every change |
| `app/src/board/view.ts` | Snapshot of a document for React |
| `app/src/board/storage.ts` | Opening and saving a board on the device; the summary |
| `app/src/board/pictures.ts` | Shrinking and storing pictures |
| `app/src/board/reset.ts` | Clearing boards on `?reset` (no Yjs import) |
| `app/src/board/camera.ts`, `geometry.ts`, `measure.ts` | Pan/zoom maths, boxes, measured sizes |
| `app/src/board/terrain.ts` | The seeded inked map |
| `app/src/board/tidy.ts`, `ink.ts`, `link.ts`, `paste.ts`, `timer.ts`, `drag.ts`, `seed.ts` | One small pure module each |
| `app/src/board/context.ts` | What every board component can reach |
| `app/src/board/Board.tsx` | The screen: loads the board, owns camera, tool, selection |
| `app/src/board/Sheet.tsx`, `gestures.ts`, `Controls.tsx`, `Tools.tsx`, `Selection.tsx`, `FallenTray.tsx`, `MiniMap.tsx`, `keys.ts`, `TextField.tsx`, `icons.tsx` | Board parts |
| `app/src/board/BoardTaper.tsx`, `TaperScrap.tsx`, `TaperLine.tsx`, `LeafButton.tsx` | Taper and the leaf's button |
| `app/src/board/things/*.tsx` | One file per kind, plus `ThingView.tsx` (the shared wrapper) |
| `app/src/board/board.css` | All board styles |
| `app/src/lib/typed.ts` | Letter-by-letter typing, shared with `Dialogue.tsx` |
| `tools/checks/board.cjs` | Browser checks for the board at both sizes |

---

### Task 1: The board document

**Files:**
- Create: `app/src/board/types.ts`, `app/src/board/doc.ts`, `app/src/board/view.ts`, `app/vitest.config.ts`
- Test: `app/src/board/doc.test.ts`, `app/src/board/view.test.ts`
- Modify: `app/package.json` (add `"test": "vitest run"`; add `yjs`, and dev `vitest`), `app/tsconfig.node.json` (include `vitest.config.ts`)

**Interfaces:**
- Produces, in `types.ts`:

```ts
export interface Point { x: number; y: number }
export interface Box { x: number; y: number; w: number; h: number }
export type ThingKind = 'writing' | 'card' | 'checklist' | 'picture' | 'link' | 'stroke' | 'string' | 'area' | 'timer'
/** 'plain' is sepia ink, or plain paper for a card. */
export type BoardColor = 'plain' | 'gold' | 'rust' | 'moss'
export interface ThingBase {
  id: string; kind: ThingKind
  x: number; y: number          // top-left, world units
  w: number                     // width at scale 1 (wrap width for text kinds)
  scale: number; turn: number   // turn in degrees
  layer: number; color: BoardColor
  by: string; at: string        // who made it, ISO time
  fallen?: { by: string; at: string }
}
export interface ChecklistItem { id: string; text: string; done: boolean }
export interface StringEnd { thing?: string; x: number; y: number }
export type Thing = ThingBase & (
  | { kind: 'writing'; text: string }
  | { kind: 'card'; text: string }
  | { kind: 'checklist'; title: string; items: ChecklistItem[] }
  | { kind: 'picture'; pictureId: string; h: number; caption: string }
  | { kind: 'link'; url: string; title: string }
  | { kind: 'stroke'; h: number; points: number[] }   // x, y, pressure triples from the thing's corner
  | { kind: 'string'; from: StringEnd; to: StringEnd }
  | { kind: 'area'; h: number; name: string }
  | { kind: 'timer'; minutes: number; endsAt: number | null })
export interface BoardMeta { version: 1; seed: number; sheet: Box; seeded: boolean }
/** The sheet a new board starts with. Its edges sit on multiples of 800, the size of one map cell. */
export const FIRST_SHEET: Box = { x: -1600, y: -1600, w: 4000, h: 3200 }
```

- Produces, in `doc.ts` (text fields are `Y.Text` inside the document and plain strings in `Thing`):

```ts
export const LOCAL = 'local'   // origin of this person's own changes; the only origin undo tracks
export const ME = 'me'
export type NewThing = /* Thing without id, layer, by, at, fallen; scale, turn, color optional */
export function initBoard(doc: Y.Doc, seed: number): void          // sets meta only if absent; the sheet starts as FIRST_SHEET
export function readMeta(doc: Y.Doc): BoardMeta
export function growSheet(doc: Y.Doc, to: Box): void               // union with the current sheet; never shrinks; not undoable
export function markSeeded(doc: Y.Doc): void
export function addThing(doc: Y.Doc, thing: NewThing, opts?: { id?: string; by?: string; origin?: string }): string
export function patchThings(doc: Y.Doc, patches: Record<string, Partial<{ x: number; y: number; w: number; h: number; scale: number; turn: number; color: BoardColor; from: StringEnd; to: StringEnd }>>): void  // one transaction
export function setText(doc: Y.Doc, id: string, field: 'text' | 'title' | 'caption' | 'name', next: string): void   // smallest insert/delete that turns the old text into `next`
export function addItem(doc: Y.Doc, checklistId: string, text: string, afterItemId?: string): string
export function setItemText(doc: Y.Doc, checklistId: string, itemId: string, next: string): void
export function setItemDone(doc: Y.Doc, checklistId: string, itemId: string, done: boolean): void
export function removeItem(doc: Y.Doc, checklistId: string, itemId: string): void
export function setTimer(doc: Y.Doc, id: string, patch: { minutes?: number; endsAt?: number | null }): void
export function raise(doc: Y.Doc, ids: string[], to: 'front' | 'back'): void
export function fallThings(doc: Y.Doc, ids: string[], by?: string): void
export function pickUp(doc: Y.Doc, ids: string[]): void
export function progress(doc: Y.Doc): { done: number; total: number }   // every standing checklist
export function createUndo(doc: Y.Doc): Y.UndoManager                   // things only, origin LOCAL, captureTimeout 500
```

- Produces, in `view.ts`:

```ts
export interface BoardSnapshot { things: Thing[]; fallen: Thing[]; byId: Map<string, Thing>; meta: BoardMeta }  // things: standing, lowest layer first
export function createBoardView(doc: Y.Doc): { subscribe(cb: () => void): () => void; getSnapshot(): BoardSnapshot }
```

- [ ] **Step 1: Add the test runner.** `npm install yjs` and `npm install -D vitest` in `app/`. `vitest.config.ts`: environment `node`, include `src/**/*.test.ts`. Add the `test` script.

- [ ] **Step 2: Write the failing tests** in `doc.test.ts` and `view.test.ts`:

```ts
// doc.test.ts — each `it` builds: const doc = new Y.Doc(); initBoard(doc, 7)
it('initBoard keeps an existing seed')            // initBoard(doc, 99) afterwards → readMeta(doc).seed === 7; sheet equals FIRST_SHEET; seeded false
it('growSheet only grows')                        // grow to a smaller box → sheet unchanged; to a box poking out one side → union
it('addThing stamps layer, maker and time')       // two adds → layers 1 and 2, by 'me', at parses as a date, scale 1, turn 0, color 'plain'
it('addThing accepts a chosen id')                // opts.id 'abc' → returned id 'abc'
it('falling keeps the thing')                     // fallThings → thing still in doc with fallen.by 'me'; pickUp → fallen undefined
it('progress counts standing checklists only')    // lists 2/3 and 0/2 → {done:2,total:5}; fall the second → {done:2,total:3}
it('setText merges two people typing')            // docA, docB synced; A: 'chapter 3' → 'read chapter 3'; B: → 'chapter 3 slides'; exchange updates → both read 'read chapter 3 slides'
it('a move of three things is one undo')          // undo.stopCapturing(); patchThings three ids; undo.undo() → all three back
it('typing within half a second is one undo')     // two setText calls back to back → one undo clears both
it('undo leaves other people alone')              // change applied with origin 'remote' is not undone
it('raise to front and back')                     // front → layer above all; back → below all
// view.test.ts
it('an untouched thing keeps its identity')       // snapshot before and after patching thing A: byId.get(B) is the same object, byId.get(A) is not
it('splits standing and fallen, standing sorted by layer')
it('notifies subscribers once per transaction')
```

- [ ] **Step 3: Run** `npm test` in `app/`. Expected: FAIL, modules not found.
- [ ] **Step 4: Implement** `types.ts`, `doc.ts`, `view.ts`. The document has a `meta` map and a `things` map of id → `Y.Map`. Checklist `items` are a `Y.Array` of `Y.Map`, each with a `Y.Text`. Every function that changes things runs in `doc.transact(fn, LOCAL)` unless `origin` is given. `setText` diffs by common prefix and suffix.
- [ ] **Step 5: Run** `npm test`. Expected: PASS. Run `npm run build`. Expected: no type errors.
- [ ] **Step 6: Commit** `Add the board document and its rules`.

---

### Task 2: Saving on the device

**Files:**
- Create: `app/src/board/storage.ts`, `app/src/board/pictures.ts`, `app/src/board/reset.ts`
- Test: `app/src/board/storage.test.ts`, `app/src/board/pictures.test.ts`, `app/src/state/store.test.ts`
- Modify: `app/src/state/types.ts` (`Task` gains `boardId?: string`), `app/src/state/store.ts`, `app/package.json` (`y-indexeddb`, dev `fake-indexeddb`)

**Interfaces:**
- Consumes: `initBoard`, `progress` (Task 1).
- Produces:

```ts
// storage.ts — the database for a board is named `prodty-board-${boardId}`
export interface OpenBoard { doc: Y.Doc; saved: boolean; close(): Promise<void> }   // saved false: the device refused; the doc still works
export function openBoard(boardId: string, newSeed: () => number): Promise<OpenBoard>  // resolves once stored content is loaded and initBoard has run
export const SUMMARY_KEY = 'prodty.boards.v1'
export interface BoardSummary { done: number; total: number; camera?: { x: number; y: number; z: number } }
export function readSummary(boardId: string): BoardSummary | null
export function writeSummary(boardId: string, patch: Partial<BoardSummary>): void
// pictures.ts — database `prodty-pictures`, store `pictures`
export const MAX_SIDE = 1600
export type PictureProblem = 'not-a-picture' | 'unreadable' | 'not-kept'
export class PictureError extends Error { problem: PictureProblem }
export function fitWithin(w: number, h: number, max: number): { w: number; h: number }
export function preparePicture(file: Blob): Promise<{ blob: Blob; w: number; h: number }>  // decode, shrink to MAX_SIDE on the long side, encode webp 0.85 (jpeg if webp is refused)
export function savePicture(p: { blob: Blob; w: number; h: number }): Promise<string>
export function pictureUrl(id: string): Promise<string | null>   // object address, cached per id
// reset.ts
export function resetBoards(boardIds: string[]): void            // deletes those databases, prodty-pictures and SUMMARY_KEY; fire and forget
// store.ts
export function ensureBoard(state: AppState, taskId: string): { state: AppState; boardId: string | null }
export function closedTasks(state: AppState, treeId: string): Task[]   // done or dropped, most recently closed first
```

- [ ] **Step 1: Write the failing tests** (import `fake-indexeddb/auto` at the top of the two storage tests):

```ts
// storage.test.ts
it('keeps a board between openings')              // open 'b1', addThing, close; open 'b1' again → thing there, same seed
it('two tabs do not wipe each other')             // open 'b2' twice at once; add X in one, Y in the other; close both; open → X and Y both there
it('still opens when the device refuses to save') // make indexedDB.open throw → resolves with saved false; addThing works
it('summary round trip')                          // writeSummary('b', {done:2,total:4}); writeSummary('b', {camera}) → readSummary has all three
it('readSummary is null for an unknown board and for unreadable storage')
// pictures.test.ts
it('fitWithin shrinks the long side only when needed')  // (4032,3024,1600) → {1600,1200}; (800,600,1600) → {800,600}; (1000,4000,1600) → {400,1600}
it('refuses what is not a picture')               // preparePicture(new Blob(['hello'], {type:'text/plain'})) rejects with problem 'not-a-picture'
it('save then address')                           // savePicture → id; pictureUrl(id) non-null; pictureUrl('nope') null
// store.test.ts
it('ensureBoard gives a leaf one board for good') // first call sets boardId; second returns the same id and the same state object
it('ensureBoard on an unknown task changes nothing') // boardId null
it('closedTasks lists finished and let go, newest first, for one tree')
it('a state saved before boards existed still loads') // tasks without boardId
```

- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.** `openBoard` uses `IndexeddbPersistence` and awaits `whenSynced`; any throw or rejection falls back to a plain in-memory doc with `saved: false`. `preparePicture` decodes with `createImageBitmap` and maps a decode failure to `'unreadable'` (the decode itself is exercised by the browser check in Task 8, not here). `resetAll()` in `store.ts` reads the board ids from the stored state, then calls `resetBoards`, before it removes the state.
- [ ] **Step 4: Run** `npm test` and `npm run build`. Expected: PASS, no type errors.
- [ ] **Step 5: Commit** `Keep boards and pictures on the device`.

---

### Task 3: Camera and geometry

**Files:**
- Create: `app/src/board/camera.ts`, `app/src/board/geometry.ts`, `app/src/board/measure.ts`
- Test: `app/src/board/camera.test.ts`, `app/src/board/geometry.test.ts`

**Interfaces:**
- Consumes: `Point`, `Box`, `Thing`, `FIRST_SHEET` (Task 1).
- Produces:

```ts
// camera.ts — (x, y) is the world point at the view's top-left corner; z is the zoom
export interface Camera { x: number; y: number; z: number }
export interface View { w: number; h: number }
export const MIN_ZOOM = 0.1
export const MAX_ZOOM = 4
export function toScreen(cam: Camera, p: Point): Point
export function toWorld(cam: Camera, s: Point): Point
export function panBy(cam: Camera, dxScreen: number, dyScreen: number): Camera
export function zoomAt(cam: Camera, at: Point, factor: number): Camera        // `at` in screen px; zoom clamped
export function fit(box: Box, view: View, pad?: number, maxZoom?: number): Camera  // defaults 80, 1
export function clampToSheet(cam: Camera, sheet: Box, view: View): Camera     // the centre of the view stays on the sheet
export function keepInView(cam: Camera, box: Box, visible: Box, margin?: number): Camera  // pan only, by the least amount; default margin 24
export function between(a: Camera, b: Camera, t: number): Camera              // zoom interpolated on a log scale
export function worldTransform(cam: Camera): string                           // `translate(${-x*z}px, ${-y*z}px) scale(${z})`
// measure.ts
export interface SizeBook { get(id: string): { w: number; h: number } | undefined; set(id: string, size: { w: number; h: number }): void }
export function createSizeBook(): SizeBook
export function estimateSize(thing: Thing): { w: number; h: number }          // used until a thing has been measured on screen
// geometry.ts
export const CELL = 800
export const SHEET_MARGIN = 1200
export function boxOf(thing: Thing, sizes: SizeBook): Box                      // unturned box in world units, scale applied
export function bounds(boxes: Box[]): Box | null
export function intersects(a: Box, b: Box): boolean
export function contains(box: Box, p: Point): boolean
export function centre(box: Box): Point
export function viewBox(cam: Camera, view: View, grow?: number): Box           // the world the view shows, grown by a share of its size
export function sheetFor(content: Box | null, current: Box): Box               // content + SHEET_MARGIN each side, joined with `current`, edges pushed out to multiples of CELL
export function edgePoint(box: Box, toward: Point): Point                      // where a line from the box's centre toward a point leaves the box
export function carried(area: Box, others: { id: string; box: Box }[]): string[]  // ids whose centres lie inside
```

- [ ] **Step 1: Write the failing tests:**

```ts
// camera.test.ts
it('toWorld undoes toScreen')
it('zoomAt keeps the point under the pointer still')   // toWorld(before, at) ≈ toWorld(after, at) to 1e-6
it('zoom stops at MIN_ZOOM and MAX_ZOOM')
it('fit centres the box and never zooms past maxZoom')  // a 100×100 box in a 1440×900 view → z === 1, box centre at view centre
it('clampToSheet lets the view reach the edge but not leave')
it('keepInView does nothing when the box is already visible')   // returns the same object
it('keepInView moves by the least amount')              // box 40 px below `visible` → camera y rises by (40 + margin) / z, x unchanged
it('between ends at its ends')                          // t 0 → a, t 1 → b
// geometry.test.ts
it('sheetFor only grows')                               // content null → FIRST_SHEET comes back unchanged; content near the right edge → right edge moves out to a multiple of CELL; never smaller than current
it('edgePoint lies on the box edge')
it('carried picks things by their centres')
it('viewBox grows by a share of the view')
```

- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement** the three modules. `estimateSize`: writing and cards `w` × (28 per 40 characters, at least 60); checklist `w` × (60 + 34 per item); picture, stroke, area `w × h`; link 240 × 120; timer 140 × 170; string 0 × 0.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `Add the board's pan, zoom and box maths`.

---

### Task 4: The inked map

**Files:**
- Create: `app/src/board/terrain.ts`
- Test: `app/src/board/terrain.test.ts`

**Interfaces:**
- Consumes: `CELL`, `Box` (Task 3).
- Produces:

```ts
export type Feature = 'forest' | 'mountains' | 'water' | 'open'
export interface TerrainCell { cx: number; cy: number; feature: Feature; trees: string; peaks: string; shore: string; waves: string; trails: string; rivers: string }  // SVG path data in world units, one decimal place
export function terrainCell(seed: number, cx: number, cy: number): TerrainCell   // depends on nothing but its three arguments
export function cellsIn(box: Box): { cx: number; cy: number }[]
```

- [ ] **Step 1: Write the failing tests:**

```ts
it('the same seed and cell always draw the same land')        // deep equal across two calls, and after calling other cells in between
it('different seeds draw different land')
it('every cell has something inked')                          // over cells -5..5 square: at least one of the six paths is non-empty
it('all four kinds of land turn up')                          // over 200 cells of one seed
it('no path contains NaN or Infinity')
it('a cell\'s own feature stays inside the cell')             // every number in trees, peaks, shore, waves lies within the cell's box
it('trails and rivers reach no further than the next cell')   // within the cell's box grown by CELL
it('cellsIn covers a box')                                    // {x:-10,y:-10,w:820,h:20} → four cells
```

- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.** Use an integer hash of `(seed, cx, cy, n)` for every random choice. Each cell holds one feature at an anchor point at least 120 from the cell's edges: a forest cluster (about 40% of cells), a short mountain range (25%), water with wave hatching (15%), or open ground with a few scattered trees (20%). The cell also draws a line from its anchor to the anchors of its east and south neighbours, each present 45% of the time: a river if either end is water or mountains, otherwise a dotted trail. Because only the west or north cell draws a line, the land is identical however the sheet grows. Draw the glyphs like the mockup's `terrain()` (small humped trees, hatched peaks, wavy shore).
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `Add the seeded inked map`.

---

### Task 5: The board screen at both sizes

**Files:**
- Create: `app/src/board/Board.tsx`, `Sheet.tsx`, `gestures.ts`, `Controls.tsx`, `LeafButton.tsx`, `context.ts`, `icons.tsx`, `board.css`, `tools/checks/board.cjs`
- Modify: `app/src/App.tsx`, `app/src/components/TreeView.tsx`, `app/src/index.css`, `app/src/main.tsx`, `app/package.json` (the two font packages), `tools/checks/README.md`

**Interfaces:**
- Consumes: Tasks 1 to 4.
- Produces:

```ts
// Board.tsx
export interface BoardProps {
  task: Task; tree: Tree; wizardName: string | null
  speech: { text: string; turn: number; choices?: string[] }
  thinking: boolean; fault: string | null
  onSend: (text: string) => void
  onDone: (taskId: string) => void; onDrop: (taskId: string) => void
  onBack: () => void
}
export function Board(props: BoardProps): JSX.Element
// context.ts — later tasks add fields to this; they never reach around it
export type ToolId = 'write' | 'card' | 'checklist' | 'picture' | 'link' | 'pen' | 'string' | 'timer'
export interface BoardApi {
  boardId: string; doc: Y.Doc; undo: Y.UndoManager; sizes: SizeBook
  wide: boolean
  camera: { get(): Camera; set(cam: Camera): void; fly(to: Camera, ms?: number): Promise<void> }  // fly default 450 ms
  view: { cam: Camera; w: number; h: number }      // trails the live camera; refreshed at most every 120 ms while moving and when movement ends
  toWorld(clientX: number, clientY: number): Point
  act(change: () => void): void                    // undo.stopCapturing(), then run: one undo step per call
  tool: ToolId | null; setTool(tool: ToolId | null): void
  selection: string[]; select(ids: string[], add?: boolean): void
  editing: string | null; edit(id: string | null): void
  notice(text: string): void                       // a short line to the person, shown in the quiet line at the top centre until Task 12 gives it to Taper
}
export const BoardContext: React.Context<BoardApi>
export function useBoard(): BoardApi
// gestures.ts
export function useGestures(surface: RefObject<HTMLElement>, handlers: {
  onTapPaper?(world: Point, e: PointerEvent): void
  onDoubleTapPaper?(world: Point, e: PointerEvent): void
  onMoving?(moving: boolean): void
}): void
// App.tsx
function openLeaf(taskId: string): void            // ensureBoard, save it into state, show the board
// tools/checks/board.cjs
// usage: node board.cjs <screenshot folder> [section]; exits 1 if any expectation fails
```

**What it does:**
- `App.tsx` gains `openBoard: string | null` (a task id). While set, it renders only `<Board>` inside `<main className="app in-board">`: no backdrop, HUD, stage, `Dialogue` or `InputBar`. `.app.in-board` has no max width and no padding. Back clears `openBoard` and leaves `openTree` as it was. `send()` no longer calls `setOpenTree(null)` while a board is open.
- `TreeView`'s existing sheet gains one more pill, **Open the board**, calling a new `onOpenLeaf(taskId)` prop. (Task 13 replaces the sheet.)
- `Board` opens the board with `openBoard(task.boardId, …)`, shows bare parchment until it resolves, and closes it on unmount. If `saved` is false it shows one quiet line at the top centre: "This map cannot be kept on this device just now. It will last until you close the page."
- **The paper** (`Sheet.tsx`): the night with a few faint stars beyond the sheet; the sheet at `meta.sheet` with the mockup's parchment, grain, stains, double-ruled border, two fold creases and a tea ring; the terrain cells that overlap `viewBox(view.cam, view, 0.5)` and the sheet, one `<svg>` per cell, memoised, at about a third strength.
- **Moving** (`gestures.ts`), with `touch-action: none` and `overscroll-behavior: none` on the surface:
  - Wheel pans. Ctrl or Cmd with the wheel zooms at the pointer (`factor = exp(-deltaY × 0.01)`). Safari's `gesturestart`/`gesturechange` also zoom.
  - Mouse: dragging empty paper pans; holding space pans from anywhere.
  - Touch: one finger on empty paper pans, and coasts to a stop when released at speed; two fingers zoom about their midpoint and pan with it.
  - A press that moves less than 4 px is a tap.
  - Every camera change passes through `clampToSheet`. The live camera is written straight to the world element's style; React state follows through `view`.
  - While moving, the board root has class `moving` (removed 150 ms after the last movement); on a phone `.moving` controls fade to 12%.
- **Controls** (`Controls.tsx`), in a layer above the world:
  - Wide: round back button and the leaf button (the task's name) at top left; − and + zoom and a "See it all / Back to my notes" toggle at bottom right.
  - Phone: round back button and round tick button at top left; the round toggle at bottom right. Nothing else.
  - Share and guests arrive in step 3. Step 1 shows no button that does nothing.
  - `LeafButton` opens a small paper menu: the due line if there is one ("By Thursday"), then **Done**, **Let it go**, **Not yet**. Done and Let it go call the props and close the menu; the person stays on the board. Once the task is closed the button reads "Finished" or "Let go" and offers nothing. The button carries `data-task={task.id}`.
  - "See it all" flies to `fit(meta.sheet)`; "Back to my notes" flies to `fit(bounds of things)`, or to the origin at zoom 1 when the board is empty.
- **Remembering:** after every change, `growSheet(doc, sheetFor(content, sheet))` and a debounced (400 ms) `writeSummary(progress)`. When movement ends, `writeSummary({ camera })`. On opening, the saved camera is restored; a first opening uses "Back to my notes".
- Fonts: `main.tsx` imports `@fontsource/im-fell-english-sc/latin-400.css` and `@fontsource/caveat/latin-500.css`.

- [ ] **Step 1: Write the check first.** `board.cjs` has a helper that seeds `localStorage` once per browser context with a ready camp (wizard "Bill", tree "School", open tasks "Study for the quiz" with due "Thursday", a note and `said`, and "Email the registrar"; one dropped task "Old essay"), then opens the tree. Each section runs twice: `{ width: 1440, height: 900 }` and `{ width: 390, height: 844, hasTouch: true, isMobile: true }`. Section `open` expects:
  - no page errors and no request to any host but `localhost`;
  - `.board` fills the viewport exactly, and `document.documentElement.scrollWidth === innerWidth`;
  - `document.fonts.check('16px "IM Fell English SC"')` and `…'16px Caveat'` are true;
  - wide: a wheel event moves the world's transform; Ctrl+wheel changes its scale while the world point under the pointer stays within 1 px;
  - phone: a one-finger drag moves the transform; a two-finger pinch (through `Input.dispatchTouchEvent`) changes the scale; control opacity is below 0.3 during the drag and back to 1 after;
  - phone: the controls' boxes cover no more than 64 px at the top and 64 px at the bottom of the screen, beyond the safe areas;
  - "See it all" puts the whole sheet inside the viewport; the toggle then returns;
  - Done from the leaf button sets the task to `done` in saved state, embers rise by 10, and `.board` is still showing;
  - after a reload and reopening, the world transform equals what it was;
  - with saving blocked (an init script that makes `indexedDB.open` throw), the board still opens, shows the "cannot be kept" line, and raises no page error;
  - Back shows the tree.
  Screenshots: `wide-open`, `wide-far`, `phone-open`, `phone-far`.
- [ ] **Step 2: Run** `npm run build`, start `npx vite preview --port 4173 --strictPort` in the background, run `node tools/checks/board.cjs <folder> open`. Expected: FAIL at the first click on "Open the board".
- [ ] **Step 3: Implement** everything under "What it does".
- [ ] **Step 4: Run** `npm test`, `npm run build`, then the check. Expected: all expectations pass at both sizes. Confirm `app/dist/assets/` holds no font files.
- [ ] **Step 5: Look at the four screenshots** beside the mockup. The paper must not look blank, the phone must feel open, and nothing must look like a stock whiteboard. Fix what does not match and re-run.
- [ ] **Step 6: Run the four older checks** (`walkthrough`, `features`, `capture`, `motion`). Expected: unchanged results.
- [ ] **Step 7: Commit** `Open a leaf's board: parchment, map, pan and zoom at both sizes`.

---

### Task 6: Writing, cards and checklists

**Files:**
- Create: `app/src/board/things/ThingView.tsx`, `things/Writing.tsx`, `things/Card.tsx`, `things/Checklist.tsx`, `app/src/board/TextField.tsx`, `Tools.tsx`, `seed.ts`
- Test: `app/src/board/seed.test.ts`
- Modify: `Board.tsx`, `context.ts`, `icons.tsx`, `board.css`, `tools/checks/board.cjs`

**Interfaces:**
- Consumes: `BoardApi`, `addThing`, `setText`, checklist functions, `keepInView`, `SizeBook`.
- Produces:

```ts
// seed.ts
export function seedBoard(doc: Y.Doc, task: { title: string; note?: string; said?: string }): void  // once per board; origin 'seed' so it is not an undo step
// ThingView.tsx — the wrapper every kind is drawn inside
export const ThingView: React.MemoExoticComponent<(props: { thing: Thing; selected: boolean; editing: boolean; lifted?: boolean; offset?: Point }) => JSX.Element>
// renders <div class="thing {kind}" data-thing={id}> placed by translate/rotate/scale; reports its measured size to sizes
// TextField.tsx
export function TextField(props: { value: string; onChange(next: string): void; placeholder?: string; autoFocus?: boolean; onEnter?(): void; onBackspaceEmpty?(): void; className?: string }): JSX.Element  // an auto-growing textarea; onChange gets the whole new text
// context.ts additions
draft: { id: string; kind: 'writing' | 'link'; at: Point } | null
startDraft(kind: 'writing' | 'link', at: Point): void   // a caret on the paper; it becomes a thing (with the draft's id) at the first character typed, and leaves nothing behind if left empty
place(thing: NewThing, at?: Point): string               // adds it, selects it, starts editing; with no `at`, the middle of the view, stepped 24 px at a time off anything already centred there
```

**What it does:**
- **Tools.** Wide: a column on the left edge. Phone: a round + at bottom right, above the toggle, that fans the tools out and closes on choosing or tapping away. This task adds **Write**, **Card** and **Checklist**; later tasks add the rest in the spec's order. On wide, choosing a tool arms it and the next click on the paper places the thing there; Escape or choosing it again drops it. On a phone, choosing a tool places the thing in the middle of what is on screen.
- **Writing on the paper.** Double-click or double-tap empty paper to start writing there. On a wide screen, pressing a letter key with nothing selected and no field focused starts writing at the pointer. Caveat, 28 px, sepia, no box, wraps at `w` (420 to start).
- **Card.** The mockup's pinned paper: `#f7e9c6`, 1.5 px sepia edge, hard offset shadow, rust pin, EB Garamond 20 px, `w` 240, a turn chosen at random between −2.5° and 2.5°.
- **Checklist.** A card with a title line and tick-box lines. Enter adds a line below. Backspace in an empty line removes it and moves up. Ticking calls `setItemDone`. A ticked line gets a soft strike and stays readable. A new checklist starts with one empty line and the caret in the title.
- **Editing.** Double-click, or tap a thing that is already selected, to edit. Escape or a tap elsewhere stops. A thing stands straight while it is being edited. `TextField.onChange` calls `setText`/`setItemText`.
- **The phone keyboard.** While something is being edited, on `visualViewport` `resize` and `scroll` the camera is set to `keepInView(cam, box of the thing, the visible rectangle)`, and the page itself is held at scroll 0.
- **Only what is near.** `Board` renders the things whose `boxOf` meets `viewBox(view.cam, view, 0.5)`, plus anything selected or being edited.
- **First opening.** `seedBoard` puts the task's `note` on a card at (0, 0) and, when `said` differs from the title, the original words on a gold card at (280, 30), then `markSeeded`. Nothing the old sheet showed is lost when Task 13 removes it.

- [ ] **Step 1: Write the failing unit tests** in `seed.test.ts`:

```ts
it('puts the note and the original words on cards')   // task with both → two cards, texts equal the note and the said text, second is gold
it('skips the words when they are just the title')
it('seeds once')                                      // fall both cards, call seedBoard again → still nothing standing
it('is not an undo step')                             // createUndo before seeding → undo.undoStack.length === 0 after
```

- [ ] **Step 2: Add section `write` to `board.cjs`,** at both sizes:
  - a new board for "Study for the quiz" already shows a card holding the task's note;
  - double-click (double-tap) empty paper, type "professor said focus on chapter 3": a `.thing.writing` with that text exists; doing the same and typing nothing leaves no new thing;
  - Card tool: a `.thing.card` appears (wide: where clicked; phone: mid-screen) with the caret in it;
  - Checklist tool: title "Chapters", three lines via Enter, tick two;
  - type `<b>bold</b><img src=x onerror=alert(1)>` into a card: `.thing b, .thing img` matches nothing and the card's text is exactly what was typed;
  - paste 20,000 characters into a writing: no sideways page scroll, and the thing is no wider than its `w` on screen;
  - reload and reopen: every thing is within 1 px of where it was, the ticks are kept, and `prodty.boards.v1` holds `done: 2, total: 3` for this board;
  - phone: with a thing being edited, shrinking `visualViewport` (emulated by resizing the viewport to 390×480) leaves the thing's box fully inside the viewport.
  Screenshots: `wide-write`, `phone-write`, `phone-fan-open`.
- [ ] **Step 3: Run** `npm test` and the check. Expected: FAIL.
- [ ] **Step 4: Implement.**
- [ ] **Step 5: Run** `npm test`, `npm run build`, sections `open` and `write`. Expected: PASS at both sizes. Look at the screenshots: writing must read clearly over the map.
- [ ] **Step 6: Commit** `Write on the paper, pin cards and checklists`.

---

### Task 7: Select, move, resize, turn, layer, remove, undo

**Files:**
- Create: `app/src/board/Selection.tsx`, `drag.ts`, `keys.ts`, `FallenTray.tsx`
- Test: `app/src/board/drag.test.ts`
- Modify: `Board.tsx`, `gestures.ts`, `things/ThingView.tsx`, `Tools.tsx`, `board.css`, `tools/checks/board.cjs`

**Interfaces:**
- Consumes: `patchThings`, `raise`, `fallThings`, `pickUp`, `BoardApi`.
- Produces:

```ts
// drag.ts
export function scaleFromCorner(box: Box, corner: 'nw' | 'ne' | 'sw' | 'se', pointer: Point, scale: number): { x: number; y: number; scale: number }  // the opposite corner stays put; scale never below 0.2
export function widthFromSide(box: Box, side: 'w' | 'e', pointer: Point, scale: number): { x: number; w: number }  // w never below 80
export function turnTo(centre: Point, pointer: Point, snap: boolean): number   // degrees, 0 with the handle straight up; snap rounds to 15
export function inMarquee(marquee: Box, things: { id: string; box: Box }[]): string[]   // every thing the marquee touches
// keys.ts
export function useBoardKeys(api: BoardApi): void
```

**What it does:**
- **Selecting.** Click or tap a thing to select it; tap empty paper to clear. Wide: Shift+click adds or removes; Shift+drag on empty paper draws a marquee; Ctrl/Cmd+A selects everything standing. Phone: the selection bar has "Select more", which makes taps add or remove.
- **Moving.** Mouse: drag a thing (it becomes the selection if it was not in it). Touch: a 350 ms press picks a thing up; a thing already selected moves at once; a plain one-finger drag that starts on an unselected thing pans the paper. While dragged, things are moved by a local offset only; on release one `act(() => patchThings(...))` writes them. A dragged thing lifts (scale 1.03, 1.5° lean, deeper shadow) and settles in 180 ms.
- **Handles and bar** are drawn in the controls layer from `toScreen`, at a fixed size (24 px drawn, 44 px to touch): four corners (scale), two sides for text kinds (wrap width), a turn handle above (free; Shift snaps to 15°). The bar floats above the selection, or below when there is no room, kept inside the screen: four colour dots, to front, to back, Remove. On a phone it also has Select more.
- **Removing** calls `fallThings`. The tool column's foot (wide) and the top of the fan (phone) hold Undo, Redo and, only when anything has fallen, the **fallen tray** button. The tray lists fallen things (kind, first words, who and when) each with **Pick up**, which returns it to where it was.
- **Keys** (wide, `useBoardKeys`): Delete/Backspace remove; Ctrl/Cmd+Z undo; Ctrl/Cmd+Shift+Z and Ctrl+Y redo; Ctrl/Cmd+A; Escape drops the tool, then stops editing, then clears the selection; arrows nudge by 1, with Shift by 10. While a field has the caret only Escape and undo/redo act on the board.

- [ ] **Step 1: Write the failing unit tests** in `drag.test.ts`:

```ts
it('scaling from a corner keeps the opposite corner still')
it('scale stops at 0.2')
it('widening from the west side moves x and keeps the east edge')
it('width stops at 80')
it('turnTo is 0 straight up, 90 to the right, and snaps to 15 when asked')
it('the marquee takes whatever it touches and nothing else')
```

- [ ] **Step 2: Add section `arrange` to `board.cjs`,** at both sizes:
  - dragging a card by (120, 80) screen px moves its world position by that ÷ zoom (touch: after a 350 ms press);
  - touch: a quick drag starting on an unselected card moves the camera and leaves the card's world position alone;
  - corner handle changes `scale`; side handle changes `w`; turn handle changes `turn`; the gold dot sets gold; to back puts it under an overlapping card;
  - Remove: the thing is gone from the paper, the tray button appears, Pick up brings it back to the same place;
  - Undo steps back through each of those one at a time; Redo steps forward;
  - wide: marquee over two cards selects both; dragging moves both; one Ctrl+Z returns both; Delete removes; arrows nudge; with the caret in a card, Backspace and Ctrl+A affect the text only;
  - phone: Select more, tap a second card, drag: both move.
  Screenshots: `wide-selected`, `phone-selected`, `wide-tray`.
- [ ] **Step 3: Run** `npm test` and the check. Expected: FAIL.
- [ ] **Step 4: Implement.**
- [ ] **Step 5: Run** `npm test`, `npm run build`, sections `open`, `write`, `arrange`. Expected: PASS. Look at the screenshots: handles and bar must look like ink and paper, and must not crowd the phone.
- [ ] **Step 6: Commit** `Select, move, resize, turn, layer, remove and undo on the board`.

---

### Task 8: Pictures, links and paste

**Files:**
- Create: `app/src/board/link.ts`, `paste.ts`, `things/Picture.tsx`, `things/LinkCard.tsx`
- Test: `app/src/board/link.test.ts`, `app/src/board/paste.test.ts`
- Modify: `Board.tsx`, `Tools.tsx`, `board.css`, `tools/checks/board.cjs`

**Interfaces:**
- Consumes: `preparePicture`, `savePicture`, `pictureUrl`, `PictureError`, `place`, `startDraft`, `notice`.
- Produces:

```ts
// link.ts
export function parseLink(text: string): URL | null   // the whole trimmed text is one http or https address, or starts with "www." (https is added); anything else is null
// paste.ts
export type Pasted = { kind: 'pictures'; files: Blob[] } | { kind: 'link'; url: URL } | { kind: 'text'; text: string } | null
export function readPaste(data: { files: File[]; text: string }): Pasted   // picture files win; then a lone link; then text; else null
// context.ts addition
addPictures(files: Blob[], at?: Point): Promise<void>   // prepares, stores and places each, stepping 24 px; says a line through notice() for any it refuses
```

**What it does:**
- **Paste** (one `paste` listener on the board root):
  - Pictures always go onto the board, wherever the caret is.
  - With no field focused, a lone link becomes a link card and other text becomes writing, at the pointer (wide) or mid-screen (phone).
  - With the caret in a note, text and links go into that note as text.
  - *This narrows the spec's "pasting text into the line puts it on the board": text pasted into a field stays in that field, because pasting into a box and seeing nothing arrive there reads as broken. Task 12 applies the same rule to Taper's line, where pictures and a lone link still go to the board.*
- **Drop:** image files dropped on the paper land where they are dropped.
- **Picture tool:** opens a hidden `<input type="file" accept="image/*" multiple>`, which on a phone offers the camera and the photo library.
- **Picture thing:** a pinned photo in a card-paper frame, 320 wide to start with its own proportions, and a caption line in Caveat. A missing picture shows the frame with "This picture is not on this device."
- **Refusals,** said through `notice`:
  - not a picture: "That is not a picture I can pin. Try a photo or a screenshot."
  - cannot be read: "I could not make that picture out. Try saving it as a photo first."
  - could not be stored: "I could not keep that picture on this device."
- **Link card:** the site's name in IM Fell English SC, the full address (wrapping anywhere), an optional label, and an **Open** pill that is `<a target="_blank" rel="noopener noreferrer">` whose `href` only ever comes from `parseLink(...).href`. No preview is fetched in step 1.
- **Link tool:** starts a link draft, a one-line field reading "Paste or type a link". Enter with a real link makes the card; otherwise the field stays with "That does not look like a link yet."

- [ ] **Step 1: Write the failing unit tests:**

```ts
// link.test.ts
it.each([['https://example.com/a?b=1', 'https://example.com/a?b=1'], ['  http://example.com  ', 'http://example.com/'], ['www.example.com', 'https://www.example.com/']])('accepts %s')
it.each(['javascript:alert(1)', 'data:text/html,<b>x</b>', 'file:///etc/passwd', 'hello world', 'notes.txt', 'https://a.com and more', ''])('refuses %s')
// paste.test.ts
it('picture files win over text')
it('a file that is not a picture is ignored in favour of the text')
it('a lone link is a link')
it('a link inside a sentence is text')
it('nothing useful is null')
```

- [ ] **Step 2: Add section `paste` to `board.cjs`.** Pastes are made by dispatching a `ClipboardEvent` carrying a `DataTransfer` built in the page.
  - a pasted PNG appears as `.thing.picture`, and after reload its `<img>` has `naturalWidth > 0`;
  - a pasted 3000×2000 picture is stored no larger than 1600 on its long side;
  - a text file renamed `.png` adds nothing, raises no page error, and shows the "could not make that picture out" line;
  - a pasted `https://example.com/page` becomes `.thing.link` whose anchor has that exact `href` and `rel="noopener noreferrer"`;
  - a pasted `javascript:alert(1)` becomes writing, and no anchor on the board has an `href` starting with `javascript`;
  - pasted plain text becomes writing; pasted with the caret in a card it joins the card's text and adds no thing;
  - wide: a dropped file lands within 20 px of the drop point;
  - phone: the Picture tool with `setInputFiles` adds a picture mid-screen;
  - the Link tool with "not a link" shows the hint and adds nothing.
  Screenshots: `wide-pictures`, `phone-pictures`.
- [ ] **Step 3: Run** `npm test` and the check. Expected: FAIL.
- [ ] **Step 4: Implement.**
- [ ] **Step 5: Run** `npm test`, `npm run build`, all sections so far. Expected: PASS. Look at the screenshots.
- [ ] **Step 6: Commit** `Paste, drop and pick pictures; link cards`.

---

### Task 9: Pen, string and named areas

**Files:**
- Create: `app/src/board/ink.ts`, `things/Stroke.tsx`, `things/StringLine.tsx`, `things/Area.tsx`
- Test: `app/src/board/ink.test.ts`
- Modify: `Board.tsx`, `gestures.ts`, `Tools.tsx`, `Selection.tsx`, `board.css`, `tools/checks/board.cjs`, `app/package.json` (`perfect-freehand`)

**Interfaces:**
- Consumes: `edgePoint`, `carried`, `bounds`, `addThing`, `patchThings`.
- Produces:

```ts
// ink.ts
export const PEN = { size: 5, thinning: 0.55, smoothing: 0.5, streamline: 0.45 }
export function thin(points: number[], minGap: number): number[]         // drops triples closer than minGap to the one kept before; always keeps the first and last
export function strokePath(points: number[], realPressure: boolean): string   // closed SVG path from perfect-freehand's outline
export function strokeBox(points: number[]): Box
export function stringPath(a: Point, b: Point): string                   // a gentle curve: control point 8% of the length off to one side
export function loopPath(box: Box, wobbleSeed: number): string           // a slightly uneven closed loop around a box; same seed, same loop
```

**What it does:**
- **Pen** stays armed until dropped. Drag to draw. With the pen armed on touch, one finger draws and two fingers still pan and zoom; a second finger landing within 150 ms cancels the stroke just begun. Pressure is used when `pointerType` is `pen`. On release the points are thinned (1.5 screen px), made relative to their box, and added as one thing. A tap makes a dot. A stroke is selected by clicking its ink, and moves, scales, turns and recolours like anything else.
- **String** is armed for one use. Drag from a start to an end. Each end fastens to the topmost card, writing, checklist, picture, link or timer under it, or stays a free point. Drawn as a dashed sepia curve (2 px, dashes 8 6) between `edgePoint`s, so it follows when either thing moves, including mid-drag. A string whose fastened thing has fallen is not drawn; it returns when the thing is picked up. A selected string shows its free ends as handles.
- **Named area.** With one or more things selected, the selection bar offers **Name this area**. It adds an area around their bounds plus 48, with the caret in its name. Drawn as `loopPath` in dashed ink with the name in IM Fell English SC, widely spaced, sized to the loop (28 to 120 px), at about 45% strength. Areas always lie under every other thing. Only the name and the loop line can be pressed; the inside behaves as empty paper. Dragging an area carries the things whose centres are inside it when the drag begins. Its width and height resize freely. When the zoom is under 0.4, tapping an area's name flies to fit it.

- [ ] **Step 1: Write the failing unit tests** in `ink.test.ts`:

```ts
it('thin keeps the first and last points and drops crowded ones')
it('strokePath is a closed path of finite numbers')      // starts with 'M', ends with 'Z', no NaN
it('a single point still makes a path')                  // a dot
it('strokeBox bounds every point')
it('stringPath starts at a and ends at b')
it('loopPath is the same for the same seed and encloses the box')
```

- [ ] **Step 2: Add section `ink` to `board.cjs`,** at both sizes:
  - a pen drag adds `.thing.stroke path`; it survives a reload; one undo removes it;
  - phone: with the pen armed, a pinch still changes the zoom and adds no stroke;
  - a string dragged from one card to another has its ends within 6 px of the cards' edges; moving a card moves that end; removing the card hides the string and picking it up restores it;
  - Name this area on two selected cards letters the typed name on the paper; dragging the area moves both cards by the same amount; pressing inside the loop on empty paper pans.
  Screenshots: `wide-ink`, `phone-ink`.
- [ ] **Step 3: Run** `npm test` and the check. Expected: FAIL.
- [ ] **Step 4: Implement.**
- [ ] **Step 5: Run** `npm test`, `npm run build`, all sections. Expected: PASS. Look at the screenshots: ink must look like a pen on paper, and an area name like lettering on a map.
- [ ] **Step 6: Commit** `Pen, string and named areas`.

---

### Task 10: The kettle timer

**Files:**
- Create: `app/src/board/timer.ts`, `things/Timer.tsx`
- Test: `app/src/board/timer.test.ts`
- Modify: `Tools.tsx`, `icons.tsx`, `board.css`, `tools/checks/board.cjs`

**Interfaces:**
- Consumes: `setTimer`, `chime` from `app/src/lib/sound.ts`.
- Produces:

```ts
export const PRESETS = [5, 15, 25, 45]
export const MIN_MINUTES = 1
export const MAX_MINUTES = 180
export function remaining(endsAt: number | null, now: number): number | null   // ms, never below 0; null when not set going
export function boiled(endsAt: number | null, now: number): boolean
export function label(ms: number): string                                       // '12:40', '0:05', '1:05:00'
export function clampMinutes(n: number): number
```

**What it does:** The Timer tool places a kettle set to 25 minutes, not yet going. The kettle is drawn in code as flat ink, so no new art or credits are needed. Pressing it opens a small paper setter: the four presets, − and + in one-minute steps, **Start**. While going, the time left is lettered under it and counts down each second, with **Stop** returning it to its setter. When it boils, steam rises (animated wisps; still under reduced motion), the label reads "Boiled", and `chime()` plays once if the board is open at that moment. Pressing a boiled kettle returns it to its setter. A kettle that boiled while the board was closed is simply steaming on return: no sound, and nothing said about how long ago. It pays nothing.

- [ ] **Step 1: Write the failing unit tests:**

```ts
it('remaining is null until started, and never negative')   // (null, t) → null; (t - 5000, t) → 0
it('boiled once the time has passed')
it.each([[760000, '12:40'], [5000, '0:05'], [3900000, '1:05:00'], [0, '0:00']])('label(%i) is %s')
it('clampMinutes keeps to 1..180 and whole minutes')
```

- [ ] **Step 2: Add section `timer` to `board.cjs`** using Playwright's clock (`page.clock.install()`), at both sizes: place a kettle, set 1 minute with −/+ and presets, Start; after `fastForward(30000)` the label reads `0:30`; a reload while going shows a time consistent with the clock; after the minute the thing has class `boiled`; pressing it returns the setter; embers in saved state are unchanged throughout. Screenshots: `wide-kettle`, `phone-kettle-boiled`.
- [ ] **Step 3: Run** `npm test` and the check. Expected: FAIL.
- [ ] **Step 4: Implement.**
- [ ] **Step 5: Run** `npm test`, `npm run build`, all sections. Expected: PASS. Look at the screenshots.
- [ ] **Step 6: Commit** `A kettle you can set to any length`.

---

### Task 11: Finding your way, and tidying

**Files:**
- Create: `app/src/board/tidy.ts`, `MiniMap.tsx`
- Test: `app/src/board/tidy.test.ts`
- Modify: `Controls.tsx`, `Selection.tsx`, `Tools.tsx`, `board.css`, `tools/checks/board.cjs`

**Interfaces:**
- Consumes: `fit`, `bounds`, `camera.fly`, `patchThings`, `act`.
- Produces:

```ts
export function tidy(things: { id: string; box: Box }[], gap?: number): Record<string, Point>   // new top-left for each; default gap 32
```

**What it does:**
- **Tidy** only ever runs when asked. With two or more things selected the bar offers **Tidy**; the tool column's foot and the fan offer **Tidy up** for the whole board. It arranges cards, writing, checklists, pictures, links and kettles; ink, string and areas stay put. Things are read top to bottom then left to right, grouped into rows by overlapping heights, laid left to right with the gap, rows stacked with the gap, and the group's top-left corner stays where it was. One `act`, so one undo puts everything back.
- **Small map** (wide only, bottom right, 180×140, above the zoom buttons): the sheet's outline, each thing as a small mark in its colour, and the view's rectangle. Pressing or dragging on it moves the view there. Its corner holds a compass rose that flies "back to my notes". Area names are listed above it; pressing one flies to fit that area.
- **Phone** has no small map: the round toggle and tapping area names when zoomed out do the same jobs.

- [ ] **Step 1: Write the failing unit tests:**

```ts
it('nothing overlaps afterwards')                 // 12 random overlapping boxes → no pair intersects
it('keeps reading order')                         // sorted by row then x, ids come out in the same order as before
it('keeps the group\'s top-left corner')
it('tidying twice changes nothing more')
it('one thing alone does not move')
```

- [ ] **Step 2: Add section `map` to `board.cjs`:** both sizes: pile five cards on each other, Tidy up, no two card boxes overlap, one undo returns every card to its exact place. Wide: pressing the small map's far corner moves the camera toward it; pressing an area's name puts that area inside the viewport; the compass returns to the notes. Phone: zoomed out below 0.4, tapping an area name flies to it. Screenshots: `wide-map`, `wide-tidied`, `phone-tidied`.
- [ ] **Step 3: Run** `npm test` and the check. Expected: FAIL.
- [ ] **Step 4: Implement.**
- [ ] **Step 5: Run** `npm test`, `npm run build`, all sections. Expected: PASS. Look at the screenshots.
- [ ] **Step 6: Commit** `Small map, compass and tidy-up`.

---

### Task 12: Taper on the board

**Files:**
- Create: `app/src/board/BoardTaper.tsx`, `TaperScrap.tsx`, `TaperLine.tsx`, `app/src/lib/typed.ts`
- Modify: `app/src/components/Dialogue.tsx` (use the shared hook; behaviour unchanged), `Board.tsx`, `LeafButton.tsx`, `Controls.tsx`, `board.css`, `tools/checks/board.cjs`

**Interfaces:**
- Consumes: `BoardProps.speech/thinking/fault/onSend/onDone`, `notice`, `camera`, `readPaste`, `addPictures`, `place`, `flyEmber` (unchanged: it flies from `[data-task]` to `.lantern-target` inside `.app`).
- Produces:

```ts
// lib/typed.ts
export function useTypedLine(text: string, turn: number, onTyping?: (typing: boolean) => void): { shown: number; finished: boolean; skip(): void }   // 26 ms a letter with blips, exactly as Dialogue does now
// context.ts addition
taper: { comeIntoView(): Promise<void> }
```

**What it does:**
- **He stands on the board** (`art/taper-idle.webp`, 200 world px tall, above every thing, never catching a press), with `.lantern-target` at left 60%, top 17% of his sprite as in the tree view. Two flat, hard-edged pools of lighter paper (radii 150 and 240, the mockup's colours) lie around his lantern, above the map and under the things.
- **Where he stands.** At first, 140 to the left of the notes' left edge, or at (−180, 120) on an empty board. After the person adds or finishes editing a thing more than 700 from him or off screen, he glides to 60 left of it (right of it at the sheet's edge) in 700 ms with two small bobs. `comeIntoView()` glides him to the left-middle of the view, clear of the controls, if any of him is off screen, and resolves when he arrives.
- **Done** in the leaf button now runs `await taper.comeIntoView()` and then `onDone(task.id)`, so the ember flies from the leaf button to his lantern on the board. When it lands the leaf button gains a blossom (`art/blossom.webp`).
- **His words** (`TaperScrap`) appear on a paper scrap beside his lantern, flipped to his other side near the view's edge, typed with `useTypedLine`. The scrap fades after 8 s plus 60 ms per letter, and stays while there are choices, which show as pills on it and call `onSend`. Thinking shows `. . .`. When he is off screen or the zoom is under 0.5, the same scrap shows at fixed size just above his line, and pressing it flies to him. `notice()` lines are shown the same way.
- **His line** (`TaperLine`): one slim field, "Tell Bill…". Wide: bottom centre, at most 520 px. Phone: bottom left of the two round buttons, inside the safe area. Enter sends through `onSend`. It grows to three lines at most and is disabled while he thinks. A picture or a lone link pasted into it goes to the board; other text stays in the line. `fault`, when set, shows as the app's existing quiet line above it.
- He does not know about the board yet; the line behaves exactly as the camp's does.

- [ ] **Step 1: Add section `taper` to `board.cjs`,** at both sizes:
  - he is inside the first view of a seeded board;
  - pan 3000 px away, add a card: within 1.5 s his box is within 400 px of the card;
  - send "hello" through his line (the stand-in answers): the scrap ends up showing the whole reply;
  - move him off screen and send again: the scrap shows above the line; pressing it brings his box inside the viewport;
  - Done: a `.flying-ember` appears, embers rise by 10 only after it lands, `.board` is still showing, the leaf button shows the blossom and reads "Finished";
  - with a simulated Claude reply that adds a task (the `window.claude` pattern from `capture.cjs`), the board stays open;
  - a picture pasted with the caret in his line lands on the board, and pasted text stays in the line;
  - phone: his line plus the round buttons cover no more than 64 px of height at the bottom.
  Screenshots: `wide-taper`, `phone-taper`, `phone-taper-offscreen`.
- [ ] **Step 2: Run** the check. Expected: FAIL.
- [ ] **Step 3: Implement.** Move the typing loop out of `Dialogue.tsx` into `useTypedLine` first and confirm `walkthrough.cjs` is unchanged before building on it.
- [ ] **Step 4: Run** `npm test`, `npm run build`, all sections, and the four older checks. Expected: PASS. Look at the screenshots: he must look at home on the map, and the phone must still feel open.
- [ ] **Step 5: Commit** `Taper stands on the board, speaks on a scrap and takes the ember there`.

---

### Task 13: The tree: open by leaf, progress, old boards

**Files:**
- Modify: `app/src/components/TreeView.tsx`, `app/src/App.tsx`, `app/src/index.css` (remove the `.sheet*` rules; add `.tag-progress`, `.old-boards`), `tools/checks/board.cjs`, `tools/checks/walkthrough.cjs`, `tools/checks/features.cjs`, `tools/checks/capture.cjs`

**Interfaces:**
- Consumes: `openLeaf`, `readSummary`, `closedTasks`.
- Produces: `TreeView` props become `{ tree, tasks, closed: Task[], onBack, onOpenLeaf(taskId: string) }`. `onDone` and `onDrop` leave `TreeView`; finishing now happens on the board.

**What it does:**
- Tapping a leaf's tag opens its board. The sheet and its styles are removed. Tags in the "more on this tree" list do the same, and so does tapping a blossom.
- A tag shows the title, the due words, and the board's progress as "2 of 4" when its checklists have any lines.
- Under the tree, when anything has been closed, a quiet `<details>` titled **Finished and let go** lists those tasks, most recent first, each with a small blossom or fallen-leaf mark and its title. Pressing one opens its board. No dates and no counts.
- The three older checks finish a task through the board now (leaf, leaf button, Done) and keep every expectation they had. `capture.cjs` reads the note and the original words from the board's seeded cards.

- [ ] **Step 1: Add section `tree` to `board.cjs`,** at both sizes: tick 2 of 4 on a board, go back, the leaf's tag contains "2 of 4"; press Done on a board, go back, that leaf is a blossom; "Finished and let go" lists "Old essay"; pressing it opens a board whose leaf button reads "Let go" and whose things can still be edited; there is no `.sheet` anywhere. Screenshots: `wide-tree`, `phone-tree`, `phone-tree-old-boards`.
- [ ] **Step 2: Run** the check. Expected: FAIL.
- [ ] **Step 3: Implement,** then update the three older checks.
- [ ] **Step 4: Run** `npm test`, `npm run build`, `npm run lint`, every section of `board.cjs`, and the four older checks. Expected: PASS.
- [ ] **Step 5: Commit** `Leaves open their boards and show checklist progress`.

---

### Task 14: Heavy boards, the full run, the notes and the preview

**Files:**
- Modify: `app/src/board/Board.tsx` (check hook), `tools/checks/board.cjs`, `tools/checks/README.md`, `app/README.md`, `docs/handoff.md`, `docs/plan.md`

**Interfaces:**
- Produces: when `localStorage['prodty.check'] === '1'`, `Board` sets `window.__board = { doc, addThing, patchThings }` for the checks. It is never set otherwise.

- [ ] **Step 1: Add section `heavy` to `board.cjs`.** Through `window.__board`, fill a board with 500 things spread over the sheet (300 cards and writings, 100 checklists, 50 strokes, 50 pictures sharing one small stored picture). With the processor slowed four times (`Emulation.setCPUThrottlingRate`) to stand in for a mid-range phone, at both sizes expect:
  - from pressing the leaf to the first thing painted: under 1000 ms;
  - while panning for two seconds: median frame 20 ms or less and 95th percentile 34 ms or less, measured with `requestAnimationFrame`;
  - at zoom 1, fewer than 200 `.thing` elements are in the page.
- [ ] **Step 2: Run it.** If it fails, fix the cause (usually something re-rendering on every camera frame, or `will-change` left on) and re-run until it passes.
- [ ] **Step 3: Run everything:** `npm test`, `npm run lint`, `npm run build`, every section of `board.cjs`, and the four older checks. Expected: all pass, no page errors.
- [ ] **Step 4: Look at every screenshot** at both sizes beside the mockup, against the spec's "what would make it a failure" list. Fix and re-run.
- [ ] **Step 5: Update the notes.**
  - `app/README.md`: a "The board" section, the new folder in the table, `npm test`.
  - `tools/checks/README.md`: the `board.cjs` row and its sections.
  - `docs/handoff.md`: board step 1 is built and how it was checked; the order the owner chose (AI work next, then board step 2, then step 3); boards are saved in this browser only until step 2; and correct the key's name on the "Confirm the key is present" line to `PRODTY_CLAUDE_KEY`.
  - `docs/plan.md`: one line pointing to the board's design.
- [ ] **Step 6: Commit** `Check heavy boards and write up board step 1`, and push.
- [ ] **Step 7: Republish the hosted preview** by the steps in `docs/handoff.md`. Then ask the owner to try pasting a picture there on their laptop and their phone. If pictures cannot be pasted inside the preview page, stop and tell the owner: the spec's answer is to move the app to a free static site on Render during step 1, which needs them to create the account.
