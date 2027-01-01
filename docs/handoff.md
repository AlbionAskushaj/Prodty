# Handoff

Written at the end of the first working session, for whoever picks this up next. Read this first, then `plan.md`.

## Where things stand

Prodty is a productivity app for someone who cannot follow a schedule. They type whatever is on their mind to a lantern-headed wizard, and he sorts it onto trees at his camp.

Stage 1 of `plan.md` is built as a hosted preview. The owner's verdict: the look is right, but stage 1 is not complete, because the wizard does not yet understand them reliably. The board (step 1) has since been built and merged. The camp has been rebuilt as one living valley. **What comes next is under "Next: the owner's order" below.**

## The order the owner chose

1. **Board step 1** (a board behind every leaf, on your own device): built. See "The leaf board" below.
2. **The AI work** already described in "Next: make the AI solid".
3. **Board step 2**: a server on Render with login and a Postgres database, so boards are saved to the account and not just this browser.
4. **Board step 3**: sharing a board with guests.

Until step 2, a board lives only in the browser it was made in. Another browser, another device or cleared site data starts without it.

## Read in this order

| File | What it gives you |
|---|---|
| `docs/handoff.md` | This file: state, how to work, what is next |
| `docs/plan.md` | Every decision in one table, how it is built, the build stages |
| `docs/design.md` | How the app behaves, the Long Dusk, what each thing on the home screen means |
| `docs/lore.md` | The story of Taper and Wick |
| `docs/loot-pools.md`, `docs/the-dark.md` | Later stages, fully designed, not built |
| `docs/art-direction.md` | The art style and exactly how to reproduce it |
| `app/README.md` | How to run the app and where things are in the code |

## What is built and checked

All of this was driven in a headless browser at phone and desktop sizes with no errors. See `tools/checks/`.

- The opening (26 December; the lantern redrawn 30 December): hold to breathe on a cold lantern on a parchment page, and the colour spreads over it; his flame gets up in the dark and sits down by one small fire; the first message is written on a parchment; the scene hands over to the camp. He is unnamed. Code in `app/src/opening/`, loaded only when it plays. The story and what the owner said: `docs/sprints/2026-12-24-the-way-in/`. Words sent but not yet answered are kept on the device and come back after a reload (`state/unsent.ts`).
- The tree up close: six painted trees with hanging boards to drag, tie together and name, and his lantern to mark what matters.
- The camp: one valley at night, whole on a wide screen and a phone. See "The living camp" below.
- Brain dump to trees, with the wizard asking before planting.
- A tree up close: tap a leaf for its deadline, details and original words; Done, Let it go, Not yet.
- Finishing sends an ember from the blossom to the lantern; the count and light grow when it lands.
- His three seated poses: resting, sipping, speaking.
- A cottage window across the valley lighting at 40, 100, 200, 350, 550 and 800 embers.
- Constellations: one bright star per day anything is finished, seven to a shape.
- Music, campfire and cricket loops, with a mute button.
- His words as subtitles, letter by letter with blips.
- A history log of every event, kept from day one for the network to learn from.

**Not checked:** how real Claude performs. In the preview it runs only on the owner's account in their browser, so every Claude test so far used a simulated reply. Sounds were never heard, only confirmed to load.

## The living camp

Built in the sprint of 22 December 2026. Its notes, pitches and the three mockups are in `docs/sprints/2026-12-22-living-camp/`. The owner said "Build your mix": the valley as the place, separately moving tree crowns, and a giant shadow as a rare night. The code is in `app/src/camp/`.

- **The painted valley** (26 December, `docs/sprints/2026-12-26-painted-camp/`). The camp is repainted to match the opening: no orange, no cartoon. Each tree is the place it opens into (`placesFor` in `app/src/tree/which.ts`: Stag, Turtle Island, Library, Waterfall, Sky Harbour, Song Tree) and stands in the slot of its planting order. Each tree is one picture whose upper half leans from a line across its trunk; a gust crosses from left to right about every 8 seconds. Each open task is a glowing leaf, a finished one a white flower, and the number on the sign is the true count. The pictures are lit for no place: the app adds the firelight, the mist and the dark. `tools/prepare_camp.py` cuts the paintings in `assets/art/camp/painted/` and holds every position.
- **The note snail** (`docs/sprints/2026-12-26-note-snail/`, code in `app/src/snail/`). Three small first-time notes, in plain writing and never from the wizard: what the app is, what a leaf is, how to finish. Each goes for good once pressed or done; a camp that already has trees never sees them.
- **Somebody moves in.** Finish something and an animal hops in with a paper tag saying what it was and the date. Twelve animals, each once, holding everything it brought (`app/src/state/neighbours.ts` decides who from the words). Nothing extra is saved. A deer comes when the app is left alone for 25 seconds.
- **The wrong shadow.** About one night in six, mist stands behind the trees with Taper's shadow on it. On about one in four of those a second one sits beside it, holding the cup, and he says one line about it. The calendar decides (`app/src/camp/night.ts`), never two nights in a row, never the first two nights. Add `#shadow` or `#visitor` to the address to see one. Pictures come from `tools/prepare_night.py`.

Limits it was built to: about 45 moving layers on a phone and 70 wide, and under 2.5 MB of pictures for one layout.

Known weak spots:

- The wide view drew about 30 frames a second in the cloud container, which has no graphics card. **Not tried on a real laptop or phone.**
- The gust is gentler on a phone. Phone signs shorten tree names over about 11 letters.
- On a very small phone, or one held sideways, there is little sky: the shadows are partly hidden. Held sideways, long titles on tags are cut short.

## The leaf board (step 1)

Tapping a leaf opens its board: an endless sheet of aged parchment where the owner can write, pin cards, checklists, pictures and links, draw, tie string, name areas and set a timer. Taper stands on it. The design is `docs/superpowers/specs/2026-12-17-leaf-board-design.md`, and the look is `docs/superpowers/specs/leaf-board-mockup.html`. The code is in `app/src/board/` (see `app/README.md`).

**How it was checked.** The unit tests (`npm test` in `app/`) and the browser checks in `tools/checks/board.cjs`, at a wide screen (1440 by 900, mouse) and a phone (390 by 844, touch). Every screenshot was looked at beside the mockup. The sections are open, write, arrange, paste, ink, timer, map, taper, tree, heavy and safe. The older four checks (walkthrough, features, capture, motion) still pass.

**A heavy board.** The `heavy` section puts 500 things on one board (300 cards and writings, 100 checklists, 50 pen strokes, 50 pictures sharing one stored picture), closes it, and opens it cold from the tree. It slows the processor four times. That is a desktop processor made slower to stand in for a mid-range phone; it was **not tried on a real phone**. The limits are: open in under 1000 ms, a two second pan with a median frame of 20 ms or less and a 95th percentile of 34 ms or less, and fewer than 200 things in the page at normal zoom. Three runs after the final review's fix wave gave:

| Run | Size | Open | Median frame | 95th percentile | Things in the page |
|---|---|---|---|---|---|
| 1 | wide | 408 ms | 16.7 ms | 16.8 ms | 187 |
| 1 | phone | 323 ms | 16.7 ms | 16.8 ms | 82 |
| 2 | wide | 421 ms | 16.7 ms | 33.3 ms | 187 |
| 2 | phone | 351 ms | 16.7 ms | 16.8 ms | 82 |
| 3 | wide | 425 ms | 16.7 ms | 16.8 ms | 187 |
| 3 | phone | 314 ms | 16.7 ms | 16.7 ms | 82 |

In plain words: a frame is one redraw of the screen, and about 16.7 ms a frame is smooth. The "95th percentile" means all but the slowest one frame in twenty.

Two of these sit close to a limit. The wide 95th percentile in run 2 (33.3 of 34 ms) and the 187 things on a wide screen (of 200) are within 10% of their limits. A one-frame slip would break the first. Nothing was loosened to get here. Opening takes a little longer than before (about 410 ms on wide against about 380), because the board now makes a real small test write before it opens, to know whether the device can keep it.

Two real causes were found and fixed on the way. The camp's light eased out for nearly two seconds after a board opened, and every thing on the board was restyled on every frame of that. And a wide screen drew a whole extra screen of things on every side of the view; it now draws a little less (a phone keeps the larger margin).

One trade was made here: on wide screens fewer things off the edge of the screen are kept drawn, and the board refreshes what is drawn as you move, so nothing should appear late. The heavy check now pans very fast (4,000 pixels a second) and confirms nothing on the screen is ever missing. Flying out to see the whole sheet of 500 things can still draw some of them a moment late on the slowed processor; once it is still, none is missing.

**For the checks only.** With `localStorage['prodty.check']` set to `1`, the open board's document and its `addThing` and `patchThings` are reachable as `window.__board`. It is never set otherwise, and a check line confirms it is absent in a normal run.

## What the owner should try on real devices

None of this could be checked in the cloud container. Please try it, on the hosted preview or on a build run at home, and say what you see:

- **Pasting a picture** with Cmd+V on a laptop, and from the phone (copy a picture, then paste into the board). Does it appear on the board? In the hosted preview the page may refuse it. If so, the design's answer is to move the app to a free static site on Render, which needs the owner to make the account.
- **Writing with the phone keyboard open.** When you write on the board, does the keyboard cover Taper's line, or the thing you are writing?
- **Drawing** with a finger, and with a stylus. Does the line follow the pen, and does it feel smooth?
- **A big photo** (about 12 MB) from the phone's camera roll. It should be shrunk and pinned. Does it take long, and does it look right?
- **Taper's walk on the phone.** How does it look when he walks to a new thing on a small screen?
- **A board with a lot on it** on the phone itself. The 500-thing test used a slowed desktop processor, not a real phone.
- **What you are writing on a phone.** With the keyboard up, does the line you are writing stay between the top buttons and the keyboard, even as a card grows with more lines?

## Small faults left after the final review

The faults that remain, what is simply good to know, and what to settle before board step 2 are all in `docs/board-known-faults.md`, in plain words. The final review's fix wave mended these:

- Pressing Back just after Done no longer loses the Done.
- Every framed view (opening a board, "See it all", back to the notes, flying to an area, after Tidy up) now keeps the things clear of the top buttons, the tool column, the small map and Taper's line, on a phone too. What you are writing stays between the top buttons and the keyboard, even as the card grows.
- Taper now looks before he stands: he picks a spot beside the new thing that is on no card and in sight, and after Tidy up he steps off anything he would be standing on.
- **Opening the same leaf in two tabs is now safe.** Both tabs share one board, and what one writes is there in the other after it reloads. Two tabs seeding a new board at once also make one pair of cards, not two.
- **The board now tells you when the device stops keeping your work.** About a second after each pause in your changes it makes a small test write. A full device still opens your saved board, because reading needs no room. If the test write is refused, the line under Taper says the device has no room just now, so new changes will not be kept, and that what you saved before is safe. When there is room again, the whole board is written again, including changes made while it was full, and only then does the line go. While a fresh sheet stands in for the board (the device refused it, or was too slow to open it), the tree keeps its last true ticks. The limit: the test write is small, so on a nearly full device a small write can pass while a large one (a big picture) fails.
- A device too slow to open a board now says the sheet is fresh and that what you saved before is safe.
- The fallen tray, the list of area names and Taper's line scroll with a mouse wheel or trackpad.
- Dropping a dragged link on the board pins it as a link card; dropping other words or links never takes the page away.
- Far out, pen lines, strings and areas are easier to press.
- Smaller things: the link card's Open button has no underline; "Name this area" is not offered for ink, string or areas alone; a let-go leaf's round button on a phone shows the falling leaf; with reduced motion a flung sheet stops where the finger lifts; the app asks the browser once to keep its boards.

## The hosted preview

- Address: https://claude.ai/artifact/FY3VB23PG6byPQkGSv9Di7 (private to the owner).
- It is the built app published as a page with the `sample` capability, which lets the page ask Claude on the viewer's account.
- Adding `#reset` to the address starts over from the dark opening. `#opening` plays it again over the camp you have and changes nothing. `#shadow` and `#visitor` show the strange nights.

To republish after a change:

1. `npm run build` in `app/`.
2. `python3 tools/preview_page.py <page file path>` from the repository root. It writes the page file and prints the files to send.
3. With `publish_files` (the way it was last done): `list_files` for the live version, then send only new or changed files by absolute path, `index.html` being the page file, and list old hashed files in `remove`. The opening adds its own hashed `assets/play-*.js` and `.css`, and `assets/page-*.js`. Otherwise: publish that page file to the address above with the printed files and `root` set to the **absolute** path of `app/dist` (for example `/home/user/Prodty/app/dist`). A relative path was resolved from the wrong place. From a new conversation, read the artifact first and pass its address as `url`, or a second page is created.
4. Pass old hashed `assets/index-*.css` and `.js` names as `null` to remove them.

`preview_page.py` also changes the built script in place before it prints. The publisher refuses a script holding the raw character U+FFFD (the "replacement character"), and the built script holds two, inside text in the Yjs library. The tool swaps each for the six characters `\uFFFD`, which means the same thing inside that text, and says how many it changed on the error output (the printed file list stays clean). The change happens in `app/dist`, so build again before running the browser checks if you want the untouched script.

Leave the `capabilities` field out of the publish. The page keeps its `sample` capability (the one that lets it ask Claude on the viewer's account) when the field is not sent. Sending `{}` would clear it.

Things that broke the hosted page before, now handled:

- The host sets its own font on `body`, so the app sets the font on `body` too, not only on `:root`.
- Fonts must travel inside the stylesheet. `vite.config.ts` inlines them.
- All asset paths are relative (`art/...`, not `/art/...`), and `base` is `./`.
- Reading the clipboard is refused there, so the paste button hides itself after one failure.
- Only a plain `#name` reaches the page, never a query string.

## The AI as it stands

| Piece | File | State |
|---|---|---|
| The shell's contract | `app/src/brain/types.ts` | The app only ever calls `brain.interpret`. Replies carry speech plus proposed changes |
| Character bible | `app/src/brain/bible.ts` | Who he is, how he speaks, how to turn a message into changes. Holds none of the story's secrets |
| Claude for the preview | `app/src/brain/hosted.ts` | Calls `claude-sonnet-5-5` through the page. Checks every proposed change against the real forest before it is applied |
| Stand-in | `app/src/brain/standin.ts` | Simple rules. Poor at natural sentences by design. Also answers plain yes or no instantly |
| Applying changes | `app/src/state/store.ts` | All rules about what a change is worth live here, not in the model |

Every reply records which one answered (`via`) and why the stand-in took over (`fault`). The app shows a line on screen when the stand-in answers.

## Next: the owner's order

**The opening is being redrawn, in two pieces (30 December).** The owner chose "The page wakes" (`docs/sprints/2026-12-29-drawn-opening/`). Piece 1 is built: the lantern moment, drawn in real 3D (`app/src/opening/leaf.ts`, `drawn/`, three.js in its own file that loads only with the opening). Two still sheets show at once and stay where there is no graphics card, reduced motion, or a machine that cannot keep up; after changing `drawn/`, redraw them with `node tools/opening_stills.cjs`. **Piece 2 is next: the fireside in the same drawn look,** mocked at both sizes before it is built. The fire painting is only 1586 pixels wide, so it is still a little soft. Speed on a real Mac or phone has not been measured; ask the owner whether it stutters.

**The fireside is mocked, not built (1 January).** The picture is `docs/sprints/2026-12-29-drawn-opening/look-3-the-fireside.jpg`; the source of the mock and the notes for the build are beside it. Wait for the owner's yes.

Work goes through our own shortcuts now (see `CLAUDE.md`): `/sprint`, `/polish`, `/taper-test`, `/ship`. The living camp was the first sprint and is built, the bottom bar with it.

1. **Whatever the owner says after trying the painted camp and the note snail.** Offered next: the wizard on the board is still the old orange cartoon.
2. **The tree up close: done in December's second sprint, except the fire (still the owner's choice).**
3. **Taper's sorting,** below.
4. **Server and login** (board step 2, on Render), then sharing.

### Taper's sorting

What the owner asked for:

- Something new about an exam already in the forest goes onto that exam's board, not onto a new leaf.
- Taper chooses what each part becomes on the board: a checklist, a note, a picture they added in his bar, or several of these at once.
- One message about two things is split properly.

Why the last one goes wrong today: every task from a message keeps the whole message as `said` (`toReply` in `app/src/brain/hosted.ts`), and `seed.ts` pins `said` as a card on each new board. So two leaves from one message open with the same card. The reply format can only add, finish or drop tasks (`app/src/brain/types.ts`); it cannot yet put anything on a board, and he is shown only task titles, not what is on their boards.

### The AI underneath

In order:

1. **Confirm the key is present** with `echo ${PRODTY_CLAUDE_KEY:+set}`. Never print its value. The owner added it to this cloud environment's variables at the end of the first session; it was not visible in that session because variables are read at start.
2. **Pull the shell into one shared module.** Move `describe`, `toReply` and the turn-building out of `hosted.ts` so the preview, the server and the tests all use the same code.
3. **Build a small server** that calls Claude Sonnet 5.5 with the official TypeScript SDK and a reply format the API enforces. Load the `claude-api` skill before writing any of it; the request rules for this model changed recently.
4. **Build the test runner.** The 82 messages with expected results are written (`docs/test-set/`). Still missing: the script that runs them through Taper (`tools/taper/`), a scorer, and voice checks: under about 220 characters, no exclamation marks, no guilt. It also needs cases for adding to an existing board. `/taper-test` uses it.
5. **Memory.** People, places and habits he has learned, kept by the app and given back to him. "What do you know about me?" and forgetting.
6. **Task ratings:** effort, dread and stakes, pulled forward from stage 2 because the network needs them.
7. **The PyTorch network** in a new `brain/` folder: trained first on Claude's ratings, then on logged history, compared honestly against a plain baseline, plus the "Taper's mind" screen. PyTorch is not installed in the cloud container.

Test runs spend the owner's money. Tell them the estimate before each run.

## Waiting on the owner

- The fire for things let go: a small campfire, or he takes it himself.
- Who the stranger is who asks his name, and whether "the lost woods" are the Thicket.

- **An example of lost details.** They said details were not being captured. Asked what they typed and what came out; not yet answered. Tasks kept only a title at the time, which is now fixed, but the stand-in silently answering is the other possible cause.
- **About ten real brain dumps**, typed the way they really type, for the test set.
- **Loot or stage 2** after the AI work. Loot was offered early with simple drop rules.

## Known gaps

- **A seventh tree is saved but never drawn at camp, so it cannot be opened from there.** The camp shows the first six. How the rest should show is the owner's choice (asked 26 December).
- Saving is in the browser only. The preview can forget.
- Eyes in the dark plants appear only for tasks two days old, so a fresh preview shows none.
- The beacon is always dark until keepers exist.
- Finishing a task in the tree view has no animated flame on the standing wizard, only a small pulse.
- The campfire and cricket recordings have an unchecked licence for shipping in a released app.
- Before any public release: check the licence on generated art and audio, and give the Watcher's eye and the general's backstory their own twist.
- The Trailwalker set image needs redoing at stage 3, and separate gear pieces that fit one body are untested.

## Art

- Generated with Higgsfield in one style, always passing the lantern-head image as a reference. Details and the exact prompt openings are in `art-direction.md`.
- Raw pieces go in `assets/art/stage1/`. `python3 tools/prepare_art.py` turns them into the app's sprites and `app/src/data/art.json`.
- New poses of an existing sprite work best as an edit: pass the existing piece as the reference and ask to change one thing. The three seated poses were made this way and line up exactly.
- Higgsfield allows four jobs at once and rejects the rest, so send batches of three or four.
- About 134 credits were left at the end of the first session. An image costs about 1.25, ninety seconds of music about 13. In the first session 58 credits were spent by something other than that session; the owner was told.

## How the owner likes to work

- Shows them pictures. They decide from what they see, and react strongly to both good and bad.
- Multiple-choice questions with three options suit them for confirming details.
- They want the app to feel premium, alive and intentional, and they ask of every screen: what is this place in the story?
- They are direct when something misses. Take it at face value and fix the cause.
- They are interested in machine learning and want the network to be something they can show.
- Plain language. They are not reading code.
