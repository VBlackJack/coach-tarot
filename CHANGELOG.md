# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- Matches over several deals with a rotating dealer and a score sheet, replay of a deal, comparison with the coach on the same cards.
- Official rules that were missing: called king and secret partner at 5 players, shown dog, Petit sec, unannounced slam.
- Three unlimited exercises (playable cards, bidding, counting a trick) and four defence situations.
- Card images, PNG application icons, message when JavaScript is disabled.
- Apache 2.0 licence, French mirrors of the documentation, continuous integration, version script.

### Changed

- The coach evaluates each legal card on complete simulated deals using public information only. On the same 48 deals at 4 players, against the previous coach: +9.9 card points (+/- 1.7) and +32 points of contract success (+/- 7).
- Opponents use the same engine; bidding advice is based on an estimated success rate.
- The table fits on one screen: whole hand visible, one action bar, panel tabs Coach, Score, Plis and Réglages, keyboard and touch play, confirmation before losing a deal.
- A clicked card reaches the table in under 21 ms (334 to 416 ms before, measured in headless Edge on a desktop computer).
- The application is split into classic scripts under `src/`, with every text in `src/locales/fr/`.
- Games are saved in a new format; statistics and settings are kept.

### Fixed

- One round of bidding, the player on the right of the dealer speaks and leads first.
- Opening lead restriction at 5 players, Excuse in the last trick, Excuse compensation paid by the camp.
- Handful announced at the seat's own first card; three players are dealt four cards at a time.
- Hand hidden or cut off during the auction.
- Scores checked on 14,480 random deals against an independent scorer.
