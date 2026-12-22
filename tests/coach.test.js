/*
 * Copyright 2026 Julien Bombled
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { loadApp, ROOT } = require("./helpers/load-app");

const app = loadApp();
const run = (code) => vm.runInContext(code, app);
const state = run("state");
const plain = (value) => JSON.parse(JSON.stringify(value));
const missing = () => Array.from(run("MISSING_MESSAGES"));

// Texts live in the locale files.
for (const file of ["src/core/coach.js", "src/core/engine.js"]) {
  const source = fs.readFileSync(path.join(ROOT, file), "utf8");
  assert(!/[\u00c0-\u017f]/.test(source), `${file} should hold no user-facing French text`);
  assert(!/\.team\b|calledPlayer/.test(source), `${file} should only know the public camps`);
}

function dealWithHand(ids, playerCount = 4) {
  const game = app.createNewGame("test", playerCount);
  game.phase = "bidding";
  game.players[0].hand = ids.map(app.cardById);
  return game;
}

const suitRun = (suit, ranks) => ranks.map((rank) => `${suit}-${rank}`);
const trumpRun = (from, to) => Array.from({ length: from - to + 1 }, (_, index) => `trump-${from - index}`);

const weakHand = [
  "trump-2",
  "trump-4",
  ...suitRun("hearts", ["1", "2", "3"]),
  ...suitRun("spades", ["1", "2", "3"]),
  ...suitRun("diamonds", ["1", "2", "3"]),
  ...suitRun("clubs", ["1", "2", "3", "4", "5", "6", "7"]),
];
const strongHand = [
  "trump-1",
  "excuse",
  ...trumpRun(21, 14),
  "hearts-R",
  "spades-R",
  "diamonds-R",
  "clubs-R",
  "hearts-D",
  "spades-D",
  "diamonds-9",
  "clubs-8",
];
const hugeHand = [...trumpRun(21, 8), "trump-1", "excuse", "hearts-R", "spades-R"];

// ---- bidding advice ----
const weak = app.biddingAdvice(dealWithHand(weakHand), 0);
assert.strictEqual(weak.desired, "pass");
assert.strictEqual(weak.recommended, "pass");

const strong = app.biddingAdvice(dealWithHand(strongHand), 0);
assert(["garde", "gardeSans", "gardeContre"].includes(strong.desired), `strong hand advised ${strong.desired}`);
assert.deepStrictEqual(Object.keys(strong.estimates), ["petite", "garde", "gardeSans", "gardeContre"]);
for (const estimate of Object.values(strong.estimates)) {
  assert(estimate.success >= 0 && estimate.success <= 1 && Number.isFinite(estimate.value));
}
assert(strong.reasons.length >= 3 && strong.reasons[0].includes("sur 100"));
assert.strictEqual(strong.stats.bouts, 3);

assert.strictEqual(app.biddingAdvice(dealWithHand(hugeHand), 0).desired, "gardeContre");

const memoGame = dealWithHand(strongHand);
assert.strictEqual(app.biddingAdvice(memoGame, 0), app.biddingAdvice(memoGame, 0), "advice should be memoised");
memoGame.bidding.highestContractId = "gardeContre";
assert.strictEqual(app.biddingAdvice(memoGame, 0).recommended, "pass", "nothing is above a Garde contre");

assert.strictEqual(app.chooseOpponentBid(dealWithHand(weakHand), 0), "pass");
assert.notStrictEqual(app.chooseOpponentBid(dealWithHand(hugeHand), 0), "pass");

// ---- calling a partner ----
function callDeal(ids) {
  const game = app.createNewGame("test", 5);
  game.players[0].hand = ids.map(app.cardById);
  game.taker = 0;
  return game;
}

const callHand = [
  ...suitRun("hearts", ["D", "9", "8", "7"]),
  ...suitRun("spades", ["R", "2"]),
  ...suitRun("clubs", ["3"]),
  ...trumpRun(15, 8),
];
const call = app.suggestedCall(callDeal(callHand));
assert.strictEqual(call.cardId, "hearts-R", "call the king of the suit where the queen and length are held");
assert.strictEqual(app.chooseOpponentCall(callDeal(callHand), 0), "hearts-R");
assert(call.reasons.length >= 2 && call.reasons.every((reason) => typeof reason === "string" && reason.length > 0));
for (let deal = 0; deal < 100; deal += 1) {
  const game = app.createNewGame("test", 5);
  const chosen = app.chooseOpponentCall(game, 1);
  assert(app.callableCards(game, 1).includes(chosen));
  assert(!game.players[1].hand.some((card) => card.id === chosen), "one's own king is only a last resort");
}

// ---- discard ----
for (const playerCount of [3, 4, 5]) {
  const game = app.createNewGame("test", playerCount);
  const hand = [...game.players[0].hand, ...game.dog];
  const discard = app.chooseDiscardCards(hand, game.dog.length, { game, seat: 0 });
  assert(app.isDiscardAllowed(hand, discard.map((card) => card.id), game.dog.length));
}

// ---- analyses and reasons ----
function startedDeal(playerCount) {
  let game;
  do {
    game = app.createNewGame("test", playerCount);
  } while (game.phase !== "bidding");
  game.simulation = true;
  while (game.phase === "bidding") {
    app.applyBid(game, game.bidding.currentPlayer === 0 ? "garde" : "pass");
  }
  return game;
}

// Signed figures quoted by a simulation sentence, in reading order.
function quotedFigures(sentence) {
  if (sentence.includes("En moyenne")) {
    return Array.from(sentence.matchAll(/(\d+) points? (d'avance|de retard)|juste à l'objectif/g), (match) =>
      match[1] ? Number(match[1]) * (match[2] === "d'avance" ? 1 : -1) : 0
    );
  }
  return Array.from(sentence.matchAll(/(\d+) fois/g), (match) => Number(match[1]));
}

let quoted = 0;
for (let deal = 0; deal < 36; deal += 1) {
  const game = startedDeal([3, 4, 5][deal % 3]);
  const stop = deal % 9;
  while (game.trickNumber <= stop || game.trickComplete) {
    if (game.trickComplete) {
      app.resolveTrick(game);
      continue;
    }
    const seat = game.currentPlayer;
    assert(app.playCard(game, seat, app.chooseOpponentCard(game, seat, { samples: 0 }).id));
  }
  const analyses = app.bestAnalysis(game, game.currentPlayer, 1, { worlds: 60, maxMs: 1e9, seed: deal + 1 });
  const best = analyses[0];
  assert.strictEqual(best.score, 99);
  assert.strictEqual(best.equivalent, true);
  for (const [index, analysis] of analyses.entries()) {
    assert(analysis.score >= 1 && analysis.score <= 99 && analysis.reasons.length >= 1 && analysis.reasons.length <= 3);
    assert(analysis.contractRate >= 0 && analysis.contractRate <= 1);
    assert(index === 0 || analyses[index - 1].score >= analysis.score);
    const figures = quotedFigures(analysis.reasons[0]);
    if (figures.length === 2) {
      quoted += 1;
      const [own, other] = figures;
      assert(index === 0 ? own >= other : own <= other, `reason contradicts the ranking: ${analysis.reasons[0]}`);
    }
  }
}
assert(quoted > 20, `too few reasons quoted figures (${quoted})`);

// ---- same deal played by the program ----
state.mode = "versus";
const played = startedDeal(4);
played.simulation = false;
while (played.phase === "playing") {
  if (played.trickComplete) {
    app.resolveTrick(played);
    continue;
  }
  const seat = played.currentPlayer;
  assert(app.playCard(played, seat, app.chooseOpponentCard(played, seat, { samples: 0 }).id));
}
const statsBefore = plain(state.stats);
const matchesBefore = plain(state.matches || null);
for (const game of [played]) {
  const comparison = app.createCoachComparison(game, { runs: 2 });
  assert.strictEqual(comparison.step(), true);
  assert.strictEqual(comparison.step(), false);
  const result = comparison.result();
  assert.strictEqual(result.runs, 2);
  assert.strictEqual(result.userScore, app.playerFinalScore(game, 0));
  assert.strictEqual(result.contractId, "garde");
  assert(result.min <= result.mean && result.mean <= result.max);
}
assert.deepStrictEqual(plain(state.stats), statsBefore, "comparison deals are never recorded");
assert.deepStrictEqual(plain(state.matches || null), matchesBefore);

// ---- the Excuse ----
function position(hands, trick, trickNumber, tricksWon = []) {
  const game = app.createNewGame("test", 4);
  game.phase = "playing";
  game.taker = 1;
  game.players.forEach((player, seat) => {
    Object.assign(player, { team: seat === 1 ? "taker" : "defense", tricks: tricksWon[seat] || 0 });
    player.hand = (hands[seat] || []).map(app.cardById);
  });
  game.trick = trick.map(([player, id]) => ({ player, card: app.cardById(id) }));
  game.trickNumber = trickNumber;
  game.currentPlayer = 0;
  return game;
}
const excuseReasons = (game) => app.analyzeCandidate(game, 0, app.cardById("excuse"));
const falseBeforeLast = /dangereux|sans sécurité|risque d'aller|ajouter des points|peut être coupée|passe dans l'autre camp/;
for (const trick of [[[1, "hearts-R"]], [[2, "hearts-R"]], [[1, "trump-9"]]]) {
  const analysis = excuseReasons(position([["excuse", "clubs-2"]], trick, 5, [1, 2, 1, 0]));
  assert(!falseBeforeLast.test(analysis.reasons.map((reason) => reason.text).join(" ")), "the Excuse stays with its camp");
  assert(!analysis.reasons.some((reason) => reason.sign === -1));
}
const lastTrick = excuseReasons(position([["excuse"]], [[1, "hearts-R"]], 18, [8, 6, 3, 0]));
assert(lastTrick.reasons.some((reason) => reason.sign === -1 && reason.text.includes("passe dans l'autre camp")));

// ---- the Excuse closing a slam, and sentences about the user ----
const slamGame = position([], [], 18, [17, 0, 0, 0]);
const cardsOf = (ids) => ids.map((id, player) => ({ player, card: app.cardById(id) }));
const slamTrick = cardsOf(["excuse", "hearts-R", "hearts-2", "hearts-3"]);
const slamText = app.explainTrickWinner(slamTrick, 0, slamGame);
assert(slamText.startsWith("Vous gagnez avec l'Excuse"), slamText);
const userTrick = app.explainTrickWinner(cardsOf(["hearts-R", "hearts-1", "hearts-2", "hearts-3"]), 0, slamGame);
assert(userTrick.startsWith("Vous gagnez avec le Roi"), userTrick);
assert(!app.explainTrickWinner(cardsOf(["hearts-1", "hearts-R", "hearts-2", "hearts-3"]), 1, slamGame).startsWith("Vous"));
const localeSource = fs.readFileSync(path.join(ROOT, "src/locales/fr/coach.js"), "utf8");
for (const [text] of localeSource.matchAll(/"[^"\n]*"/g)) {
  assert(!/\(s\)|[^ ]:( |"$)/.test(text), `typography: ${text}`);
}
assert.strictEqual(app.tSeat("coach.trick.plain", 0, { points: 1 }).startsWith("Vous gagnez"), true);
const noBoutReasons = app.biddingAdvice(dealWithHand(weakHand), 0).reasons.join(" ");
assert(!/Aucun|sans bout|: 0|dont 0/.test(noBoutReasons), noBoutReasons);

// ---- the same hand gets the same simulation whatever the auction ----
const before = app.biddingAdvice(dealWithHand(callHand.concat("hearts-1", "hearts-2", "clubs-1")), 0);
const afterBid = dealWithHand(callHand.concat("hearts-1", "hearts-2", "clubs-1"));
afterBid.leader = before && afterBid.leader;
const beforeBid = dealWithHand(afterBid.players[0].hand.map((card) => card.id));
beforeBid.leader = afterBid.leader;
const first = app.biddingAdvice(beforeBid, 0);
afterBid.bidding.highestContractId = "petite";
assert.deepStrictEqual(plain(app.biddingAdvice(afterBid, 0).estimates), plain(first.estimates));

// ---- a Garde already announced ----
const estimates = (sans, contre, value = 100) => ({
  petite: { success: 0.9, value: 50 },
  garde: { success: 0.85, value: 80 },
  gardeSans: { success: sans, value },
  gardeContre: { success: contre, value: value - 1 },
});
const decide = (values, highest) =>
  run("(e, o) => contractForEstimates(e, BID_THRESHOLDS, 0, o)")(values, app.nextContractOptions(highest));
assert.strictEqual(decide(estimates(0.73, 0.4), null), "garde");
assert.strictEqual(decide(estimates(0.73, 0.4), "petite"), "garde");
assert.strictEqual(decide(estimates(0.73, 0.4), "garde"), "gardeSans");
assert.strictEqual(decide(estimates(0.65, 0.4), "garde"), "gardeSans");
assert.strictEqual(decide(estimates(0.64, 0.4), "garde"), "garde", "too low: the Garde stays out of reach, so pass");
assert.strictEqual(decide(estimates(0.73, 0.4, -5), "garde"), "garde", "a negative average is not forced");
assert.strictEqual(decide(estimates(0.73, 0.81), "gardeSans"), "gardeContre");
assert.strictEqual(decide(estimates(0.73, 0.79), "gardeSans"), "garde");
const forcedGame = dealWithHand(hugeHand);
forcedGame.bidding.highestContractId = "garde";
const forcedAdvice = app.biddingAdvice(forcedGame, 0);
assert.strictEqual(forcedAdvice.recommended, "gardeContre");
assert(forcedAdvice.reasons.some((reason) => reason.includes("impose un contrat plus haut")));

// ---- comparison without the first deal ----
const unknownDeal = { ...played, initialDeal: null };
const empty = app.createCoachComparison(unknownDeal);
assert.strictEqual(empty.step(), false);
assert.strictEqual(empty.result(), null);

// ---- the played card against the advised one ----
const deckIds = run("[...SUITS.flatMap((suit) => RANKS.map((rank) => `${suit.id}-${rank.code ?? rank.id ?? rank}`)), ...Array.from({ length: 21 }, (_, i) => `trump-${i + 1}`), EXCUSE_ID]");
const deckNames = Array.from(deckIds, (id) => app.cardName(app.cardById(id)));
const otherNames = (text, kept) =>
  deckNames.filter((name) => !kept.includes(name) && new RegExp(`${name}(?![0-9])`, "i").test(text));
assert(new Set(deckNames).size === 78);
const causes = new Set();
let positions = 0;
let poorChoices = 0;
let tactical = 0;
let equivalentBest = 0;
for (let deal = 0; positions < 200; deal += 1) {
  const game = startedDeal([3, 4, 5][deal % 3]);
  while (game.phase === "playing" && positions < 200) {
    if (game.trickComplete) {
      app.resolveTrick(game);
      continue;
    }
    const seat = game.currentPlayer;
    if (app.legalCardsFor(game, seat).length > 1 && (game.trickNumber + seat) % 3 === 0) {
      const analyses = app.bestAnalysis(game, seat, 1, { worlds: 30, maxMs: 1e9, seed: positions + 1 });
      const best = analyses[0];
      const played = analyses[analyses.length - 1];
      const texts = app.explainChoice(best, played, { game, seat });
      positions += 1;
      assert(texts.length >= 1 && texts.length <= 2 && texts.every((text) => typeof text === "string"));
      const kept = [app.cardName(best.card), app.cardName(played.card)];
      assert.deepStrictEqual(otherNames(texts.join(" "), kept), [], texts.join(" "));
      assert(!/[Cc]ette carte|\{|de le /.test(texts.join(" ")), texts.join(" "));
      // The measured difference is always about the played card.
      assert(texts[0].toLowerCase().includes(app.cardName(played.card).toLowerCase()), texts[0]);
      if (!played.equivalent && best.score - played.score > 6) {
        poorChoices += 1;
        causes.add(texts.length);
        assert(!texts[0].includes("départagent"), texts[0]);
      }
      if (analyses[1].equivalent) {
        equivalentBest += 1;
        tactical += best.reasons.length > 1 ? 1 : 0;
        assert(best.reasons[0].toLowerCase().includes(app.cardName(best.card).toLowerCase()), best.reasons[0]);
      }
    }
    assert(app.playCard(game, seat, app.chooseOpponentCard(game, seat, { samples: 0 }).id));
  }
}
assert(poorChoices > 15 && causes.has(2), `poor choices ${poorChoices}`);
assert(tactical > equivalentBest * 0.7, `tactical reason on ${tactical} of ${equivalentBest} equivalent hints`);
assert(!/[Cc]ette carte/.test(localeSource), "a sentence names its card");

// The king given to the other camp: the case seen in the browser.
const kingGame = position([["diamonds-R", "hearts-4"]], [[1, "diamonds-2"], [2, "diamonds-3"], [3, "trump-5"]], 6);
kingGame.taker = 3;
kingGame.players.forEach((player, seat) => {
  player.team = seat === 3 ? "taker" : "defense";
});
kingGame.players[0].hand = ["diamonds-R", "diamonds-4"].map(app.cardById);
const figures = (contractRate, expectedMargin) => ({ contractRate, expectedMargin, teamWinRate: 0, equivalent: false });
const explained = app.explainChoice(
  { card: app.cardById("diamonds-4"), score: 99, ...figures(0.62, 3) },
  { card: app.cardById("diamonds-R"), score: 70, ...figures(0.55, -1) },
  { game: kingGame, seat: 0 }
);
assert.deepStrictEqual(plain(explained), [
  "Avec le 4 de Carreau, votre camp gagne la donne 62 fois sur 100, contre 55 avec le Roi de Carreau.",
  "Le pli est coupé par le camp adverse : le Roi de Carreau lui donne 4,5 points.",
]);

// ---- the sentences are stored with the trick ----
state.mode = "versus";
const stored = startedDeal(4);
stored.simulation = false;
while (stored.currentPlayer !== 0 || stored.trickComplete) {
  if (stored.trickComplete) {
    app.resolveTrick(stored);
    continue;
  }
  app.playCard(stored, stored.currentPlayer, app.chooseOpponentCard(stored, stored.currentPlayer, { samples: 0 }).id);
}
const advised = app.bestAnalysis(stored, 0, 1, { worlds: 20, maxMs: 1e9, seed: 3 });
const own = advised[advised.length - 1];
const comparison2 = app.explainChoice(advised[0], own, { game: stored, seat: 0 });
stored.pendingUserReview = { trickNumber: stored.trickNumber, played: own, best: advised[0], comparison: comparison2 };
app.playCard(stored, 0, own.card.id);
while (!stored.trickComplete) {
  app.playCard(stored, stored.currentPlayer, app.chooseOpponentCard(stored, stored.currentPlayer, { samples: 0 }).id);
}
app.resolveTrick(stored);
assert.deepStrictEqual(plain(stored.trickReviews[0].userReview.comparison), plain(comparison2));
const kept = app.sanitizeStoredUserReview(plain(stored.trickReviews[0].userReview));
assert.deepStrictEqual(plain(kept.comparison), plain(comparison2));
assert.strictEqual(app.sanitizeStoredUserReview({ ...plain(kept), comparison: undefined }).comparison, undefined);

// ---- one figure for the success rate ----
const rated = app.biddingAdvice(dealWithHand(strongHand), 0);
const shownRate = app.displayRate(rated.estimates[rated.recommended].success);
assert(rated.reasons[0].includes(` ${shownRate} fois sur 100`), rated.reasons[0]);

// ---- two facts random deals seldom reach ----
// Each check is also run against a copy of the application whose logic is broken in memory: it must fail there.
function breaks(check, name, from, to) {
  const broken = loadApp();
  const source = vm.runInContext(`${name}.toString()`, broken);
  assert(source.includes(from), `${name} no longer holds: ${from}`);
  vm.runInContext(`${name} = ${source.replace(from, to)}`, broken);
  assert.throws(() => check(broken), assert.AssertionError, `the check does not see a broken ${name}`);
}

function table(target, { hand, trick = [], trickNumber = 5, taker = 1, playerCount = 4, tricks = [] }) {
  const game = target.createNewGame("test", playerCount);
  game.phase = "playing";
  game.taker = taker;
  game.contract = vm.runInContext("CONTRACTS.garde", target);
  game.players.forEach((player, seat) => {
    Object.assign(player, { team: seat === taker ? "taker" : "defense", tricks: tricks[seat] || 0 });
    player.hand = seat === 0 ? hand.map(target.cardById) : [];
  });
  game.trick = trick.map(([player, id]) => ({ player, card: target.cardById(id) }));
  game.trickNumber = trickNumber;
  game.currentPlayer = 0;
  return game;
}

// The called card was seen in the dog: there is no partner to look for.
function calledCardInDog(target) {
  const game = table(target, { hand: ["hearts-3", "hearts-4"], playerCount: 5 });
  game.calledCard = target.cardById("hearts-R");
  game.partnerRevealed = false;
  const said = () => target.tacticalReason(game, 0, target.cardById("hearts-3")) || "";
  assert(said().includes("couleur appelée"), "control: the called suit is mentioned while the card is unseen");
  game.revealedDog = [target.cardById("hearts-R")];
  assert(!said().includes("couleur appelée"), said());
}
calledCardInDog(loadApp());
breaks(calledCardInDog, "tacticalReason", "&& !calledInDog", "");

// Played in the last trick, the Excuse is lost with its points; before that it keeps them.
function excuseGiven(target) {
  const figures = { contractRate: 0.5, expectedMargin: 0, teamWinRate: 0, equivalent: false };
  const cause = (trickNumber) => {
    const game = table(target, {
      hand: ["excuse", "hearts-2"],
      trick: [[1, "hearts-R"], [2, "hearts-3"], [3, "hearts-4"]],
      trickNumber,
      tricks: [2, 2, 1, 1],
    });
    return target
      .explainChoice(
        { card: target.cardById("hearts-2"), score: 99, ...figures, contractRate: 0.6 },
        { card: target.cardById("excuse"), score: 50, ...figures },
        { game, seat: 0 }
      )
      .join(" ");
  };
  assert(cause(18).includes("l'Excuse lui donne 4,5 points"), cause(18));
  assert(!cause(5).includes("4,5 points"), cause(5));
}
excuseGiven(loadApp());
breaks(excuseGiven, "pointsAtRisk", "return lost ? card.points : 0;", "return 0;");
breaks(excuseGiven, "pointsAtRisk", "return lost ? card.points : 0;", "return card.points;");

// The value told for the last trick counts an Excuse that goes to the winner.
function excuseInLastTrickValue(target) {
  const game = table(target, { hand: ["excuse"], trick: [[1, "hearts-R"], [2, "hearts-3"], [3, "hearts-4"]], trickNumber: 18, tricks: [8, 4, 3, 2] });
  assert(target.playCard(game, 0, "excuse"));
  target.resolveTrick(game);
  const review = game.trickReviews[0];
  assert.strictEqual(review.winner, 1);
  assert(review.explanation.includes("vaut 10 points"), review.explanation);
}
excuseInLastTrickValue(loadApp());
breaks(
  excuseInLastTrickValue,
  "explainTrickWinner",
  "const count = marked ??",
  'const count = pointsOf(entries.filter((entry) => entry.card.type !== "excuse").map((entry) => entry.card)) ??'
);

assert.deepStrictEqual(missing(), [], "every message key should exist");

console.log("coach.test.js: OK");
