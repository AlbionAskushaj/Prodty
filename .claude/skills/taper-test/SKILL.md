---
name: taper-test
description: Run Taper through the brain-dump test messages and show a score and his worst mistakes, after telling the owner the cost. Use when the owner types /taper-test or after a change to Taper's instructions, reply format or sorting.
argument-hint: "[quick | all]"
---

# Taper test: $ARGUMENTS

`quick` is about 15 varied messages; `all` is every case in `docs/test-set/cases.json`. With nothing given, use `quick`.

1. **Is there a runner?** Look for `tools/taper/`. If it is missing, say so: it is built as the first piece of the Taper sprint, because it must use the app's own code for turning a message into changes (`app/src/brain/`), not a copy. Offer to build it. Do not fake a score by reading messages and guessing.
2. **Cost first.** Load the `claude-api` skill for current prices. Work out the estimate from the real length of his instructions and the number of cases. Tell the owner in dollars and **wait for a yes.** Never print the key (`PRODTY_CLAUDE_KEY`).
3. **Run** once, with one `taper-tester` helper. Cases go side by side, a handful at a time.
4. **Show** the score beside the last one, the three worst mistakes in the owner's terms (what was typed, what he did, what he should have done), and the real cost.
5. Add one line to `docs/test-set/scores.md`: date, commit, which set, score, cost.
6. If the score fell, say which change most likely did it. Do not change his instructions in the same breath; propose it first.
