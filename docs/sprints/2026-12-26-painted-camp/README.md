# The painted camp

The owner, 26 December: "Repaint the camp", so it matches the new opening. **Shown as pictures, waiting for their yes. Nothing in the app has changed.**

- The six ordinary trees become the six places they open into (Stag, Turtle Island, Library, Waterfall, Sky Harbour, Song Tree), standing small in the valley.
- An open task is a glowing leaf, a finished one a white flower. Signs are dark mossy wood. The bar and buttons keep their shape and lose their orange.
- `before-after-*.jpg`: today and painted, same trees. `grows-*.jpg`: first night, two trees, six trees.
- `mockup/`: how the pictures were made (`prep.py` cuts the pieces, `camp.html` holds every position, `shoot.cjs` takes the pictures).
- Paintings at full size: `assets/art/camp/painted/`. 16 paintings, 32 credits.

For the build: a tree's place comes from `tree/which.ts` (`placesFor`), not its colour, so two trees can be the same place and positions belong to planting order. Nothing is lit for one spot any more; warmth and mist are added by code. The three poses of the wizard line up within 2 pixels at full size. Everything the camp does now has to carry over: hut windows lighting up, the wrong shadow, the constellations, the beacon, animals moving in with their tags, the gust, the eyes, the light that reaches further. The opening should end on the same picture the camp begins with.
