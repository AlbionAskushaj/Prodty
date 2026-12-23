# Mockup brief: the tree up close

The owner chooses from pictures, so this must look like the finished app, not a sketch. Read `/home/user/Prodty/docs/sprints/2026-12-23-tree-up-close/brief.md`, look at its `now/camp.png` (the camp you have just come from: match its light, colour and depth), then your direction below.

**The place.** You have walked up to one tree, School, a rust-orange oak, at night. It is the same oak as in the camp, now so near that it fills the window to its edges. Light comes from the campfire and from Taper's lantern. Night-blue shadow side, warm lit side, haze and the dim valley behind, dark leaves close to us at the edges. No oval, no empty third, no phone strip on the wide screen.

**Make** `<your folder>/index.html`: `#wide` (1440x900) and `#phone` (390x844), each a complete screen, `overflow: hidden`, one above the other.

**The tasks**, the same in all three mockups, all 20 readable at once at both sizes, none covering another, none cut off:
1 Study for the quiz (Thursday, 2 of 4) · 2 Email the registrar · 3 Essay outline · 4 Email Dr. Shah about the essay · 5 Return library books · 6 Past paper 2 · 7 Make flashcards · 8 Ask Sam for notes · 9 Lab report (Friday) · 10 Pay the lab fee · 11 Read chapter 4 · 12 Group project slides · 13 Find a quiet room · 14 Sign up for tutoring · 15 Print the lab sheet · 16 Book the exam seat · 17 Fix my bibliography · 18 Watch lecture 9 · 19 Buy a calculator · 20 Move the Tuesday class

Each is a pale wooden tag hanging by twine from a real twig or bough: dark ink words, 15 px or more on the phone, 16 px or more wide, at most two lines. Different slats, small tilts, cast shadows, the odd sprig. Not buttons in rows. A due word is plain ink, never red or orange. No "unsorted" pile, no counts of what is left.

**Also on screen:** 420 embers sign top left, a way back to camp, the name School carved or hung as part of the place, sound button top right, Bill's one spoken line, the "Tell Bill..." bar at the bottom (copy the look from `now/camp.png` and `/home/user/Prodty/app/src/`). Nothing overlaps them. On the phone what you touch most is within thumb reach.

**Art** in `../art/cut/`:
- `boughs-wide.webp`, `boughs-phone.webp`: the bare oak close up, with boughs and a hollow.
- `leafmass-1..6.webp`: oak foliage masses, to put over and behind the boughs.
- `slat-1..12.webp`: blank wooden tags with twine.
- `palm.webp` (Taper's open hand close up), `pale-hand.webp`.
- `taper-standing-palm.webp` (standing, one palm open), `taper-speaking.webp` / `taper-sitting.webp` (seated on his log, second cup), `headless.webp` (seated, sipping, no head), `head.webp` (his lantern head alone), `flame-0..2.webp`, `campfire.webp`.
- `bg-valley-*`, `bg-forest-*` day and night, `fern-*`, `grass`, `rocks`, `bush`, EB Garamond fonts.
Colour things for night with CSS filters or canvas, with a warm copy masked towards the light. Every light touches everything near it.

**Freeze the one moment** your direction names, mid-action, so a still picture explains it. A cursor or a finger dot may show whose hand it is. Let the motion that matters run (transform and opacity only).

**Check it yourself.** Screenshot both elements with Playwright at deviceScaleFactor 2 as `wide.png` and `phone.png` in your folder, after 2.5 seconds. LOOK at them. Pasted on? Words cut or covered? Fix, look again; three looks at most, then stop.

**Rules.** Write only in your own folder. Do not touch `/home/user/Prodty`. Do not generate pictures or spend credits. Aim for about 12 minutes. **Hand back** under 80 words: the two paths and the weakest thing about it.

---

## A. In the boughs (folder `a/`)
The tree keeps the order you gave it. It starts as one full crown; drag a tag to the trunk and a new bough grows under it. Tags sharing a bough are a group, and you may carve a name in the bark. Height means nothing. Touch a tag to Taper's lantern and it keeps a small flame wherever it hangs: this matters; nothing else dims. Finished things are in the trunk's hollow. Flick one into the campfire to let it go; the embers give it back.
**Freeze:** "Study for the quiz" mid-drag, twine swinging, over a dipping bough with "Exams" carved in it; "Past paper 2" and "Make flashcards" shuffle aside to make room. A second bough is carved "The essay"; the rest have no name. "Email the registrar" holds a flame. A faint warm glow in the hollow. Wide: trunk in the centre, Taper and the fire below. Phone: trunk on the left, tags two abreast, lantern and fire at thumb height.

## B. He hands you his head (folder `b/`)
Tap Taper's head and he unhooks it and gives it to you; his body sits down and drinks tea anyway. Now you carry the light, and shadows swing across the tree as it moves. Tap a tag while carrying: it turns gold and stays gold, this matters. Pause beside tags and they hop onto a string under the lantern; tap a bough and they hang there together. Carry one into the dark edge and a pale hand gently takes it: let go. Tap his empty collar to give the head back.
**Freeze:** the lantern in mid-carry among the boughs, by far the brightest thing, with "Essay outline", "Email Dr. Shah about the essay" and "Return library books" strung beneath it; "Study for the quiz" gold; long shadows thrown outwards from the lantern; every other tag still easy to read in dusk. The pale hand just visible at one dark edge. Headless Taper sipping at the lower left (wide), small at the roots (phone). On the phone the lantern floats above the thumb.

## C. Into his hand (folder `c/`)
All names hang on the tree. Tap one and it leaves its twine and settles in Taper's open palm, large. Up: it matters, and hangs gold by his lantern. Down into the fire: let go; whoof, he lifts his cup, and one ember keeps the words so you can call it back. Tap away: it goes home. Tap a second tag and twine ties the two together. Tap his empty hand when you are stuck and he picks one. Finished things are small glows among the roots.
**Freeze:** "Email the registrar" large and close in his palm, the campfire just below it, its empty twine still swinging on the tree. "Study for the quiz" gold by his lantern. "Essay outline" tied to "Email Dr. Shah about the essay" with twine. A few glows among the roots. Wide: the tree across the left and middle, Taper large at the right with his palm out. Phone: tags two across above, palm and fire big under the thumb.
