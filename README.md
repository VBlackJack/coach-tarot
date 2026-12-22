# Coach Tarot

[Version française](README.fr.md)

Coach Tarot is a web application to learn French Tarot: exercises, guided situations and complete deals against the computer, with a coach that explains its advice. The interface is in French.

Play online: https://vblackjack.github.io/coach-tarot/

<img src="docs/images/table-desktop.webp" alt="The table on a computer during a trick: the cards played in the middle, the hand at the bottom and the coach panel ranking the playable trumps" width="640"> <img src="docs/images/table-phone.webp" alt="The same moment on a phone: the trick, the coach advice on one line and the hand on two rows" width="180">

## What you can do

- Play matches at 3, 4 or 5 players, with a rotating dealer and a score sheet, in "Avec le coach" mode (advice at every step) or "Partie libre" (advice on request).
- Replay a deal, and compare your result with the coach playing your hand on the same cards.
- Work through nine guided situations (four of them in defence) and short strategy lessons.
- Train without limit on three exercises: playable cards, bidding, counting a trick.
- Set the opponents' speed and level, how much the coach helps, and the card size.

## What the coach does, and its limits

- For each legal card it plays complete simulated deals to the end, using only what you are allowed to know: your hand, the tricks, the shown dog, handfuls and discarded trumps. It never reads another hand or the hidden partner.
- It ranks the cards, gives the reason for its first choice and marks cards it cannot tell apart as equivalent.
- At the auction it estimates how often each contract would succeed. On the discard it compares several plans.
- These are estimates from a limited number of simulated deals, with a simplified way of playing. They can be wrong, more so early in a deal.
- The coach does not read or send signals between partners.
- Comparing one deal with the coach proves nothing about who plays better: luck in a single deal is large.

## Rules

The reference is the official text of the French Tarot Federation.

Implemented:

- one round of bidding (Petite, Garde, Garde sans, Garde contre), the player on the right of the dealer speaks and leads first;
- dog shown to everybody on Petite and Garde, discard rules, trumps shown when they have to be discarded;
- at 5 players: called king (or queen, knight, jack) before the dog, secret partner, opening lead restriction;
- following suit, trumping, overtrumping, the Excuse and its compensation, including in the last trick;
- handfuls, Petit au bout, unannounced slam, Petit sec (the deal is cancelled), scoring with bouts and half points.

Not implemented: the announced slam. There is also no multiplayer and no English interface.

## Run locally

Double-click `index.html`, or serve the folder with any static server, for example:

```bash
python -m http.server 4173
```

then open http://127.0.0.1:4173/. There is nothing to install and nothing to build.

## Offline

When served over HTTP or HTTPS, the application can be installed and keeps working without a network. Opened from a file, it needs no network either, but cannot be installed.

## Privacy

Everything stays in your browser: settings, statistics and the deals in progress are saved in local storage. There is no account, no server of its own and no tracking. Clearing the site data erases your progress.

## Code

| Path | Content |
|---|---|
| `src/core/` | rules, game, match, storage, simulation engine, coach, exercises |
| `src/ui/` | pages, table, panels, events, rendering |
| `src/content/` | lessons and guided situations |
| `src/locales/fr/` | every text shown to the player |
| `styles.css`, `styles/` | styles |
| `assets/cards/`, `icons/` | card images and application icons |
| `tests/` | tests, plain Node |

The scripts are classic scripts sharing one global scope, loaded in the order given by `index.html`. More in [docs/architecture.md](docs/architecture.md) and [docs/ux-ui-rules.md](docs/ux-ui-rules.md). History: [CHANGELOG.md](CHANGELOG.md).

## Tests

With Node 24, no dependency:

```bash
npm test
node scripts/set-version.mjs --check
```

## Release

1. Move the `Unreleased` entries of `CHANGELOG.md` under the new version.
2. Run `node scripts/set-version.mjs <n>`, with `<n>` higher than the current one. It updates the asset queries and the service worker cache name.
3. Run the two test commands, then merge into `main`: GitHub Pages serves the repository root.

## Licence

Apache License 2.0, see [LICENSE](LICENSE). Copyright 2026 Julien Bombled.

The colour theme reuses the palette slots of ThemeForge Magellan by Julien Bombled (Apache 2.0), adapted for this interface.
