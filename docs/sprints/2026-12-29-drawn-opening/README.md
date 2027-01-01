# The opening, drawn (29 December)

The owner found the painted opening "blury" and "too ai generated" and asked for a triple-A feel: erosion noise, PBR materials, wave shaders, atmospheric scattering, volumetric clouds and motion blur, in a custom Rust engine if needed. The first, realistic try was "way too realistic": it must be "high quality, but still cartoony/ parchment feeling story in a way".

**The owner chose Look 2, "The page wakes" (30 December).** The lantern moment is in the app: `app/src/opening/leaf.ts` runs it and `app/src/opening/drawn/` draws it. Then: "Its just not obvious you have to hold down on the lanter": a ring that fills and a note now say so from the first second. The walk, the fire and the letter are still the painted ones; the fireside drawn the same way is the next piece, and needs a mockup first.

- `look-1-painted-night.jpg`: a full storybook painting, dark until the lantern lights.
- `look-2-the-page-wakes.jpg`: a pen drawing on parchment; breathing on the ember paints the colour in.
- `play/play.html`: both, playable (hold to breathe). Built from `play/src/` with three.js and esbuild.

## Why the old one is blurry

`play.ts` caps the picture at 1.5 dots per point (a Mac shows 2), and `tune()` drops it to 0.72 and then 0.5 of that when frames are slow and never raises it again. The paintings are also only 2048 (lantern) and 1586 (camp fire) wide.

## How the sketch is drawn

A real 3D place, no pictures. Eroded mountains (`bake.js`), clouds ray-marched into a sky map, 48 summed waves, and motion blur from the camera's movement. `ink.js` lights it in flat washes with pen hatching, then adds outlines, paper and the edge of the page. Outlines and paper always draw at the screen's full sharpness; only the colour under them may soften on a slow machine, and it recovers. The realistic materials (`mats.js`, `post.js`) are mostly unused leftovers from the refused try; the vertex shaders, shade and mist passes are still used. The scattered-light sky is computed but the drawn sky does not use it.

Not measured: speed on a real graphics card or phone.

## The fireside (mock, 1 January 2027): waiting for the owner's yes

`look-3-the-fireside.jpg`: three moments at both sizes, drawn live in the same 3D world as the lantern page. His flame lights and colour spreads a little round him; the fire catches and colour spreads from there; then the whole page, with the letter and the note snail's note (the app's real ones).

Nothing in the app has changed. `fireside-sketch/` holds the source of the mock: `cast.ts` (the wizard, log, fire, kettle, cups, pack, fox), `sdf.ts` (soft shapes into meshes), and `changes.patch` (what it changes in `app/src/opening/drawn/`).

For the build:

- On a wide screen the note sits 92 px further right than it does in the app today, so that it clears the fire.
- The fox sleeps at his feet, not beyond the fire, so that it is seen whole at both sizes.
- On the phone there is no room for his pack, and the second cup is behind his knee. Bring the cup into view.
- Still to design: how he moves (breathing, sipping, turning his head), the walk in, and the goodbye after the letter is sent.
- Not measured: speed on a real Mac or phone. The lantern page and the fireside must not both be held at once.
