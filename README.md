# Golgol

A demo site for an invented brand of stacked potato chips in a tube, in nine flavours.
The tubes, their lids and every chip are real 3D, drawn in the browser by our own code. No video and no 3D library.

Open it at http://localhost:5201 (start the `all-sites` server first).

## What is on the page

1. **Opening.** A counter runs, a tube rises, its lid pops, chips fly and the page opens.
2. **Flavours.** Nine tubes on a turntable. Drag it, use the arrows or the dots, or tap a tube. The whole page takes the colour of the tube at the front. Tap the front tube and its lid pops.
3. **Pop the lid.** As you scroll, the lid comes off, the chips rise out as one stack and fan out like a hand of cards, then a counter runs to the number of chips in a tube.
4. **Stack them.** A small game. A chip slides over the pile; tap to drop it. Off-centre chips make the tower lean, and past a limit it falls. Your best tower is kept in the browser.
5. **Grab a tube.** Nine cards. Move over one and the lid lifts; tap the tube to spin it; + puts it in your pack.
6. **Build your 3-pack.** Three tubes slide into a carry sleeve. × takes one out. The button counts down.
7. **Roll the range.** All nine tubes lie on a shelf and roll when you drag it. Tap one to stand it up.
8. **Q&A**, a sign-up form and a footer.

## Files

| File | What it does |
|---|---|
| `config.js` | Every word, price and flavour. Change things here. |
| `gl.js` | The 3D engine that draws the tubes, lids and chips. |
| `art.js` | The tube labels, the drawn flavour pieces and the sounds. |
| `app.js` | How each part of the page behaves. |
| `styles.css` | The look. |
| `demo.js`, `demo-steps.js` | Demo mode: the page shows itself while you scroll. |
| `guide.html` | The prompts for the nine flavour pictures. |

## Flavour pictures

The site works without any pictures: it draws simple shapes itself.
Real cut-outs go in `assets/bits` as `peri-1.webp`, `peri-2.webp` and so on,
and `assets/bits/manifest.json` says how many each flavour has, for example `{ "peri": 5 }`.

## Demo mode

Press the Demo switch in the bottom right corner (or add `?demo` to the address), then just scroll.
Each part shows itself: a pretend cursor presses the buttons and a line of text says what the part does.
Touch a part yourself and its demo stops until you scroll away and back.

## Good to know

- Add a flavour by adding one entry to `flavours` in `config.js`. Its tube, card, table spot and shelf place appear by themselves.
- `?nointro` at the end of the address skips the opening.
- Nothing is sent anywhere. The basket and the sign-up form are for show.
- Golgol is not a real brand.
