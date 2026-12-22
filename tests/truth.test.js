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

// Every sentence of the coach is read back and compared with the whole state, hidden cards included.
// A larger run: TRUTH_REVIEWS=5000 TRUTH_SEED=2 node tests/truth.test.js

const assert = require("assert");
const vm = require("vm");
const { loadApp } = require("./helpers/load-app");

const SEED = Number(process.env.TRUTH_SEED) || 20261222;
const app = loadApp({ seed: SEED });
const run = (code) => vm.runInContext(code, app);
// Some searches stop on a time limit: with a still clock they all run their full number of worlds, and the same
// seed gives the same deals on any machine.
run("Date.now = () => 0");
const REVIEWS = Number(process.env.TRUTH_REVIEWS) || 450;
const WORLDS = 6;
const PETIT = "trump-1";

// ---- reading the sentences back ----
const PATTERNS = [];
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function addPatterns(kind, message, you) {
  if (typeof message === "string") {
    const seen = {};
    const source = escape(message).replace(/\\\{(\w+)\\\}/g, (match, name) => {
      seen[name] = (seen[name] || 0) + 1;
      return seen[name] > 1 ? `\\k<${name}>` : `(?<${name}>.+?)`;
    });
    PATTERNS.push({ kind, you, regex: new RegExp(`^${source}$`) });
    return;
  }
  for (const [key, value] of Object.entries(message)) {
    addPatterns(kind, value, you || key === "you");
  }
}
const locale = run("LOCALES.fr.coach");
for (const group of ["tactic", "before", "choice", "cause", "reason", "simulation"]) {
  for (const [key, message] of Object.entries(locale[group])) {
    addPatterns(`${group}.${key}`, message, false);
  }
}

const CARD_IDS = Array.from(
  run("[...SUITS.flatMap((suit) => RANKS.map((rank) => `${suit.id}-${rank.id}`)), ...Array.from({ length: 21 }, (_, i) => `trump-${i + 1}`), EXCUSE_ID]")
);
const cards = new Map();
for (const id of CARD_IDS) {
  const card = app.cardById(id);
  assert(card, `unknown card ${id}`);
  cards.set(app.cardPhrase(card).toLowerCase(), card);
}
assert.strictEqual(cards.size, 78);

const number = (text) => Number(String(text).replace(",", "."));
const margin = (text) => {
  const match = /(\d+) points? (d'avance|de retard)/.exec(text);
  return match ? Number(match[1]) * (match[2] === "d'avance" ? 1 : -1) : 0;
};

// ---- the truth, from the whole state ----
const lead = (entries) => entries.find((entry) => entry.card.type !== "excuse")?.card || null;
const camp = (game, seat) => (game.players[seat].team === "taker" ? "taker" : "defense");
const tricksOfCamp = (game, side) =>
  game.players.filter((_, seat) => camp(game, seat) === side).reduce((sum, player) => sum + (player.tricks || 0), 0);
const isLastTrick = (game) => game.trickNumber === game.totalTricks;
const slamExcuse = (game, entries) =>
  isLastTrick(game) &&
  entries.find((entry) => entry.card.type === "excuse" && tricksOfCamp(game, camp(game, entry.player)) === game.trickNumber - 1);
function winner(game, entries) {
  const slam = slamExcuse(game, entries);
  if (slam) {
    return slam.player;
  }
  const led = lead(entries);
  if (!led) {
    return null;
  }
  const trumps = entries.filter((entry) => entry.card.type === "trump");
  const pool = trumps.length ? trumps : entries.filter((entry) => entry.card.suit === led.suit);
  return pool.reduce((best, entry) => (entry.card.strength > best.card.strength ? entry : best)).player;
}
const points = (list) => list.reduce((sum, card) => sum + card.points, 0);
const allEntries = (game) => [...(game.trickReviews || []).map((review) => review.cards), game.trick];
const publiclyTrumpless = (game, seat) =>
  allEntries(game).some((entries) => {
    const led = lead(entries);
    return (
      led &&
      entries.some(
        (entry) => entry.player === seat && entry.card.type === "suit" && !(led.type === "suit" && led.suit === entry.card.suit)
      )
    );
  });
const holdsSuit = (game, seat, suitName) =>
  game.players[seat].hand.some((card) => card.type === "suit" && card.suitName === suitName);
const trumpsElsewhere = (game, seat) =>
  game.players.reduce(
    (sum, player, other) => sum + (other === seat ? 0 : player.hand.filter((card) => card.type === "trump").length),
    0
  );
const seatOf = (game, name) => game.players.findIndex((_, seat) => app.playerName(game, seat) === name);

// Trumps the user has not seen: in another hand, or in a dog that was never shown.
function trumpsUnseen(game, seat) {
  const seen = [
    ...game.players[seat].hand,
    ...allEntries(game).flat().map((entry) => entry.card),
    ...(game.shownDiscard || []),
    ...(seat === game.taker ? game.discard || [] : []),
  ];
  return 21 - new Set(seen.filter((card) => card.type === "trump").map((card) => card.id)).size;
}
// Out of a suit for everybody: the seat once played something else on that suit.
const publiclyVoid = (game, seat, suitName) =>
  allEntries(game).some((entries) => {
    const led = lead(entries);
    return (
      led?.suitName === suitName &&
      entries.some((entry) => entry.player === seat && entry.card.type !== "excuse" && entry.card.suit !== led.suit)
    );
  });
// What the taker's camp visibly holds: the tricks as they are marked, half a point of an exchanged Excuse
// included, and the discarded cards the user knows.
function publicTakerPoints(game, seat) {
  let total = 0;
  let bouts = 0;
  const add = (card) => {
    total += card.points;
    bouts += card.bout ? 1 : 0;
  };
  for (const review of game.trickReviews || []) {
    const winning = camp(game, review.winner);
    for (const entry of review.cards) {
      const kept = entry.card.type === "excuse" ? camp(game, entry.player) : winning;
      if (kept === "taker") {
        add(entry.card);
      }
      if (kept !== winning) {
        total += winning === "taker" ? 0.5 : -0.5;
      }
    }
  }
  if (game.contract.dogMode === "take") {
    ((seat === game.taker ? game.discard : game.shownDiscard) || []).forEach(add);
  }
  return { total, bouts };
}

// ---- one check per kind of sentence ----
// `context`: { game, seat, card (the card the sentence is about), analyses, best, played }.
function check(kind, groups, context, you) {
  const { game, seat, analyses, best, played } = context;
  const card = context.card;
  const named = (key) => {
    const found = cards.get(String(groups[key]).toLowerCase());
    assert(found, `${kind}: unknown card ${groups[key]}`);
    return found;
  };
  const mine = camp(game, seat);
  const before = winner(game, game.trick);
  const after = (played) => winner(game, [...game.trick, { player: seat, card: played }]);
  const wins = (someCard) => after(someCard) === seat;
  const campTakes = (someCard) => after(someCard) !== null && camp(game, after(someCard)) === mine;
  const last = game.trick.length === game.players.length - 1;
  const led = lead(game.trick);
  const analysisOf = (someCard) => analyses.find((item) => item.card.id === someCard.id);
  const player = () => (you ? 0 : seatOf(game, groups.player));
  const calledOk = () =>
    assert(
      game.calledCard.suitName === groups.suit &&
        !game.partnerRevealed &&
        !game.players[seat].hand.some((item) => item.id === game.calledCard.id) &&
        !(game.revealedDog || []).some((item) => item.id === game.calledCard.id)
    );
  const rate = (value) => app.displayRate(value);

  switch (kind.replace(/^(tactic|before)\./, "position.")) {
    case "position.allyHolds":
    case "position.opponentHolds": {
      assert(before !== null && player() === before && before !== seat);
      assert.strictEqual(camp(game, before) === mine, kind.endsWith("allyHolds"));
      return;
    }
    case "position.calledSuit":
      return calledOk();
    case "position.longSuit": {
      const held = game.players[seat].hand.filter((item) => item.suitName === groups.suit).length;
      return assert.strictEqual(held, number(groups.count));
    }
    case "position.trumpsLeft":
      return assert(trumpsElsewhere(game, seat) <= number(groups.count));
    case "position.pointsNeeded": {
      assert.strictEqual(mine, "taker");
      const taker = publicTakerPoints(game, seat);
      return assert.strictEqual(number(groups.points), app.targetForBouts(taker.bouts) - taker.total);
    }
    case "position.lastToPlay":
      return assert(last);
    case "choice.only":
      return assert.strictEqual(app.legalCardsFor(game, seat).length, 1);
    case "choice.best":
      return assert.strictEqual(named("Played").id, best.card.id);
    case "choice.tied":
      return assert(played.equivalent && named("Played").id === played.card.id);
    case "choice.close":
      return assert(best.score - played.score <= 6);
    case "choice.preferred":
    case "choice.overall":
      return assert(best.score > played.score);
    case "choice.contract":
      assert.strictEqual(number(groups.value), rate(analysisOf(named("best")).contractRate));
      return assert.strictEqual(number(groups.reference), rate(analysisOf(named("played")).contractRate));
    case "choice.margin":
      assert.strictEqual(margin(groups.value), Math.round(analysisOf(named("best")).expectedMargin) || 0);
      return assert.strictEqual(margin(groups.reference), Math.round(analysisOf(named("played")).expectedMargin) || 0);
    case "cause.bestTakes":
      assert(last && camp(game, before) !== mine);
      return assert(campTakes(best.card) && !campTakes(played.card));
    case "cause.cut":
    case "cause.given": {
      assert(last && !campTakes(played.card) && camp(game, before) !== mine);
      if (kind === "cause.cut") {
        const holding = game.trick.find((entry) => entry.player === before).card;
        assert(led.type === "suit" && holding.type === "trump");
      }
      // The Excuse changes camp here only when it is really lost.
      return assert.strictEqual(number(groups.points), played.card.points);
    }
    case "cause.saved":
      assert(last && campTakes(best.card) && campTakes(played.card));
      return assert.strictEqual(number(groups.points), best.card.points);
    case "cause.exposed":
    case "cause.rarely":
      assert(!last && number(groups.points) === played.card.points);
      return kind === "cause.exposed"
        ? assert.strictEqual(number(groups.rate), rate(played.teamWinRate))
        : assert(rate(played.teamWinRate) < 10);
    case "cause.petit":
      assert.strictEqual(played.card.id, PETIT);
      assert.strictEqual(number(groups.value), rate(best.petitRate));
      return assert.strictEqual(number(groups.reference), rate(played.petitRate));
    case "cause.bigTrump":
      assert(led && played.card.type === "trump" && played.card.strength >= 16);
      return assert.strictEqual(number(groups.points), points(game.trick.map((entry) => entry.card)));
    case "cause.smallerTrump":
      return assert(last && wins(best.card) && wins(played.card) && best.card.strength < played.card.strength);
    case "cause.voidSuit": {
      const other = player();
      assert(game.trick.length === 0 && other >= 0 && camp(game, other) !== mine);
      assert(publiclyVoid(game, other, groups.suit) && !holdsSuit(game, other, groups.suit));
      // A risk: the player is not publicly out of trumps and some trumps are unseen.
      return assert(!publiclyTrumpless(game, other) && trumpsUnseen(game, seat) > 0);
    }
    case "cause.trickRate":
      assert.strictEqual(number(groups.value), rate(best.teamWinRate));
      return assert.strictEqual(number(groups.reference), rate(played.teamWinRate));
    case "reason.follow":
      return assert(led.type === "suit" && card.suit === led.suit && led.suitName === groups.suit);
    case "reason.lowFollow":
      return assert(card.points <= 0.5 && !wins(card) && !(before !== null && camp(game, before) === mine));
    case "reason.cut":
      return assert(led.type === "suit" && card.type === "trump" && wins(card));
    case "reason.smallestCut":
      return assert(
        wins(card) && game.players[seat].hand.some((item) => item.type === "trump" && item.strength > card.strength)
      );
    case "reason.overtrump":
      return assert(led.type === "trump" && wins(card));
    case "reason.loadAlly":
      return assert(player() === before && camp(game, before) === mine && card.points >= 3.5);
    case "reason.followAlly":
      return assert(camp(game, before) === mine && card.points <= 0.5 && !(card.type === "trump" && card.strength >= 16));
    case "reason.takeBack":
      return assert(camp(game, before) !== mine && campTakes(card));
    case "reason.giftRoyal":
      return assert(camp(game, before) !== mine && card.points >= 3.5 && !campTakes(card));
    case "reason.limitLoss":
      return assert(camp(game, before) !== mine && card.points <= 0.5 && !campTakes(card));
    case "reason.allyVoid":
    case "reason.opponentVoid": {
      const other = player();
      assert(other >= 0 && other !== seat);
      assert(publiclyVoid(game, other, groups.suit) && !holdsSuit(game, other, groups.suit));
      assert.strictEqual(camp(game, other) === mine, kind === "reason.allyVoid");
      return assert(!publiclyTrumpless(game, other) && trumpsUnseen(game, seat) > 0);
    }
    case "reason.boutSafe":
      return assert(card.bout && (card.type === "excuse" ? !isLastTrick(game) : last && campTakes(card)));
    case "reason.boutUnsafe":
      return assert(card.bout);
    case "reason.royalRisk":
      return assert(card.points >= 3.5);
    case "reason.bigTrick":
      return assert(points([...game.trick.map((entry) => entry.card), card]) >= 8);
    case "reason.excuse":
    case "reason.excuseLast":
    case "reason.excuseSlam":
      assert.strictEqual(card.id, "excuse");
      if (kind === "reason.excuseLast") {
        assert(isLastTrick(game));
      }
      return kind === "reason.excuseSlam" ? assert(wins(card)) : assert(!wins(card));
    case "reason.bigTrumpLead":
      return assert(game.trick.length === 0 && card.type === "trump");
    case "reason.lead":
      return assert(!led);
    case "reason.underTrump":
      return assert(led.type === "trump" && !wins(card));
    case "reason.none":
      return undefined;
    case "simulation.only":
      return assert.strictEqual(analyses.length, 1);
    case "simulation.tiedBest":
    case "simulation.tied":
      return assert(analyses.some((item) => item.equivalent && item.card.id === named("other").id));
    case "simulation.contract":
    case "simulation.trick":
    case "simulation.petit": {
      const key = { contract: "contractRate", trick: "teamWinRate", petit: "petitRate" }[kind.split(".")[1]];
      assert.strictEqual(number(groups.value), rate(analysisOf(card)[key]));
      return assert.strictEqual(number(groups.reference), rate(analysisOf(named("other"))[key]));
    }
    case "simulation.margin":
      return assert.strictEqual(margin(groups.value), Math.round(analysisOf(card).expectedMargin) || 0);
    case "simulation.overallBest":
    case "simulation.overall":
      return assert(analyses.some((item) => item.card.id === named("other").id));
    default:
      return assert.fail(`no check for ${kind}`);
  }
}

const counts = new Map();
function verify(sentence, context) {
  // A review and a hint may word a simulation result alike: only the groups of this sentence are tried.
  const foreign = context.best ? /^(simulation|reason)\./ : /^(choice|cause)\./;
  const match = PATTERNS.filter((pattern) => !foreign.test(pattern.kind))
    .map((pattern) => ({ pattern, found: pattern.regex.exec(sentence) }))
    .find((item) => item.found);
  assert(match, `unread sentence: ${sentence}`);
  const { kind, you } = match.pattern;
  try {
    check(kind, match.found.groups || {}, context, you);
  } catch (error) {
    const { game } = context;
    const table = game.trick.map((entry) => `${entry.player}:${entry.card.id}`).join(" ");
    const where = `card ${context.card?.id}, table ${table}, trick ${game.trickNumber}, ${game.players.length} players`;
    throw new Error(`false sentence (${kind}): ${sentence}\n ${where}\n ${error.stack}`);
  }
  counts.set(kind, (counts.get(kind) || 0) + 1);
}

// ---- random deals ----
let seed = SEED % 2147483647;
const random = () => {
  seed = (seed * 48271) % 2147483647;
  return seed / 2147483647;
};
const CONTRACT_IDS = ["petite", "garde", "gardeSans", "gardeContre"];
function dealGame(playerCount) {
  let game;
  do {
    game = app.createNewGame("test", playerCount);
  } while (game.phase !== "bidding");
  game.simulation = true;
  const taker = Math.floor(random() * playerCount);
  const contract = CONTRACT_IDS[Math.floor(random() * CONTRACT_IDS.length)];
  while (game.phase === "bidding") {
    app.applyBid(game, game.bidding.currentPlayer === taker ? contract : "pass");
  }
  return game;
}

let reviews = 0;
let trickSentences = 0;
for (let deal = 0; reviews < REVIEWS; deal += 1) {
  const game = dealGame([3, 4, 5][deal % 3]);
  while (game.phase === "playing" && reviews < REVIEWS) {
    if (game.trickComplete) {
      const entries = game.trick.map((entry) => ({ ...entry }));
      const taken = winner(game, entries);
      app.resolveTrick(game);
      const review = game.trickReviews[0];
      assert.strictEqual(review.winner, taken);
      const winnerName = app.playerName(game, taken);
      assert(review.explanation.startsWith(taken === 0 ? "Vous gagnez" : `${winnerName} gagne`), review.explanation);
      assert(review.explanation.includes(`vaut ${app.formatPoints(review.trickPoints)} point`), review.explanation);
      assert.strictEqual(app.explainTrickWinner(review.cards, review.winner, game), review.explanation);
      trickSentences += 1;
      continue;
    }
    const seat = game.currentPlayer;
    if (seat !== 0) {
      assert(app.playCard(game, seat, app.chooseOpponentCard(game, seat, { samples: 0 }).id));
      continue;
    }

    const analyses = app.bestAnalysis(game, 0, 1, { worlds: WORLDS, maxMs: 1e9, seed: reviews + 1 });
    const best = analyses[0];
    const played = random() < 0.2 ? best : analyses[Math.floor(random() * analyses.length)];
    for (const analysis of analyses) {
      const context = { game, seat, card: analysis.card, analyses };
      analysis.reasons.forEach((sentence) => verify(sentence, context));
      app.analyzeCandidate(game, 0, analysis.card).reasons.forEach((reason) => verify(reason.text, context));
      const hint = app.tacticalReason(game, 0, analysis.card);
      if (hint) {
        verify(hint, context);
      }
      const past = app.tacticalReason(game, 0, analysis.card, true);
      if (past) {
        verify(past, context);
      }
    }
    for (const card of [played, analyses[analyses.length - 1]]) {
      const context = { game, seat, card: card.card, analyses, best, played: card };
      app.explainChoice(best, card, { game, seat: 0 }).forEach((sentence) => verify(sentence, context));
      reviews += 1;
    }
    assert(app.playCard(game, 0, played.card.id));
  }
}

assert(counts.size > 30, `only ${counts.size} kinds of sentence were met`);
if (process.env.TRUTH_REVIEWS) {
  console.log(`${reviews} reviews, ${trickSentences} trick sentences`);
  console.log([...counts].sort().map(([kind, count]) => `${kind} ${count}`).join(", "));
}
console.log("truth.test.js: OK");
