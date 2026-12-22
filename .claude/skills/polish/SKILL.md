---
name: polish
description: Take one screen or thing in Prodty that feels off, flat or cheap and make it feel premium, at both sizes. Use when the owner types /polish or says something looks weird, static, unpolished or out of place.
argument-hint: <what feels off, e.g. the bottom bar>
---

# Polish: $ARGUMENTS

One thing, done until it feels right. No meeting.

1. **See it.** Open the app at 1440x900 and 390x844 and look at the thing in every state: resting, touched, busy, empty, full. For anything that should move, look at several frames.
2. **Say why it feels wrong.** Load the `frontend-design:frontend-design` skill and read `docs/owner-taste.md`. Name the causes in plain words ("the campfire is next to it but doesn't light it"), not the symptom ("looks flat"). If you cannot tell what the owner dislikes, ask one question with pictures.
3. **Mock it.** One `art-director` helper makes a before and after at both sizes. If there is a real choice of direction, two versions. Show the owner and **wait for a yes.** Skip the wait only when they told you exactly what they want.
4. **Build it.** One `builder`. It may change only this thing and what it directly sits on.
5. **Check it.** `looks-checker` and the quick checks at the same time: `node tools/checks/run.cjs <scratch folder> <names it touches>`. Add one `reviewer` only if behaviour changed, not just looks.
6. One round of fixes. Look at it yourself at both sizes. Commit, push, update the preview (`docs/handoff.md`), and show before and after.

What usually makes something feel cheap here, roughly in order: the scene's light ignores it; it has no weight or shadow; it does not answer a touch within a tenth of a second; it is one picture repeated; it is made of nothing in particular; it moves on a perfect loop; it is crowded or lost in empty space.

Motion: answer a touch at once, move with weight and a small settle, never repeat exactly, and stay calm with reduced motion. Moving `transform` and `opacity` is cheap on a phone; animating blur, filters or large shadows is not.
