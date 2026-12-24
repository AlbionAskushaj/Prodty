# Piece 3: Bill's lantern marks what matters

Approved in the clickable stag mockup (`stag/mockup/index.html`, picture `stag/wide-lantern.jpg`).

**What the person does.** Touches Bill's lantern head: he hands it over. His own lamp goes dark and the light is now in their hand: with a mouse it follows the pointer, on a phone it floats at the middle of the screen and goes to what they touch. It is the brightest thing on the screen, the wood and boards near it warm up, and every other board stays easy to read. Touch a board: it turns gold and stays gold: this matters. Touch it again: it does not. Touch Bill, or press Escape, and he has it back.

Gold means "this matters". It never means late or urgent, nothing else dims because of it, and nothing is said about what is not gold. It shows at camp too, as a golden leaf on that tree. Finishing something gold is no worth more: the app decides worth.

Keyboard: his lantern is a button; while it is carried, Enter on a board marks it. A screen reader hears "matters".

Bill, on taking it: "Mind the glass. Touch what matters." On getting it back: "He has slept through worse Mondays." is the stag's; each place has its own line.

## Parts

- Art and place: an `unlit` picture over his lamp in all six places, both sizes, both lights (`<Place carried>` fades it in and hides his own glow), and the carried lantern's own pieces.
- Saving: `Task.matters?: true`, `mark(state, id)` turns it on and off; closed and unknown tasks unchanged; the wizard's model never sets it.
- Hands: `tree/Lantern.tsx`; while carried, a press on a board marks it: no closer look, no drag, no opening.
