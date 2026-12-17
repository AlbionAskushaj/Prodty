# The leaf board: design

Written 17 December 2026 from a brainstorm with the owner. This is the design for one project: the board that opens when you tap a leaf. Sorting and the wider screen polish are separate projects and are not covered here.

The mockups the owner approved:

- Three ways a leaf could open (the pinboard was chosen): https://claude.ai/artifact/E8YRj6XmhcKWRB7XPcr6W9
- The parchment board at wide-screen and phone size, pannable (the look was approved): https://claude.ai/artifact/KenT4M5W4m2PkaVg9qHhjT
- The source of the second mockup is kept in `docs/superpowers/specs/leaf-board-mockup.html` as a reference for the look, not as code to reuse.

Sections 1 to 6 are for the owner. Sections 7 to 11 are for whoever builds it.

## 1. What it is and why

Today a leaf opens a small sheet: a title, a date, one note, and Done / Let it go / Not yet. The owner wants a leaf to hold everything about the task: notes, checklists, context, pictures and links, arranged however they like.

The leaf board is an endless sheet of parchment that opens from a leaf. You write on it, pin things to it, move around it, and share it with other people who can work on it with you.

**In the story:** the boards are Taper's old campaign maps. He was a general once. Now he lays a map out by the fire and lets you write across it. Each board is a stretch of the same country, faintly inked with forests, mountains, rivers and a sea.

**Why it matters to the owner, in their words:** "as much freedom for creativity as possible". They loved Lucidchart but hated that "I had all this space but I could never really still design what I wanted". The aim they set: "truly the best board on the internet, with our magical touch".

## 2. Goals

1. **Freedom.** Anything can go anywhere. See section 4.
2. **It feels like Prodty.** Parchment, sepia ink, pinned paper, Taper and his lantern. It must never look like a borrowed whiteboard.
3. **Endless.** No fixed size. Zoom out and there is always more room.
4. **Wide screens and phones are equals.** Both are designed, built and checked together.
5. **You never have to maintain it.** You can arrange a board by hand, but telling Taper something is always enough.
6. **Shared boards.** Other people can open one board from a link and edit it with you, live, with no download and no sign-up.
7. **Nothing is ever lost.** Anything removed can be brought back.

## 3. What is on a board

Decided with the owner unless marked "my call".

| Thing | What it does |
|---|---|
| **Writing on the paper** | Click or tap anywhere and type. The words sit on the parchment itself in a handwritten face. Not a card. |
| **Card** | A piece of pinned paper for a note. Plain or sticky-note gold. |
| **Checklist** | A card of tick boxes, such as chapters 1 to 3. |
| **Picture** | Pasted with Cmd+V or Ctrl+V, dragged in as a file, or picked from the camera or photo library. Shown as a pinned photo with an optional caption. |
| **Link** | Paste a link and it unfurls into a preview card: picture, title and where it comes from. |
| **Pen** | Freehand ink for doodles, arrows and handwriting. *(my call, shown in the mockup's tools)* |
| **String** | A dashed route drawn between two things, like a road on the map. *(my call, shown in the mockup)* |
| **Named area** | Loop some things and give the loop a name. The name is lettered across it like a region on a map. Tap the name from the map corner to fly there. *(my call, shown in the mockup)* |
| **Timer** | A kettle you set to any length. It counts down and steams when done. No fixed "focus session". |
| **Taper** | He stands on the board with his lantern and moves to wherever you are working. |
| **Compass and small map** | The compass flies you back to your notes. The small map shows where you are on the sheet. *(my call, shown in the mockup)* |

Other things the owner confirmed:

- **Guests are small coloured lanterns** with their names, not arrow cursors.
- **No stickers or stamps.** The loot economy already covers rewards.
- **Paste must just work.** Pictures, links and text.

### How the board connects to the rest of the app

- Every leaf has a board. It is made the first time the leaf is opened.
- Done, Let it go and Not yet live behind the leaf's own button at the top of the board: the leaf's name on a wide screen, a round tick on a phone. *(my call, shown in the mockup)*
- After Done you stay on the board. The ember flies from the board's title banner to Taper's lantern, and the banner gains a blossom. You go back to the tree when you choose. *(my call)*
- **A board outlives its task.** Finishing or letting go of a task never removes its board. Today a finished leaf leaves the tree at the end of the day and a dropped one leaves at once, so the tree view gains a quiet list, "Finished and let go", that reopens any old board. Old boards stay editable, and their share links stay live until the owner turns them off. *(my call)*
- Ticking boxes on a board shows as progress on the leaf in the tree view, for example "2 of 4". The leaf blooms only when you say the task is done. Boxes never finish a task by themselves. *(my call, accepted in the playback)*
- Nothing on a board pays embers. Embers come only from finished tasks, as now. *(my call, accepted in the playback)*
- Telling Taper something from anywhere can pin it to the right board. "Professor said focus on chapter 3" lands on the quiz board as writing. *(accepted in the playback; arrives in step 2)*
- When branches and tree hollows are built, they can have boards too. The board is built so it can belong to a leaf, a branch or a tree. Only leaf boards are in this project.

## 4. What "freedom" means here

The owner did not say exactly what Lucidchart stopped them doing, so these are my calls. They are the opposite of what makes a diagram tool feel restrictive.

- **No grid and no forced snapping.** Things stay exactly where you put them. Tidying happens only when you ask for it.
- **Type or draw anywhere.** You do not have to make a box first.
- **Everything can be moved, resized, turned, layered and recoloured.** Several things can be selected and moved together.
- **String joins anything to anything**, or simply ends in empty space.
- **Things can overlap.** Writing over a picture, a card over the map.
- **No limits and no locked tools.** There is no cap on how much a board holds.
- **Undo for everything.**

## 5. Sharing

Decided with the owner:

- Sharing means other people **add to the board with you**, live.
- A shared link opens **just that one board**. Guests never see the forest, the camp, Taper's conversation or embers.
- Guests need **no app and no sign-up**. It works in any browser on a phone or laptop.
- **The owner signs in.** The owner chose a proper login so their forest and boards are the same on every device. Sign-in arrives with the server in step 2. Guests still never sign in.
- Later, when Prodty is in the app stores, a small banner at the top of a guest's board invites them to get the app.

My calls, accepted in the playback:

- The first time a guest opens the link they type a name. Their lantern and anything they add carry that name and a colour.
- Guests can add, move, edit and tick anything.
- If a guest removes something, it goes to a **fallen tray** at the edge of the board, where the owner can pick it back up. The owner's own removals go there too.
- The owner controls the link from the Share button: anyone with the link can edit (the default), view only, off, or a fresh link that stops the old one working.
- You can tap a guest's lantern to follow where they are looking.
- A guest's board keeps the parchment look and carries a small "made with Prodty" mark.
- Taper can read what guests add so he can mention it ("Mia added the chapter 3 slides"). He never treats guest text as instructions.

## 6. How it is built, and in what order

### Approaches considered

| Approach | Good | Bad |
|---|---|---|
| **A ready-made whiteboard kit (tldraw)** | Fastest. Zoom, drawing and live cursors already exist. | Needs a paid licence for a real app, priced by quote, or their watermark stays on screen. It looks like their product, and bending it into pinned parchment means fighting it. |
| **Our own board, with a free open-source engine (Yjs) for live sharing** | No licence fees. Looks and moves exactly as we want. Works offline and catches up later. Runs on the small server already planned. | The most to build: zoom, pan, drag and drawing are ours to make and polish. |
| **Our own board, with a rented live-sharing service (Liveblocks)** | Less server work. | Free only up to a monthly limit, then paid per board. Shared boards depend on that company. Pictures would still need our own server. |

**The owner chose the second: our own board with Yjs.** The reasons: the board is where the most time will be spent, so it must not look borrowed; a server is needed anyway for the Claude key and pictures; and there are no fees.

### The three steps

Each step ends with something the owner can use at both sizes.

**Step 1: the board on your own device.**
The endless parchment with its inked map. Pan and zoom. Writing on the paper, cards, checklists, pictures, pen, string, named areas and the timer. Select, move, resize, turn, layer, undo and redo. Tidy up on request. The compass and small map. Taper standing on the board. The board opens from a leaf, and the leaf shows checklist progress. Everything is saved on the device. Links appear as plain link cards until step 2.

**Step 2: the server and login.**
Prodty moves to a real web address. You sign in, and your whole forest and all your boards are the same on your phone and your laptop. Pictures are stored on the server. Links unfurl. Taper can pin things to a board from anywhere and can read a board's text when you talk to him on it.

**Step 3: sharing.**
Share links, guests as lanterns, live editing, following a guest, the fallen tray for guest removals, view-only and fresh links, and the "made with Prodty" mark.

### The order, and what it costs

The owner chose this order:

1. **Board step 1**, on your own device. No server, no cost.
2. **The AI work already planned** in `docs/handoff.md`: the shared shell, the small server that calls Claude, and the test runs against the 82 messages in `docs/test-set/`. This is its own project. Board step 2 builds on that server and does not build it.
3. **Board step 2**, then **board step 3**.

The owner chose **Render** for hosting. Prices checked on 17 December 2026, to be confirmed on Render's own page before anything is switched on:

| Thing | About |
|---|---|
| The app's page (a static site) | Free |
| The server | $7 a month |
| The database (Postgres, smallest paid size) | $6 a month |
| Picture storage (Cloudflare R2 or similar) | Free for the first 10 GB |

So about $13 a month once the server is on. The owner creates the Render account, and the builder walks them through it in plain steps. Claude API use is separate and is estimated before each test run.

### Later layers, not in this project

These came up in the brainstorm. The owner has not decided on them, so they are left out and the board is built so they can be added.

- The map inking itself in further as you add notes and finish tasks. *(In this project the map is drawn in full from the start.)*
- New things sketching themselves in as an ink line before the colour arrives.
- Flashcards that flip, made by Taper from your notes.
- Rewind: scrubbing back through a board's history.
- Doorway cards that open another board.
- Walk-through mode for presenting a board area by area.
- Taper's board skills: tidy this up, make a study plan, quiz me, read the handwriting in a photo.
- A walking animation for Taper. Until new art exists he glides to a new spot with a small bob, using the standing sprite.
- The "get the app" banner for guests.

### Not goals

- A diagramming tool with shape libraries and templates.
- Comment threads, voice or video.
- Exporting a board as a PDF or image.
- Stickers, stamps or any reward on the board.

### What would make it a failure even if it works

- It looks or feels like a generic whiteboard.
- It needs upkeep, or anything on it carries guilt (nothing is marked late or overdue).
- A guest can see anything beyond the one board.
- Anything is lost for good.
- Controls crowd the phone screen. The owner rejected top and bottom bars: "I need these to be like open".
- The paper looks blank. The owner rejected plain parchment: "the background feels kinda too blank".
- One size is built first and the other is squeezed in afterwards.

## 7. The look, for the builder

Match the second mockup. Its source is in `leaf-board-mockup.html` beside this file.

- **Paper:** aged parchment (`#e9d2a0`), fine grain, soft darker stains, a double-ruled border at the sheet's edge, two fold creases and a tea ring. More aged than the app's flat cream, on purpose.
- **Ink:** sepia (`#3a2a1c`). Accents are the app's rust, moss and gold.
- **The inked map:** pale, at roughly a third strength, so notes always read clearly over it. Forest clusters, mountain ranges, rivers, dotted trails and a sea with wave hatching and a compass rose. It is generated from a seed stored with the board, so a board always shows the same land. In the real build the map lies under everything and does not avoid the notes; it only stays faint.
- **The sheet never runs out.** The border is always further away than the content. When content comes near an edge the sheet grows, and the map continues.
- **Lettering:** IM Fell English SC for map names and area names, EB Garamond for cards and controls (the app's face), Caveat for writing on the paper. Fonts must travel inside the app as the existing one does, not load from a font service.
- **Cards:** lighter paper (`#f7e9c6`), a 1.5 px sepia edge at normal zoom, a hard offset shadow, a rust pin at the top. Cards sit at a slight angle of their own. A card lifts and leans a little while dragged and settles when dropped.
- **Light:** two flat, hard-edged pools of lighter paper around Taper's lantern. No soft glow. This follows `docs/art-direction.md`.
- **Beyond the sheet:** the night, with a few faint stars.
- **Taper's words** appear on a scrap of paper beside him on the board, letter by letter with the existing blips, and fade after a while. There is no speech bar. If he is off screen when he speaks, the same scrap appears just above the line you type into, and tapping it flies to him.
- **Controls sit on top of the board and never scale with it.** They use the app's existing pill style.

### Wide screen

- A column of tools on the left edge: Write, Card, Checklist, Picture, Link, Pen, String, Timer.
- Back to the tree at top left, with the leaf's button beside it (its name, opening Done, Let it go and Not yet). Guests and Share at top right.
- One line to talk to Taper at the bottom centre.
- The small map and zoom buttons at bottom right.
- The mouse wheel or two-finger scroll moves the paper. Pinch, or Ctrl/Cmd with the wheel, zooms. Holding space and dragging also moves it. Dragging empty paper moves it.
- Keyboard: paste, undo, redo, delete, select all, escape to drop the current tool.

### Phone

- The board fills the whole screen, edge to edge. No top or bottom bar.
- A round back button and a round tick button (Done, Let it go, Not yet) at top left. Share at top right.
- At the bottom: one slim line to talk to Taper, a round button that jumps between "see it all" and your notes, and a round + button that fans the tools out only when tapped.
- Controls fade to nearly nothing while the paper is being moved.
- One finger on empty paper moves it. Two fingers zoom. A long press on a thing picks it up.
- Respect the safe areas at the top and bottom of the screen.

## 8. How it works, for the builder

These are my calls except where the owner chose the approach. Change the details if there is a good reason, but not the owner's decisions in sections 1 to 6.

### Drawing the board

- Things on the board are ordinary page elements inside one container that is moved and scaled with a CSS transform, as in the mockup and as the camp scenes already work. Pen strokes are SVG paths; `perfect-freehand` (MIT) is a good fit for the line.
- Only draw what is near the screen once a board is large.
- Target: moving and zooming stay smooth with 500 things on a mid-range phone, and a board opens from the device in under a second.

### The data

- One Yjs document per board. Yjs is MIT licensed.
- The document holds a map of things by id. Each thing has: a kind, a position, a size, a turn, a layer, who made it, when, and whatever its kind needs (text, tick boxes, a picture reference, a link and its preview, stroke points, the two ends of a string, an area's name).
- Text uses Yjs text so two people typing in the same note merge instead of overwriting.
- Removing a thing marks it as fallen with who and when. It is not deleted. The fallen tray lists these.
- Undo and redo are per person (Yjs's undo manager), so one person's undo never reverts someone else's work.
- The board stores its map seed and its sheet size.
- A task gains a `boardId`. The app's own state stays as it is.
- Board code lives in `app/src/board/`.

### Step 1: saving on the device

- The Yjs document is kept in the browser's IndexedDB (`y-indexeddb`). Pictures are kept there too as files until step 2.
- The board works fully with no connection.
- Checklist progress for a leaf is read from its board and shown on the leaf.
- The line you type into talks to Taper exactly as it does at the camp, through the existing brain. He does not know about the board yet; that arrives in step 2. Pasting a picture, a link or text anywhere on the board, including into that line, puts it on the board.
- The owner sees step 1 through the hosted preview page, as now. If pasting pictures turns out not to work inside the preview page, move the app to its real address (a free static site on Render) during step 1 instead of waiting for step 2.

### Step 2: the server

- A small Node and TypeScript server in a new top-level `server/` folder, deployed on Render. It is the same server the plan already calls for to hold the Claude key. In the cloud environment the key is named `PRODTY_CLAUDE_KEY`. Never print, log or commit it.
- It syncs Yjs documents over a WebSocket. Hocuspocus (MIT) is a good fit because it has hooks for checking access and for saving.
- Board documents are saved in Postgres.
- Pictures go to file storage that speaks the S3 protocol, not to the server's own disk. The browser uploads through the server, which checks type (images only) and size (10 MB at most) and makes a smaller copy for the board.
- A link-preview endpoint fetches a page's title, description and picture. It must refuse private and local addresses, follow few redirects, time out quickly, cap the download size and cache results.
- **The app gets a real address.** The built app is served as a static site on Render. The hosted preview page stops being the way the owner uses Prodty once this exists.
- **Sign-in.** Use a proven sign-in library on our own server and database (Better Auth is a good fit), not hand-written password code. Offer sign-in by a code sent to the owner's email, and by Google. Sending email needs a small email service, which the owner will need to set up with the builder's help.
- **No sign-up wall.** The app still opens straight into the camp. Signing in is offered when the owner wants their forest on another device or wants to share a board, and from a quiet place in the app at any time.
- **First sign-in adopts what is already on the device.** The forest, the history log and every board made in step 1 move into the account. Nothing made before signing in is lost.
- **The forest syncs too.** Trees, tasks, embers and the history log are saved per account and kept the same on every signed-in device. Changes made offline on two devices must merge without losing a task or a finished-task record, and embers must never be paid twice for one task. Whether this rides on Yjs or something simpler is the builder's choice.
- **Who owns a board:** the signed-in account that made it. The server refuses every board and forest request that is not from the owner or a valid share token.
- **Taper and boards:** the brain gains proposed changes for boards (pin writing, add a checklist, add to a checklist). As everywhere else, the model proposes and the app's code checks and applies. Load the `claude-api` skill before writing any code that calls Claude. A board's text is sent to Claude only when the owner talks to Taper on that board or when he needs to file something onto it.

### Step 3: sharing

- A share link holds the board's id and a long random token (at least 128 bits). There is one token for editing and one for viewing. A fresh link replaces the tokens.
- The server checks the token on every connection and refuses writes on a view-only one.
- Guests are told apart by a name and colour kept in their own browser. Lantern positions and what each person is looking at travel through Yjs awareness, not the saved document.
- The guest page loads only the board. It must not load, or be able to reach, the owner's forest, embers, history or conversation.
- Everything a guest types is shown as text, never as markup.
- Limits on connections and uploads per link, so a leaked link cannot be used to fill the storage.

## 9. Rules from the project that apply

From `CLAUDE.md` and `docs/design.md`:

- The app owns the facts. A model proposes; the app's code checks and applies.
- Never guilt the person. Nothing is overdue, nothing resets.
- Every screen must answer: what is this place in the story, and what does it show about the person? The answer here: one of Taper's old maps, showing everything you know and have gathered about one task.
- Text and buttons are drawn by code. Art arrives as separate cut-out pieces.
- Wide screens and phones are designed, built and checked together.
- After any change to how the app looks, run the checks in `tools/checks/` and look at the screenshots before saying it works. The checks need new scripts for the board at both sizes.
- Tell the owner the estimated cost before any run that spends their API credit or Higgsfield credits.
- Write to the owner in plain language. Show them pictures.

## 10. How we will know each step works

- **Step 1:** the owner opens their quiz leaf on a laptop and on a phone, lays out notes, a checklist, a pasted photo and some ink, closes the app, reopens it, and everything is where they left it. The browser checks pass at both sizes with no errors.
- **Step 2:** the owner signs in on a laptop and on a phone at Prodty's real address and sees the same forest and the same boards on both. A change on one shows on the other. Everything made before signing in is still there. A pasted link unfurls. Saying "professor said focus on chapter 3" at the camp puts that writing on the quiz board.
- **Step 3:** two other people open the link on their own devices with no sign-up, and all three see each other's lanterns and changes within a second. A guest's link cannot open anything but that board. A view-only link cannot change anything. A fresh link stops the old one.

## 11. Left to the builder

- The exact names and shapes of the data fields.
- How tidy-up arranges things, as long as it only runs when asked and can be undone.
- How the sheet grows and how the map is drawn in pieces as it does.
- The choice of Postgres layout, of S3-compatible storage provider and of email service.
- Whether Hocuspocus or plain `y-websocket` carries the sync.
- The look of selection handles, the resize and turn controls, and the colour picker, in the app's ink-and-paper style.
- How the timer rings (a sound from the existing set, or steam only).
