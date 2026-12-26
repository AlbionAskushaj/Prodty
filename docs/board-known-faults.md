# The leaf board: known faults

What is still not right on the leaf board after the final review of board step 1, in plain words. The first two parts are for the owner. The last two are notes for whoever builds next.

## Things you might notice

- **A big photo shows no sign that it is working.** While a large picture is being shrunk, nothing on the board says so. If you press Back before it is done, the picture is kept on the device but never pinned to the board.
- **A new picture does not keep clear of the tools.** When you paste or pick a picture, it is placed where you are looking, but it can land partly under the tool column, the small map or Taper's line. A newly pinned picture's bar can also hide a small thing under it until you tap elsewhere.
- **Things placed one after another on a phone overlap.** Each new thing steps aside from the last, so its pin and corner stay in sight, but it can still cover part of the words of the one before. The lower half of the screen is often left free.
- **Handles can sit half off the screen.** On a phone, the handles of a thing right at the edge of the screen can be half off it. Moving the paper a little brings them back.
- **The bar can cover a string.** When a string is picked out, the bar of buttons can sit over it.
- **A kettle can land on a card.** A new kettle may be put close to a card or over it, and on a phone its handles are large beside a small kettle.
- **An area's last row can stick out.** After Tidy up, the last row of an area can hang half outside its loop.
- **On a phone Taper stands under the notes,** not beside them as he does on a wide screen.
- **On a short phone screen with the keyboard up, Taper may stand behind the card you are writing in.** When a card you are writing grows onto him, he walks aside to a free spot in sight. With the keyboard up there is often no free spot big enough for him, and then he stays where he is. The card you are writing in is always drawn over him, so your words stay readable, but he can be hidden behind it until he next moves.
- **When the paper glides on its own,** to show a new kettle say, Taper stays where he was and can be left half off the edge of the screen.
- **With a long list of old leaves open,** the tree's picture shrinks noticeably on a wide screen.
- **Far out, ink is easier to press than before.** When you have zoomed far out, a tap near a pen line picks the line, which makes it easy to catch. An area's name still wins: tapping it flies you there even when ink lies close by.
- **On a very low screen, his answer in the camp can cover him.**

## Good to know

- **The kettle only rings while its board is open.** A timer set on a board keeps time, but it can only ring when you have that board open.
- **Pen lines are part of the sheet.** Ink grows and shrinks with the paper, as it would on a real map, so a line drawn while zoomed far out looks thin when you come close again.
- **Tidy up looks different on a phone and a wide screen.** On a phone it makes one column; on a wide screen it makes rows.
- **An area too small for its things is left alone by Tidy up,** and the line says so. Stretch the area and tidy again.
- **Selection handles show only when one thing is picked.** With several picked, you can still move, colour and remove them together.
- **On a very full board, "See it all" fills in as it flies.** With hundreds of things, some appear a moment late during the flight. Once it stops, everything is there.
- **The board tells you when the device stops keeping your work.** What you see depends on what the device does:
  - **The device has no room.** Your saved board still opens as you left it, and the tree still shows your true ticks. A line under Taper says the device has no room just now, so new changes will not be kept, and that what you saved before is safe. You can keep working. When there is room again, the next pause in your changes saves the whole board, including what you did while it was full, and then the line goes.
  - **The device refuses to keep anything** (a private window, say). You get a fresh sheet, and the line says the map cannot be kept and will last until you close the page.
  - **The device is too slow to open the board.** You get a fresh sheet, and the line says it will not be kept, that what you saved before is safe, and to go back and open the leaf again.

  The room check is a small write. On a device that is very nearly full, a small change can be kept while a large one (a big picture, say) is not.
- **If the device is too slow to open a board,** you get a fresh sheet and a line saying it will not be kept. What you saved before is safe; go back and open the leaf again.
- **Your browser may ask a question once.** After the first change you make on any board, the app asks the browser to keep its boards even when the device is short of room. Some browsers show you a question about this the first time. Either answer is fine: the boards work the same.
- **Opening the same leaf in two tabs is safe.** Both tabs share one board, and what you write in one is there in the other after it reloads.

## To settle before boards move to the server (board step 2)

- What "made by me" means on each thing once there is a login and more than one person.
- A tie-break by id when two things have the same layer number, so every device stacks them the same way.
- Undoing your own add removes the thing even if someone else has changed it since (Ruling 6). Decide whether that is still right with two people.
- Pen strokes are large: each stores 1,100 to 12,000 numbers. They should be made smaller before they are sent anywhere.
- One malformed thing can blank the whole board. The board needs a safety net that shows the rest, and things should be checked as they are read.
- Pictures live only on the device. They need uploading at the first sign-in.
- Typing on a board with 500 things has not been timed. Check it before boards grow with syncing.

## Smaller code notes

These are small, known, and left on purpose. Each is one line; the reference after it is the line in the final review's ledger.

**The board's document**
- Growing the sheet stores it as one value, so two tabs growing it at once can lose some growth until the next change. (12)
- Two devices opening a new board before they sync pick different seeds for its terrain; one wins. (13)
- No unit tests yet for setItemText, setTimer, adding an item to a missing list, or setText with an emoji. (14)
- patchThings sets h, from and to on any kind of thing without checking the kind. (15)
- The board view tells React twice for one change that touches both the settings and the things. (16)
- Sending a thing to the back can produce a layer of zero or below. (17)
- setTimer does not clamp the minutes. (91)
- readSummary does not check that done and total are numbers. (25)

**The sheet and its drawing**
- sheetFor(null, current) returns the sheet without rounding it to whole cells. (28)
- The terrain's jitter values overlap from one tree to the next; a stride per glyph would separate them. (30)
- The terrain line test allows a margin on all sides though lines only run east and south; the "about 45%" test checks a band. (31)
- The trails and rivers test still covers one seed only. (32)
- The forest margin is thin (169.2 of 170); a widened test guards it. (33)

**Screens, gestures and keys**
- useWide makes a new subscribe function each render, so it resubscribes on every view refresh. (40)
- The space-held cursor rule repeats the base cursor. (43)
- The done checklist line's colour (#6b5d55) is outside the palette. (52)
- A nudge can merge into a different action's undo step. (57)
- Escape with the fallen tray open closes it and also runs the board's own Escape steps. (58)
- The fallen tray works out each row's first words twice. (59)
- A second finger landing on a handle while one is on the paper is both a pinch and a handle grab. (60)
- Handles at the screen edge can sit half off a phone screen (also above). (61)
- No test for gestures after a pointer is cancelled mid-hold or mid-carry. (62)
- A paste lands where the mouse last was, even over the tool column; Board.tsx has its own copy of keys.ts's mouse tracker. (68)
- The paste handler places links and writing with guessed heights rather than through placing.ts. (69)

**Placing and pictures**
- Placing on a phone: things placed mid-screen one after another still cover part of each other's words; a "nearest clear spot" rule would be kinder, and the 400-step limit can walk a thing off the view. (55)
- The picture test's JPEG background stub does not record how it draws, so white drawn over a picture would pass. (66)
- savePicture keeps a picture address even if the board closes mid-save. (67)
- When several files fail in one paste, only the first problem is said. (72)
- The "fewest corners" unit test is looser than its name; the phone's "about twenty things" limit is named in a check but not tested. (73)
- Several pictures placed in one go each start a glide; the last wins. (74)
- Dropping and picking files do not use isPictureFile, and rely on preparePicture to refuse a file that is not a picture. (75)

**Ink, string and areas**
- The nib is sized in sheet units, so ink drawn zoomed far out is under 1.5 px wide (kept on purpose; see "Good to know"). (79)
- Strokes store 1,100 to 12,000 numbers each; a simplifying pass would cut that five to ten times, and a stroke scrolled out of view is worked out again when it returns. (80)
- Escape in the middle of a stroke puts the pen down, but the stroke is still kept when the finger lifts. (81)
- The bar covers a picked-out string (also above). (83)
- A finger within 150 ms of a stylus stroke cancels it; that should apply only when the drawing pointer is a finger. (84)
- Board.tsx's `shaped` changes the patches object Selection passed to it. (85)

**The kettle**
- Selection.tsx's SETTER_HANG copies numbers from the CSS by hand. (89)
- Kettles can land near or over cards; KETTLE_H (160) differs from the drawn height; 44 px handles swamp a small kettle on a phone. (90)
- Selection.tsx reads the tool column's box during render. (93)
- The kettle's keep-in-view glide also runs on wide screens and when several things including a resting kettle are picked. (94)
- During a pinch the setter's size steps about 8 times a second; one check threshold has 0.5 px to spare; the chimes reset every timeout on each change. (95)

**Tidy up, areas and the small map**
- The bar's "over the map" placement can sit on its own selection in a small wide window (800 by 600), and its check can record nothing. (99)
- An area's group counts as fitting when each thing's middle is inside, so a last row can hang half out (also above). (100)
- Tidy wraps at the width of the screen it is pressed on (see "Good to know"). (101)
- The small map's view box steps every 120 ms when the paper is panned by hand; it should follow each frame. (102)
- The "keeps reading order" test repeats tidy's own row grouping as its answer; the small map's colours are copied from the CSS; the map's drag surface has a label but no role. (103)
- After stepping past an obstacle a row is not rechecked against the width; a second tidy can re-wrap in one rare case; the nested-area test checks overlap rather than the 32 px gap; the phone's cut-short-glide check uses a scripted click. (104)
- board-map.cjs presses Escape before the areas screenshot and before the second tidy. (106)

**Taper**
- The words inside the scrap's "Go to" button are hidden from screen readers; the fault sentence in TaperLine.tsx repeats App.tsx's; during a glide the scrap's side is worked out from where he is going, not where he is drawn; the scrap's timing has no unit tests. (110)
- On a phone he stands under the notes, not beside them (also above). (111)
- Words that waited through a notice appear whole rather than typed; the scrap may hop sides once when the choices make it taller; "above" lines up with his left edge. (The fallback that let a side under the tool column win was fixed in this wave.) (114)

**The tree and its old leaves**
- Each tag's progress reads and parses every summary on each render, and does not check the numbers; overflow tags are about 30 px tall on a phone; crowded tags on a phone overlap; one timer check still clicks by dispatching an event. (116)
- The tree screen's top padding applies to every tree; the list's height cap was judged at the two check sizes only; with a long list open the scene shrinks on wide (also above); the blossom and tag checks press centres only. (119)

**A heavy board**
- The wide 500-thing pan sits right at its limit: in five runs on unchanged code its 95th percentile was 16.8, 33.3, 33.3, 49.9 and 50 ms against 34. The limit was kept; making the pan lighter is the real answer.
- On a 500-thing board with the processor slowed, "See it all" fills in during the flight (see "Good to know"). (124)
- The fast-pan check gives text things low heights, so a thing barely on screen could be late without being counted; pans are made with the wheel, not a finger; the standard pan's frame numbers join two halves around a screenshot. (125)
- The board's refresh while moving has no minimum gap, so above about 8,000 px a second React can render every frame; it also refreshes when zooming in, where nothing new shows. (127)

**Found while the final fixes were reviewed**
- The room check closes its database when another tab resets the app mid-check, so the "no room" line can show wrongly until the next pause in changes.
- When room returns, the whole-board write adds one row that y-indexeddb's own count does not know about, so its tidying of old rows happens one write late. Harmless.
- The open check (`deviceAllows`) opens the probe database without a version, which creates it if it is missing. On a full device where that database is missing but a board is saved, the board could still open as a fresh "cannot be kept" sheet. Unlikely: every board open creates it, and starting over deletes both together.
- A board made before leaf ids became board ids keeps its old random id, and a tab left open from before that change can still orphan it in the old way.
- Starting over (`resetAll`) does not delete the board databases of tasks that have no stored board id.
- The card being written is drawn over Taper's on-paper scrap as well as over him, where they meet.
- Far out, an area's name wins over ink lying on it, but not over a string's wider press margin.
- The wide check "typing twelve lines into a card he stands beside" passed before the code changed, so on a wide screen Taper stepping aside, and the card being drawn over him, are not proven by a check; the phone check proves both.
- The full-device stand-in in `board-safe.cjs` cannot make the whole-board write fail in the browser; that case is covered by a unit test only.
- A real mouse drag in the headless browser never navigates away, so the drop lines check that the drop was cancelled rather than that the page stayed.

**The checks and the size of files**
- board.cjs's "Back to" button search also matches the "Back to my notes" toggle. (42)
- Board.tsx is now 863 lines; its string helpers and its inking could move to their own files. (77)
- tools/checks/board.cjs is 1,795 lines, with seven sections already moved beside it (ink, timer, map, taper, tree, heavy, safe); more could follow. (71)
