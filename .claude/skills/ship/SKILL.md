---
name: ship
description: Run every Prodty check, merge the working branch into main and update the preview. Only the owner starts this, by typing /ship.
disable-model-invocation: true
---

# Ship

The owner typing `/ship` is their go-ahead to merge this branch into main and push it, if everything passes. It covers nothing else.

1. **Clean start.** Everything committed on the working branch and pushed. If files are uncommitted, say which and ask.
2. **Bring in main:** `git fetch origin main`, and merge it into the working branch if it has moved.
3. **Everything, at the same time where it can be:** in `app/`, `npm test` and `npm run lint`; then `node tools/checks/run.cjs <scratch folder> all` from the project root. It builds, serves, runs the checks side by side and stops its own server. Run it in the background.
4. **If anything fails, do not merge.** Fix it if it is small and clearly ours, then rerun only what failed plus whatever the fix touches. Otherwise tell the owner what fails, in plain words, and stop. Never loosen a check to get through.
5. **Look** at the camp, a tree and a board at both sizes yourself.
6. **Merge:** fast-forward main if possible, otherwise a normal merge. Push main. Never force. Go back to the working branch.
7. **Preview:** update it from the merged code (`docs/handoff.md`).
8. **Notes:** `docs/handoff.md` says what is now true.

Then tell the owner, in under 8 lines: what is new since the last time, the check result, anything known to be wrong, and what to try first.
