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
const engine = run("TarotEngine");
const CARD_IDS = run("CARD_LIBRARY.map((card) => card.id)");
const low = engine.internals;
const plain = (value) => JSON.parse(JSON.stringify(value));
const FIXED = { worlds: 24, maxMs: 1e9 };
const TABLES = [3, 4, 5];

// Small generator for the choices of the test itself.
let randomState = 99;
const pick = (limit) => {
  randomState = (Math.imul(randomState, 48271) >>> 0) % 2147483647;
  return randomState % limit;
};

function playCheapCard(game) {
  if (game.trickComplete) {
    app.resolveTrick(game);
    return;
  }
  const seat = game.currentPlayer;
  const legal = app.legalCardsFor(game, seat);
  assert(app.playCard(game, seat, legal[pick(legal.length)].id));
}

// A deal brought to the first card with the given taker and contract.
function startedDeal(playerCount, contractId, taker) {
  let game;
  do {
    game = app.createNewGame("test", playerCount);
  } while (game.phase !== "bidding");
  game.simulation = true;
  while (game.phase === "bidding") {
    app.applyBid(game, game.bidding.currentPlayer === taker ? contractId : "pass");
  }
  assert.strictEqual(game.phase, "playing");
  return game;
}

function midGamePosition(playerCount) {
  const contracts = ["petite", "garde", "gardeSans", "gardeContre"];
  const game = startedDeal(playerCount, contracts[pick(contracts.length)], pick(playerCount));
  const cards = pick((game.totalTricks - 2) * playerCount);
  for (let index = 0; index < cards; index += 1) {
    playCheapCard(game);
  }
  if (game.trickComplete) {
    app.resolveTrick(game);
  }
  return game;
}

// ---- the engine and the rules agree on the playable cards ----
for (const playerCount of TABLES) {
  for (let deal = 0; deal < 15; deal += 1) {
    const game = startedDeal(playerCount, "garde", pick(playerCount));
    while (game.phase === "playing") {
      if (!game.trickComplete) {
        const seat = game.currentPlayer;
        const view = engine.buildView(game, seat);
        const base = low.createPosition(playerCount);
        low.setSeed(5);
        low.dealWorld(low.createDealer(view), base);
        const count = low.legalMoves(base, seat);
        assert.deepStrictEqual(
          Array.from(low.MOVES.subarray(0, count), (card) => low.toId(card)).sort(),
          Array.from(app.legalCardsFor(game, seat), (card) => card.id).sort(),
          `engine and rules should agree at ${playerCount} players, trick ${game.trickNumber}`
        );
      }
      playCheapCard(game);
    }
  }
}

// ---- no hidden information reaches the analysis ----
for (const playerCount of [4, 5]) {
  let checked = 0;
  let partnerSwaps = 0;
  while (checked < 50) {
    const game = midGamePosition(playerCount);
    if (game.phase !== "playing") {
      continue;
    }
    const seat = game.currentPlayer;
    const options = { ...FIXED, seed: 1000 + checked };
    const before = plain(app.bestAnalysis(game, seat, 1, options));

    // Swap two hidden hands of the same size, and hide a different discard behind a defender's back.
    const others = game.players.map((_, index) => index).filter((index) => index !== seat);
    const [first, second] = others.filter(
      (index) => game.players[index].hand.length === game.players[others[0]].hand.length
    );
    if (second !== undefined) {
      const hand = game.players[first].hand;
      game.players[first].hand = game.players[second].hand;
      game.players[second].hand = hand;
    }
    if (seat !== game.taker) {
      game.discard = [];
    }
    // Change who secretly holds the called card.
    if (playerCount === 5 && !game.partnerRevealed && seat !== game.calledPlayer) {
      const hidden = others.filter((index) => index !== game.taker && index !== game.calledPlayer);
      const partner = hidden[pick(hidden.length)];
      if (game.calledPlayer !== game.taker) {
        game.players[game.calledPlayer].team = "defense";
      }
      game.players[partner].team = "taker";
      game.calledPlayer = partner;
      partnerSwaps += 1;
    }

    assert.deepStrictEqual(
      plain(app.bestAnalysis(game, seat, 1, options)),
      before,
      `analysis should not depend on hidden information (${playerCount} players, position ${checked})`
    );
    checked += 1;
  }
  assert(playerCount !== 5 || partnerSwaps > 20, "the secret partner should have been swapped often enough");
}

// ---- playouts: legal cards, conserved points, finite scores ----
function randomPosition(playerCount) {
  const dogSize = playerCount === 5 ? 3 : 6;
  const handSize = (78 - dogSize) / playerCount;
  const deck = Array.from({ length: 78 }, (_, index) => index);
  for (let index = 77; index > 0; index -= 1) {
    const other = pick(index + 1);
    [deck[index], deck[other]] = [deck[other], deck[index]];
  }
  const x = low.createPosition(playerCount);
  for (let player = 0; player < playerCount; player += 1) {
    for (let index = 0; index < handSize; index += 1) {
      low.addCard(x.hands, player * low.SLOTS, deck[player * handSize + index]);
    }
  }
  x.left = handSize;
  x.total = handSize;
  x.cur = pick(playerCount);
  x.camps[0] = low.TAKER_CAMP;
  if (playerCount === 5) {
    x.camps[1 + pick(4)] = low.TAKER_CAMP;
  }
  return { x, dog: deck.slice(playerCount * handSize) };
}

function copyWithFlippedCamps(source) {
  const copy = low.createPosition(source.n);
  copy.hands.set(source.hands);
  source.camps.forEach((camp, player) => {
    copy.camps[player] = 1 - camp;
  });
  copy.left = source.left;
  copy.total = source.total;
  copy.cur = source.cur;
  return copy;
}

const halfPoints = (cardId) => app.cardById(cardId).points * 2;
for (const playerCount of TABLES) {
  for (let deal = 0; deal < 2000; deal += 1) {
    const { x, dog } = randomPosition(playerCount);
    const mirror = copyWithFlippedCamps(x);
    low.setSeed(deal + 1);
    while (x.left > 0) {
      const player = x.cur;
      const card = low.policyCard(x, player);
      const count = low.legalMoves(x, player);
      assert(low.MOVES.subarray(0, count).includes(card), `illegal playout card ${card}`);
      low.applyCard(x, player, card);
      low.applyCard(mirror, player, card);
    }
    const dogPoints = dog.reduce((sum, card) => sum + halfPoints(low.toId(card)), 0);
    assert.strictEqual(x.pts + mirror.pts + dogPoints, 182, "points of the two camps should add up to 91");
    const score = low.dealScore(x, { multiplier: 2, handfulBonus: 20 });
    assert(Number.isFinite(score) && Number.isFinite(low.utility(x, { multiplier: 6, handfulBonus: 0 })));
  }
}

// ---- the playout scoring matches the official scoring of the rules ----
for (const playerCount of TABLES) {
  for (let deal = 0; deal < 60; deal += 1) {
    const game = startedDeal(playerCount, "gardeSans", pick(playerCount));
    const x = low.createPosition(playerCount);
    game.players.forEach((player, seat) => {
      player.hand.forEach((card) => low.addCard(x.hands, seat * low.SLOTS, low.toIndex(card.id)));
      x.camps[seat] = player.team === "taker" ? low.TAKER_CAMP : low.DEFENSE_CAMP;
    });
    x.left = game.totalTricks;
    x.total = game.totalTricks;
    x.pts = game.players[game.taker].points * 2;
    x.bouts = app.countBouts(game.players[game.taker].won);
    while (game.phase === "playing") {
      if (game.trickComplete) {
        app.resolveTrick(game);
        continue;
      }
      const seat = game.currentPlayer;
      const legal = app.legalCardsFor(game, seat);
      const card = legal[pick(legal.length)];
      assert(app.playCard(game, seat, card.id));
      low.applyCard(x, seat, low.toIndex(card.id));
    }
    assert.strictEqual(x.pts / 2, game.finalScore.takerPoints, "taker points should match the rules");
    assert.strictEqual(x.bouts, game.finalScore.bouts);
    assert.strictEqual(x.petit, game.petitAuBout ? (game.petitAuBout.team === "taker" ? 1 : -1) : 0);
  }
}

// ---- slam: the Excuse is kept for the last trick ----
const slamHand = [
  ...Array.from({ length: 14 }, (_, index) => `trump-${21 - index}`),
  "spades-R",
  "hearts-R",
  "diamonds-R",
  "excuse",
];
const others = Array.from(CARD_IDS).filter((id) => !slamHand.includes(id));
for (let deal = 0; deal < 300; deal += 1) {
  for (let index = others.length - 1; index > 0; index -= 1) {
    const other = pick(index + 1);
    [others[index], others[other]] = [others[other], others[index]];
  }
  const x = low.createPosition(4);
  slamHand.forEach((id) => low.addCard(x.hands, 0, low.toIndex(id)));
  for (let player = 1; player < 4; player += 1) {
    others
      .slice((player - 1) * 18, player * 18)
      .forEach((id) => low.addCard(x.hands, player * low.SLOTS, low.toIndex(id)));
  }
  x.camps[0] = low.TAKER_CAMP;
  x.left = 18;
  x.total = 18;
  low.setSeed(deal + 1);
  low.playOut(x);
  assert.strictEqual(x.wonTricks[low.TAKER_CAMP], 18, `deal ${deal}: the hand should take every trick`);
  assert.strictEqual(low.slamSign(x), 1);
}

const slamDeal = {
  dealer: 3,
  hands: [slamHand, others.slice(0, 18), others.slice(18, 36), others.slice(36, 54)],
  dog: others.slice(54),
};
const slamGame = app.createNewGame("test", 4, { initialDeal: slamDeal });
slamGame.simulation = true;
while (slamGame.phase === "bidding") {
  app.applyBid(slamGame, slamGame.bidding.currentPlayer === 0 ? "gardeSans" : "pass");
}
while (slamGame.phase === "playing") {
  if (slamGame.trickComplete) {
    app.resolveTrick(slamGame);
    continue;
  }
  const seat = slamGame.currentPlayer;
  const choice = app.chooseOpponentCard(slamGame, seat, { ...FIXED, seed: 3, randomness: 0 });
  assert(app.playCard(slamGame, seat, choice.id));
}
assert.strictEqual(slamGame.slam, "taker", "the program should complete the slam with the Excuse");
assert.strictEqual(slamGame.trickReviews[0].cards.some((entry) => entry.card.id === "excuse"), true);

// ---- contradictory constraints never break the simulation ----
for (const playerCount of TABLES) {
  const game = midGamePosition(playerCount);
  const view = engine.buildView(game, game.currentPlayer);
  view.voids.fill(15);
  view.trumpCap.fill(0);
  const result = engine.analyze(view, { ...FIXED, seed: 4 });
  assert(result.cards.length > 0);
  for (const card of result.cards) {
    for (const value of Object.values(card)) {
      assert(value === null || typeof value === "string" || Number.isFinite(value), `not a number for ${card.cardId}`);
    }
  }
}

// ---- same seed, same result ----
const repeated = midGamePosition(4);
const view = engine.buildView(repeated, repeated.currentPlayer);
assert.deepStrictEqual(
  plain(engine.analyze(view, { ...FIXED, seed: 11 })),
  plain(engine.analyze(view, { ...FIXED, seed: 11 }))
);
const hand = repeated.players[0].hand.map((card) => card.id);
const estimateOptions = { playerCount: 4, worlds: 40, maxMs: 1e9, seed: 12 };
assert.deepStrictEqual(
  plain(engine.estimateContracts(hand, estimateOptions)),
  plain(engine.estimateContracts(hand, estimateOptions))
);

// ---- discard plans never hold a king or a bout ----
for (let deal = 0; deal < 40; deal += 1) {
  const game = app.createNewGame("test", TABLES[deal % TABLES.length]);
  const full = [...game.players[0].hand, ...game.dog];
  const plan = engine.planDiscard(
    { hand: full.map((card) => card.id), playerCount: game.players.length, seat: 0, first: 0 },
    { worlds: 8, maxMs: 1e9, seed: deal + 1 }
  );
  assert.strictEqual(plan.discard.length, game.dog.length);
  for (const candidate of plan.plans) {
    assert(app.isDiscardAllowed(full, candidate.discard, game.dog.length), `forbidden discard ${candidate.discard}`);
  }
}

console.log("engine.test.js: OK");
