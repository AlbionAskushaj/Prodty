# Prodty app

The web app. Stage 1 of `docs/plan.md`.

## Run it

```bash
npm install
```

```bash
npm run dev
```

Open the address it prints. Add `?reset` to the address to start over from the opening (the cold lantern), or `#opening` to watch it again over the camp you have, changing nothing.

To try it on a phone on the same Wi-Fi:

```bash
npm run dev -- --host
```

## Where things are

| Path | What it holds |
|---|---|
| `src/App.tsx` | The screen: forest or one tree, Taper's speech, the input bar |
| `src/brain/` | The shell around Taper's thinking. `standin.ts` is the rule-based stand-in |
| `src/state/store.ts` | Saved state, the rules for what a change is worth, and the history log |
| `src/components/` | The forest, a tree up close, the speech box, the input bar |
| `src/board/` | A leaf's board: the endless parchment, everything on it, and how it is saved. See "The board" below |
| `src/lib/sound.ts` | Text blips, the bloom chime, the music |
| `src/data/art.json` | Sprite sizes and leaf positions, written by `tools/prepare_art.py` |
| `public/art/` | Sprites, written by `tools/prepare_art.py` from `assets/art/stage1/` |

## The board

Tapping a leaf opens its board: an endless sheet of parchment where you can write, pin cards, checklists, pictures and links, draw, tie string between things, name areas and set a timer. The wizard stands on it and talks as he does at camp. The design is `docs/superpowers/specs/2026-12-17-leaf-board-design.md`.

- Each board is one shared document (Yjs). Every change goes through `src/board/doc.ts`; the screen only reads a snapshot of it.
- The document is kept in this browser (IndexedDB, through `y-indexeddb`). Pictures are shrunk and kept in a second store. A small summary (checklist progress, where you were looking) sits in `localStorage` so the tree never has to open a board.
- Nothing leaves the device, and a removed thing is only marked as fallen. Only `?reset` clears boards.
- Things off screen are not drawn. The paper moves by one transform, and the controls sit on top and never scale.
- For the browser checks only: with `localStorage['prodty.check']` set to `1`, the open board's document and its `addThing` and `patchThings` are reachable as `window.__board`. It is never set otherwise.

## Tests

```bash
npm test
```

Runs the unit tests (the board's document, storage, pictures, pan and zoom maths, tidying and so on). The browser checks are in `tools/checks/`.

## Art

After adding or changing a cut-out in `assets/art/stage1/`, from the repository root:

```bash
python3 tools/prepare_art.py
```
