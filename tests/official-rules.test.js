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
const vm = require("vm");
const { loadApp } = require("./helpers/load-app");

const app = loadApp();
const run = (code) => vm.runInContext(code, app);
const state = run("state");
const CONTRACTS = run("CONTRACTS");
const plain = (value) => JSON.parse(JSON.stringify(value));
const ids = (cards) => Array.from(cards, (card) => card.id);
const card = (id) => app.cardById(id);
const ALL_IDS = run("CARD_LIBRARY.map((entry) => entry.id)");
const trumps = (from, to) => Array.from({ length: to - from + 1 }, (_, index) => `trump-${from + index}`);
const suit = (name, ...ranks) => ranks.map((rank) => `${name}-${rank}`);

// Builds a full deal around the wanted cards; the other cards fill the remaining places in deck order.
function deal(playerCount, { hands = {}, dog = [], dealer = playerCount - 1 } = {}) {
  const dogSize = app.dogSizeForCount(playerCount);
  const handSize = (ALL_IDS.length - dogSize) / playerCount;
  const used = new Set([...dog, ...Object.values(hands).flat()]);
  const rest = Array.from(ALL_IDS).filter((id) => !used.has(id));
  const fill = (cards, size) => [...cards, ...rest.splice(0, size - cards.length)];
  const fullDog = fill(dog, dogSize);
  const fullHands = Array.from({ length: playerCount }, (_, seat) => fill(hands[seat] || [], handSize));
  return app.createNewGame("test", playerCount, { initialDeal: { dealer, hands: fullHands, dog: fullDog } });
}

// Seat `taker` takes `contractId`, everybody else passes.
function takeContract(game, taker, contractId) {
  while (game.phase === "bidding") {
    assert(app.applyBid(game, game.bidding.currentPlayer === taker ? contractId : "pass"));
  }
}

// A hand-made end game, to drive the last tricks card by card.
function endGame({ hands, teams, tricks = [], trickNumber = 1, totalTricks = 1, taker = 0 }) {
  const players = hands.map((hand, seat) => ({
    name: `P${seat}`,
    team: teams[seat],
    hand: hand.map(card),
    won: [],
    tricks: tricks[seat] || 0,
    points: 0,
  }));
  return {
    kind: "test",
    playerCount: players.length,
    players,
    taker,
    contract: CONTRACTS.petite,
    trick: [],
    playedCards: [],
    trickReviews: [],
    pendingExcuseCompensations: [],
    handfuls: [],
    petitAuBout: null,
    leader: 0,
    currentPlayer: 0,
    trickNumber,
    totalTricks,
    phase: "playing",
    log: [],
  };
}

function playTrick(game, entries) {
  for (const [seat, id] of entries) {
    assert(app.playCard(game, seat, id), `${id} should be playable by seat ${seat}`);
  }
  app.resolveTrick(game);
}

// --- 1 and 2: one bidding round, the seat right of the dealer speaks and leads first
for (const playerCount of [3, 4, 5]) {
  const dealer = 1;
  const game = deal(playerCount, { dealer });
  const first = app.nextPlayer(dealer, playerCount);
  assert.strictEqual(game.bidding.currentPlayer, first);
  assert.strictEqual(game.leader, first);
  assert(app.applyBid(game, "petite"));
  for (let turn = 1; turn < playerCount; turn += 1) {
    assert.strictEqual(game.phase, "bidding");
    assert(app.applyBid(game, "pass"));
  }
  assert.notStrictEqual(game.phase, "bidding", "each seat speaks only once");
  assert.strictEqual(game.taker, first);
  assert.strictEqual(game.currentPlayer, first);
}
const contre = deal(4);
assert(app.applyBid(contre, "gardeContre"));
assert.notStrictEqual(contre.phase, "bidding", "nothing can follow a Garde contre");
assert.strictEqual(app.createNewGame("test", 4).dealer, 3, "the last seat deals on a fresh table");

// --- 3: petit sec and passed out deals
const petitSecHands = { 2: ["trump-1", ...suit("spades", 1, 2, 3, 4, 5, 6, 7, 8, 9, 10), ...suit("hearts", 1, 2, 3, 4, 5, 6, 7)] };
const petitSec = deal(4, { hands: petitSecHands });
assert.strictEqual(petitSec.phase, "cancelled");
assert.deepStrictEqual(plain(petitSec.cancelled), { reason: "petitSec", player: 2 });
assert.strictEqual(app.isPetitSec([card("trump-1"), card("excuse")]), false, "the Excuse saves the Petit");
assert.strictEqual(app.isPetitSec([card("trump-1"), card("trump-2")]), false);

state.mode = "versus";
state.games.versus = app.dealMatchGame("versus", 4);
const passedDealer = state.games.versus.dealer;
takeContract(state.games.versus, -1, "pass");
assert.strictEqual(state.games.versus.phase, "passedOut");
app.startNextDeal();
assert.strictEqual(state.games.versus.dealer, app.nextPlayer(passedDealer, 4), "a passed deal moves the dealer on");
assert.strictEqual(state.matches.versus.deals.length, 0);

// --- 4: three players receive packets of four
const three = app.createNewGame("test", 3);
assert.strictEqual(three.dogConstitution.packetCount, 18, "18 packets of 4 cards");
assert(three.dogConstitution.slots.every((slot) => slot >= 1 && slot <= 17), "never the first nor last card");
assert.strictEqual(three.dog.length, 6);
assert(three.players.every((player) => player.hand.length === 24));

// --- 5: the dog
const shown = deal(4);
takeContract(shown, 1, "garde");
assert.strictEqual(shown.phase, "reveal");
assert.deepStrictEqual(ids(shown.revealedDog), ids(shown.dog));
assert.strictEqual(shown.players[1].hand.length, 18, "the dog is not taken before the reveal is over");
assert(app.completeReveal(shown));
assert.strictEqual(shown.phase, "playing");
assert.strictEqual(shown.discard.length, 6);
assert.strictEqual(shown.revealedDog.length, 6, "the revealed dog stays available");

const sans = deal(4);
takeContract(sans, 1, "gardeSans");
assert.strictEqual(sans.phase, "playing");
assert.strictEqual(sans.revealedDog.length, 0);
assert.strictEqual(sans.players[1].won.length, 6, "Garde sans: the dog scores for the taker");

const against = deal(4);
takeContract(against, 1, "gardeContre");
assert.strictEqual(against.players[1].won.length, 0);
assert.strictEqual(app.teamCards(against, "defense").length, 6, "Garde contre: the dog scores for the defence");

// --- 6: the discard
const mixedHand = ["trump-1", "trump-21", "excuse", "spades-R", ...suit("hearts", 1, 2, 3, 4), ...trumps(2, 9)].map(card);
assert.strictEqual(app.isDiscardAllowed(mixedHand, [...suit("hearts", 1, 2, 3, 4), "trump-2", "trump-3"], 6), true);
assert.strictEqual(app.isDiscardAllowed(mixedHand, [...suit("hearts", 1, 2, 3), ...trumps(2, 4)], 6), false, "no more trumps than needed");
assert.strictEqual(app.isDiscardAllowed(mixedHand, [...suit("hearts", 1, 2, 3, 4), "spades-R", "trump-2"], 6), false, "never a king");
assert.strictEqual(app.isDiscardAllowed(mixedHand, [...suit("hearts", 1, 2, 3, 4), "trump-1", "trump-2"], 6), false, "never a bout");
assert.strictEqual(app.isDiscardAllowed(mixedHand, [...suit("hearts", 1, 1, 2, 3, 4), "trump-2"], 6), false, "no card twice");

const forced = deal(4, {
  hands: { 0: [...trumps(2, 16), ...suit("spades", "R"), ...suit("hearts", 1, 2)] },
  dog: [...trumps(17, 20), ...suit("diamonds", "R"), "clubs-R"],
});
takeContract(forced, 0, "petite");
assert.strictEqual(forced.phase, "dog");
forced.players[0].hand.push(...forced.dog.splice(0));
app.applyDiscard(forced, [...suit("hearts", 1, 2), ...trumps(2, 5)]);
assert.deepStrictEqual(ids(forced.shownDiscard).sort(), trumps(2, 5).sort(), "discarded trumps are shown");

// --- 7: five players
const courts = (rank) => ["spades", "hearts", "diamonds", "clubs"].map((name) => `${name}-${rank}`);
const rankCases = [
  [[], courts("R")],
  [courts("R"), [...courts("D"), ...courts("R")]],
  [[...courts("R"), ...courts("D")], [...courts("C"), ...courts("R")]],
  [[...courts("R"), ...courts("D"), ...courts("C")], [...courts("V"), ...courts("R")]],
  // A queen already held is not offered once the four kings are.
  [[...courts("R"), "hearts-D"], [...courts("D").filter((id) => id !== "hearts-D"), ...courts("R")]],
];
for (const [held, callable] of rankCases) {
  const game = deal(5);
  game.players[0].hand = held.map(card);
  assert.deepStrictEqual(Array.from(app.callableCards(game, 0)).sort(), [...callable].sort());
}

const calling = () => {
  const game = deal(5, {
    dealer: 4,
    hands: { 0: suit("spades", "R"), 2: ["hearts-R", "hearts-1", "hearts-2"], 3: suit("diamonds", "R", "D") },
    dog: ["clubs-R", "clubs-1", "clubs-2"],
  });
  takeContract(game, 0, "gardeSans");
  assert.strictEqual(game.phase, "call");
  return game;
};

const partnered = calling();
assert(app.applyCall(partnered, "hearts-R"));
assert.strictEqual(partnered.phase, "playing");
assert.strictEqual(partnered.calledPlayer, 2);
assert.strictEqual(partnered.partnerRevealed, false);
const view = (game, viewer) => [0, 1, 2, 3, 4].map((seat) => app.publicTeam(game, viewer, seat));
assert.deepStrictEqual(view(partnered, 0), ["taker", "unknown", "unknown", "unknown", "unknown"]);
assert.deepStrictEqual(view(partnered, 1), ["taker", "defense", "unknown", "unknown", "unknown"]);
assert.deepStrictEqual(view(partnered, 2), ["taker", "defense", "taker", "defense", "defense"]);
assert.strictEqual(app.roleLabel(partnered, 2), "Camp inconnu");
assert.strictEqual(app.publicScore(partnered, 0).partnerUnknown, true);

const own = calling();
assert(app.applyCall(own, "spades-R"));
assert.deepStrictEqual(view(own, 0), ["taker", "defense", "defense", "defense", "defense"], "he knows he is alone");
assert.strictEqual(app.publicTeam(own, 1, 2), "unknown");

const hidden = calling();
assert(app.applyCall(hidden, "clubs-R"));
assert.strictEqual(hidden.partnerRevealed, false, "a hidden dog says nothing");
assert.strictEqual(app.publicTeam(hidden, 0, 3), "unknown");
assert(hidden.players.every((player, seat) => seat === 0 || player.team === "defense"));

const openDog = deal(5, { dog: ["clubs-R", "clubs-1", "clubs-2"] });
takeContract(openDog, 0, "petite");
assert(app.applyCall(openDog, "clubs-R"));
assert.strictEqual(openDog.partnerRevealed, true, "a called card in a revealed dog is known");
assert.strictEqual(app.publicTeam(openDog, 1, 3), "defense");

const opening = calling();
assert(app.applyCall(opening, "hearts-R"));
opening.currentPlayer = 2;
const openingIds = ids(app.legalCardsFor(opening, 2));
assert(openingIds.includes("hearts-R"), "the called card itself may be led");
assert(!openingIds.includes("hearts-1"), "no opening lead in the called suit");
assert.strictEqual(app.playCard(opening, 2, "hearts-1"), false);
assert(app.illegalReasonFor(opening, 2, card("hearts-1")).includes("couleur appelée"));
assert(app.playCard(opening, 2, "hearts-R"));
assert.strictEqual(opening.partnerRevealed, true);
assert.strictEqual(app.publicTeam(opening, 1, 2), "taker");

// --- 8: handfuls
const handfulOf = (cardIds, playerCount) => app.handfulFor(cardIds.map(card), playerCount);
assert.strictEqual(handfulOf(trumps(2, 10), 4), null, "nine trumps are not enough");
const withExcuse = handfulOf([...trumps(2, 10), "excuse"], 4);
assert.strictEqual(withExcuse.cards.length, 10);
assert(withExcuse.cards.includes("excuse"));
const enough = handfulOf([...trumps(2, 11), "excuse"], 4);
assert(!enough.cards.includes("excuse"), "the Excuse only completes the count");
const extra = handfulOf(trumps(1, 12), 4);
assert.deepStrictEqual(Array.from(extra.cards), trumps(2, 11), "lowest trumps, Petit kept hidden");
const exact = handfulOf(trumps(1, 10), 4);
assert(exact.cards.includes("trump-1"), "the Petit is shown when it is needed");
assert.strictEqual(handfulOf(trumps(2, 14), 3).bonus, 20);
assert.strictEqual(handfulOf(trumps(2, 14), 4).bonus, 30);
assert.strictEqual(handfulOf(trumps(2, 14), 5).bonus, 40);

const announcing = deal(4, { hands: { 0: trumps(2, 11), 1: trumps(12, 21) } });
takeContract(announcing, 1, "gardeContre");
assert.strictEqual(announcing.handfuls.length, 0, "nothing before the seat's own turn");
assert(app.availableHandful(announcing, 0), "seat 0 leads and may announce");
assert.strictEqual(app.availableHandful(announcing, 1), null);
assert(app.playCard(announcing, 0, "trump-2"));
assert.strictEqual(app.availableHandful(announcing, 0), null, "window closed after the first card");
assert(app.playCard(announcing, 1, "trump-12"));
assert.deepStrictEqual(Array.from(announcing.handfuls, (handful) => handful.player), [1], "announced although others played");
assert.strictEqual(announcing.handfuls[0].cards.length, 10);

// --- 9: the Excuse
const campDebt = endGame({
  hands: [["excuse", "hearts-2"], ["hearts-R", "hearts-3"], ["hearts-4", "hearts-5"], ["hearts-6", "hearts-7"]],
  teams: ["defense", "taker", "defense", "defense"],
  taker: 1,
  totalTricks: 2,
});
campDebt.players[2].won.push(card("spades-1"));
campDebt.players[2].points = 0.5;
playTrick(campDebt, [[0, "excuse"], [1, "hearts-R"], [2, "hearts-4"], [3, "hearts-6"]]);
assert(ids(campDebt.players[0].won).includes("excuse"));
assert(ids(campDebt.players[1].won).includes("spades-1"), "paid from any pile of the camp");
assert.strictEqual(campDebt.pendingExcuseCompensations.length, 0);

const sameCamp = endGame({
  hands: [["excuse", "hearts-2"], ["hearts-3", "hearts-8"], ["hearts-R", "hearts-4"], ["hearts-6", "hearts-7"]],
  teams: ["defense", "taker", "defense", "defense"],
  taker: 1,
  totalTricks: 2,
});
playTrick(sameCamp, [[0, "excuse"], [1, "hearts-3"], [2, "hearts-R"], [3, "hearts-6"]]);
assert.strictEqual(sameCamp.pendingExcuseCompensations.length, 0, "nothing owed inside a camp");
assert.strictEqual(sameCamp.players[0].points, 4.5);

const lastTrick = endGame({
  hands: [["excuse"], ["hearts-3"], ["hearts-R"], ["hearts-6"]],
  teams: ["defense", "taker", "defense", "defense"],
  taker: 1,
  trickNumber: 2,
  totalTricks: 2,
  tricks: [0, 1, 0, 0],
});
playTrick(lastTrick, [[0, "excuse"], [1, "hearts-3"], [2, "hearts-R"], [3, "hearts-6"]]);
assert(ids(lastTrick.players[1].won).includes("excuse"), "last trick: the Excuse changes camp");
assert.strictEqual(lastTrick.pendingExcuseCompensations.length, 0);

// --- 10: slam
const takerSlam = endGame({
  hands: [["excuse"], ["trump-21"], ["hearts-R"], ["hearts-6"]],
  teams: ["taker", "defense", "defense", "defense"],
  trickNumber: 3,
  totalTricks: 3,
  tricks: [2, 0, 0, 0],
});
takerSlam.trickReviews = [{ trickNumber: 2, winner: 0, cards: [{ player: 0, card: card("trump-1") }] }];
playTrick(takerSlam, [[0, "excuse"], [1, "trump-21"], [2, "hearts-R"], [3, "hearts-6"]]);
assert.strictEqual(takerSlam.trickReviews[0].winner, 0, "the Excuse wins the last trick of a slam");
assert.strictEqual(takerSlam.slam, "taker");
assert.strictEqual(takerSlam.finalScore.slamBonus, 200);
assert.strictEqual(takerSlam.petitAuBout.team, "taker", "the Petit counts in the second to last trick");

const keptExcuse = endGame({
  hands: [["trump-21"], ["excuse"], ["hearts-R"], ["hearts-6"]],
  teams: ["taker", "defense", "defense", "defense"],
  trickNumber: 2,
  totalTricks: 2,
  tricks: [1, 0, 0, 0],
});
playTrick(keptExcuse, [[0, "trump-21"], [1, "excuse"], [2, "hearts-R"], [3, "hearts-6"]]);
assert.strictEqual(keptExcuse.slam, "taker");
assert.strictEqual(keptExcuse.finalScore.defensePoints, 4, "the defence keeps its Excuse for 4 points");
const keptTrick = keptExcuse.trickReviews[0];
assert.strictEqual(
  keptTrick.trickPoints,
  app.pointsOf(keptTrick.cards.filter((entry) => entry.card.type !== "excuse").map((entry) => entry.card)),
  "a kept Excuse is not in the points of the trick"
);

const defenseSlam = endGame({
  hands: [["hearts-2"], ["hearts-R"], ["hearts-3"], ["hearts-4"]],
  teams: ["taker", "defense", "defense", "defense"],
  trickNumber: 2,
  totalTricks: 2,
  tricks: [0, 1, 0, 0],
});
playTrick(defenseSlam, [[0, "hearts-2"], [1, "hearts-R"], [2, "hearts-3"], [3, "hearts-4"]]);
assert.strictEqual(defenseSlam.slam, "defense");
assert.strictEqual(defenseSlam.finalScore.slamBonus, -200);
assert.strictEqual(defenseSlam.finalScore.signedScore, -(25 + 56) - 200);

// --- 11 and the numeric examples of the official text (four players)
const BOUTS = ["trump-1", "trump-21", "excuse"];
function example({ contract, points, bouts, petit = null, handful = null, slam = false }) {
  const game = endGame({ hands: [[], [], [], []], teams: ["taker", "defense", "defense", "defense"], totalTricks: 18 });
  game.contract = CONTRACTS[contract];
  game.players[0].won = BOUTS.slice(0, bouts).map(card);
  game.players[0].points = points;
  game.players[0].tricks = slam ? 18 : 9;
  game.players[1].points = 91 - points;
  game.petitAuBout = petit ? { player: 0, team: petit } : null;
  game.handfuls = handful === null ? [] : [{ player: handful, level: "poignée", bonus: 20 }];
  game.finalScore = app.calculateFinalScore(game);
  const marks = [0, 1, 2, 3].map((seat) => app.playerFinalScore(game, seat));
  return { signed: game.finalScore.signedScore, marks };
}
const expected = (signed) => ({ signed, marks: [signed * 3, -signed, -signed, -signed] });
assert.deepStrictEqual(example({ contract: "garde", points: 49, bouts: 2, petit: "taker", handful: 0 }), expected(106));
assert.deepStrictEqual(example({ contract: "gardeSans", points: 45, bouts: 2, petit: "defense" }), expected(76));
assert.deepStrictEqual(example({ contract: "petite", points: 44, bouts: 1, petit: "taker", handful: 0 }), expected(-42));
assert.deepStrictEqual(example({ contract: "garde", points: 52, bouts: 2, handful: 1 }), expected(92));
// Official slam example without its announcement: 200 instead of 400.
assert.deepStrictEqual(
  example({ contract: "garde", points: 87, bouts: 2, petit: "taker", handful: 0, slam: true }),
  expected(382)
);
assert.strictEqual(app.scoringTakerPoints(40.5, 41), 40);
assert.strictEqual(app.scoringTakerPoints(41.5, 41), 42);

// --- the secret partner: nothing written depends on who it is
function secretTrick(partner) {
  const hands = [
    ["spades-1", "clubs-1"],
    ["excuse", "clubs-2"],
    ["spades-R", "clubs-3"],
    ["spades-3", "clubs-4"],
    ["spades-4", "clubs-5"],
  ];
  const teams = hands.map((_, seat) => (seat === 0 || seat === partner ? "taker" : "defense"));
  const game = endGame({ hands, teams, totalTricks: 3 });
  game.calledCard = card("hearts-R");
  game.calledPlayer = partner;
  game.partnerRevealed = false;
  game.players[1].won.push(card("diamonds-1"));
  game.players[1].points = 0.5;
  playTrick(game, [[0, "spades-1"], [1, "excuse"], [2, "spades-R"], [3, "spades-3"], [4, "spades-4"]]);
  return game;
}
const written = (game) =>
  plain([game.log, game.feedback, game.trickReviews, game.players.map((player) => player.points)]);
const withSeat2 = secretTrick(2);
const withSeat3 = secretTrick(3);
assert.deepStrictEqual(written(withSeat2), written(withSeat3));
assert.strictEqual(withSeat2.pendingExcuseCompensations.length, 1, "the debt waits");
for (const game of [withSeat2, withSeat3]) {
  game.players[game.currentPlayer].hand.push(card("hearts-R"));
  assert(app.playCard(game, game.currentPlayer, "hearts-R"));
  assert.strictEqual(game.pendingExcuseCompensations.length, 0, "settled when the called card shows");
}

// --- what the user is told after another taker's discard
function revealedDiscard(holder) {
  const game = deal(5, { hands: { [holder]: ["hearts-R"] } });
  takeContract(game, 1, "petite");
  game.phase = "call";
  assert(app.applyCall(game, "hearts-R"));
  assert(app.completeReveal(game));
  return game.feedback;
}
assert(revealedDiscard(0).includes("partenaire secret"));
assert(revealedDiscard(2).includes("Vous jouez en défense"));

// --- why a card cannot be discarded
assert.strictEqual(app.discardProtectionReason(card("spades-R")), "Un roi ou un bout ne va jamais à l'écart.");
assert.strictEqual(app.discardProtectionReason(card("excuse")), "Un roi ou un bout ne va jamais à l'écart.");
assert(app.discardProtectionReason(card("trump-5")).includes("pas assez d'autres cartes"));

// --- "Vous" takes the second person
const spoken = deal(4);
assert(app.applyBid(spoken, "pass"));
assert.strictEqual(spoken.log[0], "Vous passez.");
assert(app.applyBid(spoken, "pass"));
assert.strictEqual(spoken.log[0], "Est passe.");
assert(spoken.log.some((entry) => entry.includes("Vous entamerez")));
assert(petitSec.feedback.startsWith("Petit sec chez "));
assert(deal(4, { hands: { 0: petitSecHands[2] } }).feedback.startsWith("Vous avez le petit sec"));

// --- public score never counts what the viewer cannot see
const secret = deal(4);
takeContract(secret, 1, "petite");
app.completeReveal(secret);
assert.strictEqual(app.publicScore(secret, 0).hiddenCards, 6 - secret.shownDiscard.length);
assert.strictEqual(app.publicScore(secret, 1).hiddenCards, 0);
assert.strictEqual(app.publicScore(secret, 1).takerPoints, app.pointsOf(secret.discard));
assert.strictEqual(app.publicScore(sans, 1).takerPoints, 0, "nobody knows a hidden dog");
assert.strictEqual(app.publicScore(sans, 1).hiddenCards, 6);

// --- random complete deals played by the program
const pick = (size) => Math.floor(run("Math.random()") * size);

// Random legal bids and calls keep the run fast: hand simulation is not under test here.
function playProgramDeal(game) {
  while (game.phase === "bidding") {
    const options = app.nextContractOptions(game.bidding.highestContractId);
    const bids = pick(10) < 3 && options.length > 0 ? options : ["pass"];
    assert(app.applyBid(game, bids[pick(bids.length)]));
  }
  if (game.phase === "call") {
    const cards = app.callableCards(game, game.taker);
    assert(app.applyCall(game, cards[pick(cards.length)]));
  }
  if (game.phase === "dog") {
    app.takeDogForProgram(game);
  }
  if (game.phase === "reveal") {
    assert(app.completeReveal(game));
  }
  while (game.phase === "playing") {
    if (game.trickComplete) {
      app.resolveTrick(game);
      continue;
    }
    const seat = game.currentPlayer;
    const choice = app.chooseOpponentCard(game, seat, { samples: 0, randomness: 0 });
    assert(ids(app.legalCardsFor(game, seat)).includes(choice.id), `illegal choice ${choice.id}`);
    assert(app.playCard(game, seat, choice.id));
  }
}

// The simulated discard runs on a time budget: the rule of thumb is enough here.
app.chooseDiscardCards = (hand, count) => app.heuristicDiscardCards(hand, count);
const DEALS_PER_TABLE = 200;
state.mode = "versus";
for (const playerCount of [3, 4, 5]) {
  state.settings.playerCount = playerCount;
  state.games.versus = app.dealMatchGame("versus", playerCount);
  const started = Date.now();
  let finished = 0;
  while (finished < DEALS_PER_TABLE) {
    const game = state.games.versus;
    playProgramDeal(game);
    if (game.phase === "ended") {
      finished += 1;
      const seats = game.players.map((_, seat) => seat);
      assert.strictEqual(game.finalScore.takerPoints + game.finalScore.defensePoints, 91);
      assert.strictEqual(seats.reduce((sum, seat) => sum + app.playerFinalScore(game, seat), 0), 0);
      assert.strictEqual(game.players.reduce((sum, player) => sum + player.won.length, 0), 78);
      assert.strictEqual(game.pendingExcuseCompensations.length, 0);
    } else {
      assert(["passedOut", "cancelled"].includes(game.phase), `unexpected phase ${game.phase}`);
    }
    // Dealt without rendering, to keep the run short.
    state.games.versus = app.dealMatchGame("versus", playerCount);
    assert.strictEqual(state.games.versus.dealer, app.nextPlayer(game.dealer, playerCount));
  }
  console.log(`${playerCount} players: ${finished} deals in ${Date.now() - started} ms`);
  const match = state.matches.versus;
  assert.strictEqual(match.deals.length, Math.min(finished, 200));
  assert.strictEqual(match.totals.reduce((sum, total) => sum + total, 0), 0);
}
assert.deepStrictEqual(Array.from(run("MISSING_MESSAGES")), []);

// --- a refused discard says which card and which rule
const refusing = deal(4, { hands: { 0: ["spades-R"] } });
takeContract(refusing, 0, "petite");
run("state").mode = "versus";
run("state").games.versus = refusing;
app.takeDog();
app.toggleDiscard("spades-R");
assert(refusing.feedback.includes("Roi de Pique"), refusing.feedback);
assert(refusing.feedback.includes(app.discardProtectionReason(card("spades-R"))), refusing.feedback);
const spare = refusing.players[0].hand.filter((entry) => entry.type === "suit" && entry.rank !== "R");
spare.slice(0, 6).forEach((entry) => app.toggleDiscard(entry.id));
app.toggleDiscard(spare[6].id);
assert(refusing.feedback.includes("compte déjà 6 cartes"), refusing.feedback);
refusing.selectedDiscard[0] = "spades-R";
app.confirmDiscard();
assert(refusing.feedback.includes("Roi de Pique"), refusing.feedback);
// The suggestion replaces the refusal left in the action bar.
run("state").settings.coachMode = "full";
app.applyDiscardSuggestion();
assert.strictEqual(refusing.feedback, "6 / 6 cartes sélectionnées pour l'écart.");

// Cards are named with their article, whatever their gender.
run("state").games.versus = refusing;
app.toggleDiscard("spades-R");
assert(refusing.feedback.startsWith("Le Roi de Pique ne peut pas aller à l'écart."), refusing.feedback);
const unpicked = refusing.players[0].hand.find(
  (entry) => entry.type === "suit" && entry.rank !== "R" && !refusing.selectedDiscard.includes(entry.id)
);
app.toggleDiscard(unpicked.id);
assert(refusing.feedback.startsWith(`Impossible d'ajouter ${app.cardPhrase(unpicked)} :`), refusing.feedback);

// --- half points are singular below 2
assert.strictEqual(app.t("coach.trick.value", { count: 1.5, points: "1,5" }), "Pli de 1,5 point.");
assert.strictEqual(app.t("coach.trick.value", { count: 2, points: "2" }), "Pli de 2 points.");
assert(app.tSeat("coach.trick.plain", 0, { count: 0.5, points: "0,5" }).endsWith("vaut 0,5 point."));
const small = [["clubs-2", 0], ["clubs-3", 1], ["clubs-4", 2]].map(([id, player]) => ({ player, card: card(id) }));
assert(app.explainTrickWinner(small, 2, refusing).endsWith("vaut 1,5 point."));

// --- the end of a deal names whose contract it is
const sentence = { player: "Nord", contract: "Garde", count: 5, points: "5" };
assert(app.tSeat("game.play.finishedWon", 2, sentence).includes("Nord réussit sa Garde de 5 points"));
assert(app.tSeat("game.play.finishedLost", 2, sentence).includes("Nord chute sa Garde de 5 points"));
assert(app.tSeat("game.play.finishedWon", 0, sentence).includes("Vous réussissez votre Garde de 5 points"));

// --- leaving the table while the coach thinks does not leave it thinking
const hinted = deal(4);
takeContract(hinted, 0, "gardeSans");
run("state").games.versus = hinted;
run("state").settings.coachMode = "full";
run("var heldCompute; deferCompute = (compute) => (heldCompute = compute);");
app.render();
app.requestHint();
assert.strictEqual(run("tableState.thinking"), "hint");
run("state").mode = "home";
run("heldCompute()");
assert.strictEqual(run("tableState.thinking"), null);

// --- the guided game computes the advice with the panel out of sight, the free game waits to be asked
run("var queued = []; deferCompute = (compute) => queued.push(compute); hasPage = () => true;");
run("state").settings.sidePanelCollapsed = true;
for (const [kind, expected] of [["versus", 0], ["guided", 1]]) {
  const unseen = deal(4);
  unseen.kind = kind;
  run("state").mode = kind;
  run("state").games[kind] = unseen;
  run("queued.length = 0");
  app.syncTableState(unseen);
  app.syncTableState(unseen);
  assert.strictEqual(run("queued.length"), expected, `${kind}: bidding advice`);
  takeContract(unseen, 0, "petite");
  run("queued.length = 0");
  app.takeDog();
  app.syncTableState(unseen);
  assert.strictEqual(run("queued.length"), expected, `${kind}: discard advice`);
}

console.log("official-rules.test.js: OK");
