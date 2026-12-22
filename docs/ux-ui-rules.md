# UX and UI rules

[Version française](fr/ux-ui-rules.md)

Design choices of the table. Rules of the game and how the coach decides: see [architecture.md](architecture.md).

## Pages

Accueil (home), S'entraîner (exercises and lessons), Avec le coach, Partie libre, Stratégie. The home page resumes a deal in progress.

## One screen

Everything needed to play fits in the window, without scrolling the page. From top to bottom:

1. **Status bar**: whose turn it is, the suit led, contract and taker, called card at 5 players, deal and trick number.
2. **Felt**: it takes the remaining height. Each seat shows its name, its badges (dealer, taker, partner once public), tricks won, announced handful and, during the auction, what was said. The trick is grouped in the centre, each card on the side of its player. The winning card is marked on the seat and card, never by a box covering something. A completed trick can be collected with a click. The dog appears there when it is shown; during the discard, the chosen cards are there with the points they put aside, and a click takes one back.
3. **Action bar**: the only place for the current action. It keeps a steady height so that the hand does not jump.
4. **Hand**: always fully visible, as a fan that overlaps more when cards are many. One row on wide screens, several rows on narrow ones. Rank and suit of a covered card stay readable.

On very low windows or high zoom the page may scroll: nothing is clipped.

## Side panel

Tabs: Coach, Score, Plis (tricks), Réglages (settings). The panel can be collapsed on wide screens. Under 1000 px it opens as a bottom sheet from a tab bar.

The coach shows only what helps now: bidding estimates, suggested called card, suggested discard, ranked cards, or the review of the card just played, which compares it with the advised one.

In "Avec le coach", the advice on the bid, the call and the discard is shown directly. In "Partie libre", it appears only after "Demander au coach". Under 1000 px, where the panel is closed, the hint is one line in the action bar, and "Pourquoi ?" opens the panel. The settings can reduce or switch off the coach.

## Interaction

- With a mouse, one click plays. On a touch screen, the first tap raises the card and the second one, or the button, plays it.
- With a keyboard, arrows move inside the hand and Enter plays.
- A blocked card stays focusable, is dimmed, keeps its name and gives the rule when chosen.
- An action that would lose a deal in progress asks for confirmation in a modal dialog. So does changing the number of players or starting a new match when a score sheet would be lost. Dealing again and starting a new match live in the settings.
- At the end of a deal the main action is the next deal; replaying and comparing with the coach are secondary.

## Rendering and accessibility

- Only the regions whose content changed are redrawn; focus, scroll position and open sections are kept.
- At the table, one live region announces turns, cards, tricks and errors.
- A button that cannot be used yet, or whose result is being computed, uses `aria-disabled` rather than `disabled`, so that the focus is never lost.
- Skip link, one `<main>`, one `<h1>` per page, visible focus, contrast of at least 4.5:1, targets of at least 24 px (44 px for main actions), reduced motion respected.
- Information is never given by colour alone: suits have symbols.

## Cards

A card with an image in `assets/cards/` shows it, with a solid index in the corner. A card without one keeps its drawn face.

## Checks

```bash
npm test
```
