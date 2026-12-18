# Browser checks

Scripts that drive the built app in a headless browser and save screenshots. They are how the app was checked during the first session.

Build and serve the app first, from `app/`:

```bash
npm run build
```

```bash
npx vite preview --port 4173 --strictPort
```

Then run a check from this folder, giving it a folder for screenshots:

```bash
node walkthrough.cjs /path/to/shots
```

| Script | What it checks |
|---|---|
| `walkthrough.cjs` | The whole first-use flow at phone size with the stand-in, then at desktop size with a simulated Claude reply. Reports errors, sideways scrolling and whether the font loaded |
| `features.cjs` | The flying ember (count waits until it lands), his poses, travellers, constellations, sound files loading. The count is watched mid-flight in the camp scenario (told at camp) and on return from a board by board-taper's "+10" line; on the board itself it is not drawn |
| `capture.cjs` | That a task keeps its note, deadline and original words, and that the stand-in notice shows |
| `motion.cjs` | That animations are running, by counting them and comparing consecutive frames |
| `board.cjs` | A leaf's board at 1440×900 with a mouse and 390×844 with touch: it fills the screen, moves and zooms, shows the whole sheet, remembers where it was, finishes the task from the leaf's button, and still opens when the device will not save (section `open`); writes on the paper, pins cards and checklists, keeps typed markup as plain words, and keeps the edited thing above a phone's keyboard (section `write`); picks things out, carries, scales, wraps, turns, colours, layers and removes them, brings them back from the fallen tray, and steps through undo and redo (section `arrange`); pastes, drops and picks pictures, shrinks big ones, refuses what is not a picture, makes link cards from pasted or typed addresses, keeps pasted code and unsafe addresses as plain words, and keeps the link field's own undo (section `paste`); finds its way (the toggle always says what pressing it does next, the small map and compass, area names) and tidies (Tidy up and Tidy, one undo, nothing moves on its own), section `map` (`board-map.cjs`); Taper stands on the board inside the first view with his lantern as the one ember target, speaks on a paper scrap beside him (or above his line when he is out of sight), follows new things, keeps his line clear of the tools, the small map and the selection bar, takes pasted pictures and links to the board, and receives the finishing ember at his lantern (section `taper`, `board-taper.cjs`); keeps the tree view's leaves honest about their boards (checklist progress, finished and let-go leaves listed quietly), section `tree` (`board-tree.cjs`); and stays quick with 500 things on it, with the processor slowed four times to stand in for a mid-range phone: opening under a second, a two second pan with a median frame of 20 ms or less and a 95th percentile of 34 ms or less, fewer than 200 things in the page at normal zoom, section `heavy` (`board-heavy.cjs`; it prints a `NUMBERS` line per size); and loses nothing the person makes, section `safe` (`board-safe.cjs`): two tabs on one leaf (what one writes, the other finds after a reload), a device that fills up while the board is open (the line says the map cannot be kept, holds without a blink, and goes once there is room), a device that refuses from the start or is too slow to answer (each with its own line), asking the browser to keep the boards (never on opening, once after the first change, and never in a check run that has not set `prodty.check.persist`), drops that never take the page away (a dropped link becomes a link card, dropped words add nothing), the link card's Open drawn without an underline, and on a phone, with reduced motion, a flung sheet that stops where the finger lifts. Exits 1 if anything fails |

Lines added in the final review's fix wave, beyond the `safe` section: every framed view (the first view, "See it all", back at the notes, after Tidy up, flying to an area) keeps each card clear of the top buttons, the tool column, the small map and Taper's line (`open`, `map`); at 390 by 480 with the keyboard up, typing until a card grows keeps the line being written between the top buttons and the keyboard (`write`); the fallen tray scrolls under the wheel while the paper stays still (`arrange`, wide); Done then Back within 300 ms still finishes the leaf and lands the ember, and where Taper follows to or is brought by Done he stands on no thing and under no control (`taper`, and after Tidy up in `map`); far out on a phone, a tap 9 px off a pen line picks it out, and a picked stroke or string is not offered "Name this area" (`ink`); on a phone a let-go leaf's round button shows the falling leaf (`tree`).

`board.cjs` takes a section name after the folder (`node board.cjs /path/to/shots open`); with none it runs every section. It seeds its own camp, so it does not walk the opening.

A simulated Claude is injected by defining `window.claude` before the page loads. Real Claude only runs inside the hosted preview, on the viewer's account.
