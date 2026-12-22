---
name: sprint
description: Run a Prodty sprint on one theme - the team pitches, attacks and revises ideas, the owner picks from three mockups, then 2 to 4 pieces are built, looked at, reviewed once and put in the preview one at a time. Use when the owner types /sprint or asks to plan or build something new in the app.
argument-hint: <theme, e.g. the living camp>
---

# Sprint: $ARGUMENTS

You are the **host**. You run the room, keep the time, and speak to the owner. The helpers never speak to the owner directly.

The point of a sprint is to take the app somewhere it would not have gone by itself. "The same screen, tidier" is a failed sprint.

## 1. Ask (before anything else)

Read `docs/owner-taste.md`, `docs/handoff.md` and the screens the theme touches. Look at the real app at both sizes; do not work from memory. Ask the owner what only they can answer, with the question tool, up to 4 questions. Skip this if they have already said enough.

Write the **brief**, under 200 words: the theme, what the owner said in their own words, what is there today, what must not change, screenshots' paths.

## 2. The meeting (about 10 minutes)

Seats: `game-director`, `art-director`, `scattered-user`, `engineer`, `vibes-guy`. Five helpers, three rounds, no more. Every answer has a word limit so the room stays sharp and the owner's limits last.

**Round 1, pitch.** Start all five in one message, each alone with the brief, so nobody copies. Each: its 2 best ideas (vibes-guy: 5), under 250 words. An idea is one concrete moment, not a mood.

**Round 2, attack.** Send every seat all the pitches, in one message to each (SendMessage, so they keep their own thinking). Each, under 200 words:
- the idea it would **kill**, and the real reason
- the idea it would **steal**, and what it would do to it
- for each vibes-guy idea: **laugh**, or **seriously**, with one line why
- one hole in its own pitch, after hearing the others

"I like all of these" is not an answer. Send it back once if you get it.

**Round 3, revise.** You choose the three strongest directions by this test: would the owner feel the difference in five seconds, would the scattered user still love it on day fifty, and can the first piece be built in 30 minutes? One of the three must be the bold one, carrying a vibes-guy idea that at least two others took seriously. Send each direction to the seat that fought hardest for it: answer the best attack against it and cut whatever did not survive, under 150 words.

If two of the three feel alike, replace one.

## 3. Three mockups

Start three `art-director` helpers side by side, one per direction, each making one mockup at both sizes in the scratch folder. Look at all six pictures yourself and send back any that would embarrass us.

Show the owner the pictures (SendUserFile), then ask them to choose. With each: two plain sentences on what it is, and the best thing the room said **against** it. Say which you would pick and why. Mention the idea that got laughed at the hardest; it is theirs to rescue.

**Stop here until they choose.** Mixing parts of two is normal.

## 4. Cut it into pieces

2 to 4 pieces, each about 30 minutes, each something the owner can see or feel by itself, best one first. Tell them the list in one line each and start.

## 5. Each piece

| Step | Who | About |
|---|---|---|
| Build | 1 to 3 `builder` helpers at the same time, each owning files no other one touches | 15 min |
| Look | `looks-checker`, while you run the quick checks | 5 min |
| Review | One `reviewer`. Add `safety-reviewer` beside it only if the change touches saving, login, sharing, the server or the person's data | 5 min |
| Fix | One round, by the same builder(s) | 5 min |
| Preview | You | 2 min |

- **Build brief:** what the person will see, the mockup's path, the files owned, what "done" looks like. Paste no history. Shared files (`App.tsx`, `index.css`) have exactly one owner; if parts cannot be separated, use one builder.
- **Quick checks:** `node tools/checks/run.cjs <scratch folder> <only the names this piece touches>`, after `npm test` and `npm run lint` in `app/`. Not the complete set; that is `/ship`.
- Start Look, the checks and Review together. They only read.
- **Fix** what is wrong for the person. Everything else becomes one line in `docs/board-known-faults.md` or the handoff. There is no second review and no second fix round. If a must-fix is still broken, tell the owner and ask.
- Look at the final pictures yourself at both sizes before saying it works.
- Commit and push to the working branch, update the preview (`docs/handoff.md`), and tell the owner what to try. Then start the next piece without waiting, unless they said stop.

**If a piece passes 45 minutes,** stop adding to it: put what works in the preview, say plainly what is missing, and make the rest its own piece.

## 6. Close

Under 10 lines to the owner: what landed, what was left out, what they should try, decisions you made that only affect code, and the best unused idea from the meeting. Add new unused good ideas to `docs/ideas.md`, one line each. Update `docs/handoff.md`.

## Decisions

Anything the owner would notice in the app: ask them. Anything only in the code: decide, and list it at the close.
