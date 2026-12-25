# Target keyframes

These eight 1080×1920 PNGs are **visual targets** rendered from the reference
implementation (`reference/src/draw-frame.js`) after the visual system existed.
They are not independent human art, not external stock, and not textures used by
the reference. The reference never reads this directory.

Production order:

1. concept, copy, `inputs/content.json`, `inputs/design-tokens.json`
2. `reference/src/draw-frame.js` (renderer)
3. these target frames, rendered by `scripts/export.mjs`
4. the reference MP4, from the same frame function

Use them to judge composition, hierarchy, palette, safe area and type scale. Do
not paste them into the canvas, and do not treat them as proof of an independent
pre-production design source. The task prompt explicitly says this. If a buyer
requires independently authored input imagery, this package does not claim it.
