# Architecture

[Version française](fr/architecture.md)

No build step and no dependency. Classic scripts share one global scope, so that the same files work from GitHub Pages, from the offline cache and from a double-click on `index.html`.

## Load order

`index.html` is the reference. A script may use at load time only what an earlier one defines.

1. `src/boot.js`: reloads the page if a script was lost on a poor network.
2. `src/core/i18n.js`, then `src/locales/fr/`.
3. `src/core/`: configuration, cards, then `src/content/`, rules, engine, coach, exercises, storage, game, match, state, actions, opponents.
4. `src/ui/`: action registry first, renderer last.
5. `src/main.js`.

A new script goes in `index.html` and in the precache list of `service-worker.js`, both with the version query. A test checks that the two lists match. The root `app.js` only reloads the page for an old cached `index.html`.

## Public knowledge rule

The interface, the coach and the opponents know only what a player at that seat may know. They never read another hand, the hidden dog, `calledPlayer` or `.team`: camps come from `publicTeam` and points from `publicScore`. At the end of a deal everything is public. `tests/no-leak.test.js` enforces this.

## How the engine decides

1. It builds a view from public information: own hand and discard, tricks, shown dog, handfuls, trumps discarded in the open.
2. It deals the unseen cards many times in ways that fit what was seen, such as a player who could not follow a suit. Camps are derived in each of these deals.
3. Every legal card is played out to the end on the same deals with the same random seeds, with a fixed playing policy.
4. Cards are ranked by expected score and chance of winning the deal. A gap smaller than the simulation noise is shown as equivalent.

The reasons given come from the same simulations. Bidding and discard use simulations of complete deals too. Opponents use the same engine with fewer deals and some randomness, according to their level. The work runs on the page thread, bounded in time.

## Add a text

Put the key in the file of its namespace under `src/locales/fr/` and call `t("namespace.group.name", params)`. A count uses `{ one, other }`. A sentence whose subject can be the user has `you` and `other` variants, read with `tSeat`. `tests/texts.test.js` refuses unused keys, unknown keys and French text left in the code.

## Add a card image

Add a WebP of 320x480 on ivory `#f8f3e4`, without text or border, in `assets/cards/`, named after the card id in lower case. List the name in `CARD_ART` (`src/ui/cards.js`) and the file in `service-worker.js`. `trump` is the ornament of the trumps without their own image, `back` the card back.

## Add an exercise

1. In `src/core/drills.js`: add the type to `DRILL_TYPES`, a pure generator driven by the random function it receives, and a grader.
2. In `src/ui/learning.js`: render the question and register its actions.
3. Add the texts to `src/locales/fr/pages.js`, check the saved statistics in `src/core/storage.js`, and cover the generator in `tests/drills.test.js`.

A guided situation goes in `src/content/scenarios.js`, with its texts in `src/locales/fr/content.js`. `tests/content.test.js` checks that the engine agrees with the card it teaches.
