# Design pages

Each design page is an ordinary web page in a folder here. The site shows it inside the order and does the rest: versions, the glowing picture for the customer, the laser files and the approval.

## Add one

1. Copy `_template/` to a new folder, such as `quote/`.
2. Add it to the list in [index.ts](index.ts). `options` are the fields each lamp type can give a starting value.
3. Change the form in `index.html`, and `draw` in `page.js`, which turns the fields into an SVG.
4. Run `npm run dev`, open an order and choose the new page.
5. On the site, open **Lamp types** and add a lamp type that uses it.

Never change a `slug` once it is used, because saved designs refer to it.

## What visitors see

The owner can open a design page to visitors under **Website**. They get the same page, with the class `visitor` on its body. Give everything that only the workshop needs, such as sizes, the tab and mirroring, the class `workshop`: visitors do not see it. Group long forms with `<details open><summary>`, as in `name-lamp/`. A page that starts jobs on the server also needs its `slug` in `JOBS`, in `src/app/api/studio/[job]/route.ts`.

`asks` in [index.ts](index.ts) lists what the order form of the shop page asks for.

## Rules for the drawing

- One unit is one millimetre: `width="150mm"` with `viewBox="0 0 150 ..."`.
- **Engraving:** filled shapes, lines or text. Never black (the Epilog driver cannot map it) and never red.
- **Cut:** `fill="none" stroke="#ff0000" stroke-width="0.0254"`.
- Only the fonts in [../fonts/fonts.json](../fonts/fonts.json).
- Write colours, strokes and fonts as attributes, not as styles or classes.
- Keep a message at least 10 mm from the sides of a sheet: a wooden stand covers them. `map-sky/` does it by itself; a test checks it.

The server converts text and lines to shapes and refuses a file that breaks a rule.

## Examples

[examples.json](examples.json) lists the examples shown beside the design page and in the public gallery. Each has a `slug`, the `studio` it belongs to, an `occasion` (see `MOMENTS` in [index.ts](index.ts)), a `title`, a `text` and the `state` that `getState()` returns. Its picture is `examples/<slug>.webp`, made by `npm run examples` with the light `#ffcf94` on `#14110d`; the site shows it in the shop's own light.

To add one, copy a line, give it a new `slug` and `title`, change the `state` and run `npm run examples`. It draws every example without a picture, with the same check as for an order; `npm run examples -- paris` draws one again. Then run `npm run live` (or `npm run live -- paris`) for the live preview, below.

The shop is in Canada, so Canadian places come first in the file: a test checks the first three lamps of every occasion. Show the whole country, from coast to coast to coast, in English and French. Lamps from elsewhere come after them, because many people here also have a home abroad. Do not use Indigenous art, symbols or words as decoration.

Use only made-up names and public places, never somebody's home. Never use a customer's design. Every `title` must be different, because customers order by it (`Style: Paris`).

## Pictures of the choices

[choices.json](choices.json) lists the pictures of the choices on `/examples`: every option of one setting, side by side. Each has the `example` it starts from, `base` settings for all its cells, and a label and settings for each cell. With `field`, a test checks that no option of that field is missing.

After changing a font, an option or this list, run `npm run choices`, or `npm run choices -- fonts` for one picture. It draws them with the design pages themselves and needs Chrome on this computer.

### Few choices first

Too many choices make people put off a decision, or doubt it afterwards, above all when the options are hard to compare and they do not know yet what they want. So the page follows these rules:

| Rule | Why | Where |
|---|---|---|
| Ask who it is for, then the occasion, not which product | Visitors know both already. Many occasions in small groups are easier than one long list | `MOMENTS` in [index.ts](index.ts), `occasion` of each example |
| "Not sure yet" is an answer, and the first one | Nobody has to decide to see lamps. It shows one of each occasion | `chooser.tsx` |
| Show three lamps, and three more at each click | There can be many examples without a wall of them | `chooser.tsx`, **Examples shown at once** in the settings |
| Start from a finished lamp, with one suggestion | Adjusting is easier than composing | `examples.json` |
| Show their own words at once | It becomes their lamp | `src/app/examples/chooser.tsx` |
| A second line is optional, and only for lamps that have one | Names or a date make it theirs. Without it, the names of the example disappear as soon as they write a message | `chooser.tsx` |
| Name fonts by feeling | "Romantic" says more than "Great Vibes" | `FEEL`, `FIRST_FONTS` in [index.ts](index.ts) |
| Every question has an answer already | Doing nothing is always safe | `chooser.tsx` |
| End clearly, with a text to copy | A finished choice is not doubted | `asks` in [index.ts](index.ts) |

Only the settings with `"main": true` in `choices.json` are asked (`"for"` says for which lamps); all others are behind one button. A test allows five answers to who it is for, five occasions for each, with at least three examples, five fonts and, for each lamp, two more questions with five options. To add something there, take something else away.

### The live preview

What a visitor types or chooses is on the lamp at once. `npm run live` prepares one small file for each example, `live/<slug>.json.gz`: its streets, or its cloud, for every answer of the two main questions. The browser draws from that with the engine of `map-sky/`; for a cloud, it puts the new name in the place of the old one. No job runs on the server and nothing that is typed is sent. If something fails, the picture stays as it was. The owner can switch it off in the settings: **Examples: show the changes on the lamp at once**.

Run `npm run live -- <slug>` after changing an example, and delete `live/` and run `npm run live` after changing a main question in `choices.json`; a test checks it. It fetches streets slowly, because the OpenStreetMap servers refuse many requests at once. If it stops with error 429, wait a few minutes and run it again.

### What makes a lamp personal

People do not buy a map, but a memory or a bond. Each example follows at least one of these ideas:

| Idea | On the lamp |
|---|---|
| **Memories hang on a place and a moment** | The exact spot and minute, not a general symbol: `becamemom`, `bridge` |
| **A question brings back a memory** | The `cue` under each occasion, for who does not know what to write |
| **A small detail says more than a big word** | "You held on until I could ride", not "Best dad" |
| **A gift speaks about the bond** | Words between two people: "you", "we", "still us" |
| **Names and roles are part of who we are** | What the family really says: `nonna`, `maman`; or a new role: `doctor` |
| **Rites of passage** | Wedding, birth, graduation and moving away have a before and an after: `nextchapter`, `goodluck` |
| **People can belong to two places** | Both homes on one lamp, and words in their own language: `twoplaces`, `havana` |
| **A bond goes on after a loss** | Calm letters, present tense, no date of death, no cheerful shapes: `stillshining` |
| **One thing to look at first** | One pin, one message, then small text |

Show many kinds of families, names and languages, and do not guess who loves whom. These are design ideas, not measured results: only your own orders show what works.

Keep it honest: no invented popularity, no countdowns and no "only 2 left". "Our suggestion" is an opinion, and that is what it says.

## Without the simple form

A page may be anything, such as `map-sky/`. It only has to set `window.Studio`:

| Function | Does |
|---|---|
| `ready` | A promise: the page has loaded |
| `begin(options, wishes)` | Starts a new design from the lamp type's options and what the customer wrote |
| `getState()` | Returns everything needed to open the design again, as plain data |
| `setState(state)` | Opens a saved design |
| `useStyle(state, wishes)` | Takes the look of an example and keeps the texts, places and sizes. Returns a note for the owner, or nothing |
| `setLight(color)` | Optional. Shows the preview in this light |
| `exportDesign()` | Returns `{ svg, widthMm, heightMm, texts, mirrored, warning }`, or a promise of it |

Scripts must be in their own files, because the site does not allow scripts inside a page.
