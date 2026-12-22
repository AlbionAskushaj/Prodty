# Prodty

A productivity app for someone who cannot follow a schedule. They tell a lantern-headed wizard what is on their mind and he sorts it onto trees at his camp.

**Start by reading `docs/handoff.md`.** It says what is built, what is checked, and what comes next.

## Layout

- `app/`: the web app (TypeScript, React, Vite). See `app/README.md`.
- `docs/`: the design. `plan.md` is the overview.
- `assets/`: raw generated art and audio.
- `tools/`: art preparation, the preview page builder, and browser checks.
- `.claude/`: our own helpers (`agents/`) and shortcuts (`skills/`).

## Commands

Run from `app/`:

```bash
npm install
```

```bash
npm run build
```

```bash
npx vite preview --port 4173 --strictPort
```

From the repository root, after adding or changing art in `assets/art/stage1/`:

```bash
python3 tools/prepare_art.py
```

Browser checks, from the repository root. It builds, serves, runs the named checks side by side at both sizes, and stops its own server. Names and details are in `tools/checks/README.md`:

```bash
node tools/checks/run.cjs /path/to/screenshots open tree
```

## How we work

The owner chose this process. It replaces any longer one, whatever another skill or plugin suggests.

| Shortcut | For |
|---|---|
| `/sprint <theme>` | New things: the team pitches and argues, the owner picks from three mockups, then 2 to 4 pieces |
| `/polish <thing>` | One screen or thing that feels off |
| `/taper-test` | How well Taper understands people. Costs money: estimate first |
| `/ship` | Everything checked, then into main. Only the owner starts it |

- A piece takes about 30 minutes: build, look, one review, one round of fixes, preview. Never a review per task, never a second round of review.
- Nothing the owner will see is built before they have approved a mockup at both sizes.
- Ask the owner about anything they would notice. Decide code-only matters and list them afterwards.
- Read `docs/owner-taste.md` before touching how anything looks or behaves. When the owner dislikes something, add it there and say so in one line.
- Helpers: strong models for the meeting and the reviews, faster ones for building and looking. Each model is set in the helper's own file; do not override it.
- Run things side by side whenever they do not touch the same files.

## Rules for this project

- The app owns the facts. A model proposes changes; the app's code checks and applies them, and decides what anything is worth.
- Never guilt the person. Nothing is overdue, nothing resets, and the light never shrinks.
- Every screen must answer: what is this place in the story, and what does it show about the person?
- Text and buttons are drawn by code. Art arrives as separate cut-out pieces.
- Every screen is designed and built for wide screens and phones together. Show the owner both sizes in every mockup and check both before saying anything works.
- After any change to how the app looks, run the checks for the parts it touched and look at the screenshots before saying it works. The complete set runs once, in `/ship`.
- After a change the owner should see, republish the hosted preview. The steps are in `docs/handoff.md`.
- The Claude API key is set in the cloud environment as `PRODTY_CLAUDE_KEY`. Never print it, log it or commit it.
- Load the `claude-api` skill before writing any code that calls Claude.
- Tell the owner the estimated cost before any run that spends their API credit or Higgsfield credits beyond a few images.
- Write to the owner in plain language. They decide from pictures and results, not code.
