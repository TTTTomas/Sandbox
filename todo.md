# Cube Trainer — todo

## Training features
- [x] **Practice mode**: show the case, hide the algorithm; Hint reveals one move, Show algorithm the rest.
- [x] **Random drill**: random case from the groups you pick; Knew it / Again marks cases learned; progress saved on the device, per puzzle.
- [ ] **Case pictures**: small top-down diagram per case in the case list (recognition is visual, not text).
- [ ] **Recognition view**: the default angle hides back/left stickers (e.g. case 1: the white sticker faces the back). Consider a second view or the diagrams above.
- [ ] **Algorithm phases**: show where the pair is built and where it is inserted.
- [ ] **Alternative algorithms**: hand-picked favourites next to the solver's pick. Some solver picks are R2-heavy (cases 30, 39) and differ from common F2L sheets. Swap freely: `npm test` checks every algorithm.
- [ ] **Slot selector** (front-left, back-right, back-left) as the physically meaningful version of the hidden Mirror toggle.

## Puzzles
- [x] **Skewb beginner**: the speedcube.com.au 4-step guide (step 1 intuitive and collapsed, then 5 cases in the guide's own arrow notation, held white bottom).
- [ ] **Skewb L2L held white bottom** (decided: keep white top for now): held white top which puts the first layer around WCA's fixed corner so every case starts and ends in the same orientation. White bottom is possible, but then some cases end with the whole puzzle turned (or need a regrip in the algorithm).
- [ ] **Skewb case names**: the 136 last-layer cases are grouped by corner orientation and bottom centre; add the names/numbering used by Sarah's Intermediate resources so they match outside material.
- [ ] **Skewb algorithms**: the solver picks optimal ones (fewest B and U turns); swap in favourite algorithms where they differ (`npm test` checks them).
- [x] **Skewb look**: rounded piece edges and corners like the 3x3.
- [x] **Pyraminx**: last 3 edges (5 cases), WCA notation, yellow bottom / green front; step 1 intuitive.
- [x] **2x2**: beginner method (intuitive first layer, 7 OLL + 2 permutation cases), white bottom.
- [x] **2x2 Ortega**: advanced method (intuitive white face, 7 OLL + 8 PBL); bottom-only PBL cases use x2 + the top-layer algorithm (whole-cube rotations x, y, z added to the cube engine and model).
- [x] **2x2 CLL**: advanced method, all 42 cases (7 shapes + 2 oriented), algorithms from a solver (`tools/gen-cll-cases.js`, shortest comfortable in R/U/F), auto-generated recognition text (what the top stickers on each side show).
- [ ] **CLL: popular algorithms**: some solver algs differ from the common CLL lists; offer the well-known ones (or a choice) per case. Case pictures would help CLL recognition most.
- [ ] **More puzzles / methods**: each is a plug-in (`puzzles/<id>.js` rules + cases, a model in `models.js`, a test file). E.g. 2x2 EG, 3x3 beginner.

- [x] **Designs**: Stickers (black body, inset stickers) or Stickerless (coloured plastic) in settings; Skewb centre plates with strongly rounded corners.
- [ ] **Stickerless Skewb centres**: the edge of each rounded centre plate looks slightly ragged (the per-vertex colour boundary); colour by face, or add vertices along the boundary.
- [ ] **More designs**: e.g. white body with stickers, or a custom colour scheme.

## Technical
- [ ] Replace the Phosphor icon font (CDN) with inline SVGs for the ~8 icons used.
- [ ] Decide on three.js: keep the unpkg import map, or vendor a pinned copy into the repo (no CDN dependency).
- [ ] Remove dead code if the features above don't use it: hidden Mirror toggle, hidden case search.
- [ ] Move the trainer into its own folder or repo (it shares the repo root with an unrelated SproutCore app, and GitHub Pages publishes both).
- [ ] Replace the manual `?v=N` cache-busting with one version constant or a tiny build step.
- [x] Wrap `localStorage` calls in try/catch (some private-browsing modes throw).
- [ ] Add `aria-label`s to the icon-only buttons.
