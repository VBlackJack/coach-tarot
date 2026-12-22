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

// Unlimited exercises: pure generators and graders, driven by a random function so that they can be replayed.

const DRILL_TYPES = ["playable", "bidding", "counting"];
const DRILL_SEAT_COUNT = 4;
const PLAYABLE_HAND_SIZES = [6, 7, 8];
const PLAYABLE_EXCUSE_RATE = 0.3;
const PLAYABLE_SITUATIONS = [
  "follow",
  "cut",
  "overtrump",
  "underCut",
  "trumpUp",
  "trumpUnder",
  "discard",
  "excuseLead",
];
const COUNTING_POINT_CARD_RATE = 0.45;
const COUNTING_OPTION_COUNT = 4;
const COUNTING_OFFSETS = [-4, -2, -1, -0.5, 0.5, 1, 2, 4];
// Share of hands drawn weak; the coach also passes on some of the others, so that passes end up near 40 %.
const DRILL_PASS_RATE = { 3: 0.25, 4: 0.36, 5: 0.36 };
// Static hand strength under which a hand is drawn as a pass, and above which as a take.
const DRILL_PASS_STRENGTH = { 3: 32, 4: 34, 5: 21 };
const DRILL_TAKE_STRENGTH = { 3: 41, 4: 39, 5: 27 };
const DRILL_PASS_SPREAD = 14;
const DRILL_PREVIOUS_BID_RATE = 0.3;
const DRILL_PREVIOUS_GARDE_RATE = 0.3;
const DRILL_DRAW_LIMIT = 500;
// Score points: gaps up to the first value are as good as the best bid, up to the second one defensible.
const BID_RIGHT_TOLERANCE = 12;
const BID_DEFENSIBLE_TOLERANCE = 35;

// Mulberry32.
function createRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(value ^ (value >>> 15), value | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

const randomInt = (random, min, max) => min + Math.floor(random() * (max - min + 1));
const randomPick = (random, items) => items[Math.floor(random() * items.length)];

function randomOrder(random, items) {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}

// Draws cards without replacement from the whole deck.
function createPile(random) {
  let cards = randomOrder(random, CARD_LIBRARY);
  return (count, accepts = () => true) => {
    const taken = cards.filter(accepts).slice(0, count);
    cards = cards.filter((card) => !taken.includes(card));
    return taken.map(cloneCard);
  };
}

const isTrump = (card) => card.type === "trump";
const trumpBetween = (low, high) => (card) => isTrump(card) && card.strength >= low && card.strength <= high;

function playablePosition(random, situation) {
  const draw = createPile(random);
  const suit = randomPick(random, SUITS).id;
  const ofSuit = (card) => card.type === "suit" && card.suit === suit;
  const sideCard = (card) => card.type === "suit" && card.suit !== suit;
  const followers = () => draw(randomInt(random, 0, 1), ofSuit);
  const handSize = randomPick(random, PLAYABLE_HAND_SIZES);
  // In the Excuse situation the card is in the trick.
  const holdsExcuse = situation !== "excuseLead" && random() < PLAYABLE_EXCUSE_RATE;
  const hand = holdsExcuse ? draw(1, (card) => card.type === "excuse") : [];
  let trick;

  if (situation === "follow") {
    trick = [...draw(1, ofSuit), ...followers()];
    hand.push(...draw(randomInt(random, 2, 3), ofSuit), ...draw(randomInt(random, 1, 2), isTrump));
  } else if (situation === "cut") {
    trick = [...draw(1, ofSuit), ...followers()];
    hand.push(...draw(randomInt(random, 2, 3), isTrump));
  } else if (situation === "overtrump") {
    const value = randomInt(random, 6, 14);
    trick = [...draw(1, ofSuit), ...draw(1, trumpBetween(value, value))];
    hand.push(...draw(randomInt(random, 1, 2), trumpBetween(value + 1, 21)), ...draw(2, trumpBetween(1, value - 1)));
  } else if (situation === "underCut") {
    const value = randomInt(random, 15, 21);
    trick = [...draw(1, ofSuit), ...draw(1, trumpBetween(value, value))];
    hand.push(...draw(randomInt(random, 2, 3), trumpBetween(1, value - 1)));
  } else if (situation === "trumpUp") {
    const value = randomInt(random, 5, 14);
    trick = draw(1, trumpBetween(value, value));
    hand.push(...draw(randomInt(random, 1, 2), trumpBetween(value + 1, 21)), ...draw(2, trumpBetween(1, value - 1)));
  } else if (situation === "trumpUnder") {
    const value = randomInt(random, 15, 21);
    trick = draw(1, trumpBetween(value, value));
    hand.push(...draw(randomInt(random, 2, 3), trumpBetween(1, value - 1)));
  } else if (situation === "discard") {
    trick = [...draw(1, ofSuit), ...followers()];
  } else {
    trick = [...draw(1, (card) => card.type === "excuse"), ...draw(1, ofSuit)];
    hand.push(...draw(randomInt(random, 2, 3), ofSuit), ...draw(randomInt(random, 1, 2), isTrump));
  }

  hand.push(...draw(handSize - hand.length, sideCard));
  return { hand: sortHand(hand), trick };
}

function generatePlayableDrill(random) {
  const situation = randomPick(random, PLAYABLE_SITUATIONS);
  const { hand, trick } = playablePosition(random, situation);
  const first = DRILL_SEAT_COUNT - trick.length;
  const entries = trick.map((card, index) => ({ player: first + index, card }));
  return {
    kind: "playable",
    situation,
    hand,
    trick: entries,
    answer: getLegalCards(hand, entries).map((card) => card.id),
  };
}

function gradePlayableDrill(drill, selectedIds) {
  const selected = new Set(selectedIds);
  const cards = drill.hand.map((card) => {
    const legal = drill.answer.includes(card.id);
    return {
      card,
      legal,
      selected: selected.has(card.id),
      ok: legal === selected.has(card.id),
      reason: legal
        ? t(card.type === "excuse" ? "pages.drill.allowed.excuse" : `pages.drill.allowed.${drill.situation}`)
        : illegalReason(card, drill.hand, drill.trick),
    };
  });
  return { correct: cards.every((entry) => entry.ok), cards };
}

function generateCountingDrill(random, playerCount = DRILL_SEAT_COUNT) {
  const draw = createPile(random);
  const trick = [];
  while (trick.length < playerCount) {
    const wanted = random() < COUNTING_POINT_CARD_RATE;
    // The Excuse stays with its camp, so it is never part of the count.
    trick.push(...draw(1, (card) => card.type !== "excuse" && card.points > 0.5 === wanted));
  }
  const answer = pointsOf(trick);
  const wrong = randomOrder(
    random,
    COUNTING_OFFSETS.map((offset) => answer + offset).filter((value) => value > 0)
  ).slice(0, COUNTING_OPTION_COUNT - 1);
  return { kind: "counting", trick, answer, options: [answer, ...wrong].sort((a, b) => a - b) };
}

function gradeCountingDrill(drill, value) {
  return { correct: value === drill.answer, value };
}

function drawBiddingHand(random, playerCount) {
  const handSize = (CARD_LIBRARY.length - dogSizeForCount(playerCount)) / playerCount;
  const wantsPass = random() < DRILL_PASS_RATE[playerCount];
  const limit = DRILL_PASS_STRENGTH[playerCount];
  let hand = [];
  for (let attempt = 0; attempt < DRILL_DRAW_LIMIT; attempt += 1) {
    hand = createPile(random)(handSize);
    const strength = evaluateHandForBid(hand);
    const fits = wantsPass
      ? strength < limit && strength >= limit - DRILL_PASS_SPREAD
      : strength >= DRILL_TAKE_STRENGTH[playerCount];
    if (fits && !isPetitSec(hand)) {
      break;
    }
  }
  return sortHand(hand);
}

// The user is seat 0; a previous bid, when there is one, comes from a seat that spoke before.
function generateBiddingDrill(random, playerCount = DRILL_SEAT_COUNT) {
  const hand = drawBiddingHand(random, playerCount);
  const leader = randomInt(random, 0, playerCount - 1);
  const spokenBefore = (playerCount - leader) % playerCount;
  let previousBid = null;
  let bidder = null;
  if (spokenBefore > 0 && random() < DRILL_PREVIOUS_BID_RATE / (1 - 1 / playerCount)) {
    previousBid = random() < DRILL_PREVIOUS_GARDE_RATE ? "garde" : "petite";
    bidder = (leader + randomInt(random, 0, spokenBefore - 1)) % playerCount;
  }
  return { kind: "bidding", playerCount, hand, leader, previousBid, bidder };
}

// The part of a deal that biddingAdvice reads.
function biddingDrillGame(drill) {
  return {
    players: Array.from({ length: drill.playerCount }, (_, seat) => ({ hand: seat === 0 ? drill.hand : [] })),
    leader: drill.leader,
    bidding: { highestContractId: drill.previousBid },
  };
}

function gradeBiddingDrill(drill, choice, advice) {
  const choices = [PASS_BID, ...advice.options].map((id) => ({
    id,
    success: id === PASS_BID ? null : advice.estimates[id].success,
    value: id === PASS_BID ? 0 : advice.estimates[id].value,
  }));
  const best = choices.reduce((top, item) => (item.value > top.value ? item : top));
  const chosen = choices.find((item) => item.id === choice);
  const gap = chosen ? best.value - chosen.value : Infinity;
  const verdict =
    choice === advice.recommended || gap <= BID_RIGHT_TOLERANCE
      ? "right"
      : gap <= BID_DEFENSIBLE_TOLERANCE
        ? "defensible"
        : "wrong";
  const result = { verdict, correct: verdict === "right", choice, best: best.id, recommended: advice.recommended, choices };
  result.difference = explainBidDifference(result);
  result.nearGap =
    verdict === "right" && choice !== result.recommended && choice !== result.best ? Math.round(gap) : null;
  return result;
}

// Why the advice of the coach is not the bid with the best average score, or null when they agree.
function explainBidDifference({ best, recommended, choices }) {
  if (best === recommended) {
    return null;
  }
  const successOf = (id) => choices.find((item) => item.id === id)?.success;
  // Rounded down, so that a rate under its threshold never reads as reaching it.
  const percentOf = (rate) => Math.floor(rate * 100);
  if (best !== PASS_BID && successOf(best) < BID_THRESHOLDS[best]) {
    return {
      reason: recommended === PASS_BID ? "cautiousPass" : "cautious",
      best,
      recommended,
      rate: percentOf(successOf(best)),
      threshold: Math.round(BID_THRESHOLDS[best] * 100),
    };
  }
  if (best === PASS_BID && successOf(recommended) >= BID_THRESHOLDS[recommended]) {
    return {
      reason: "overPass",
      best,
      recommended,
      rate: percentOf(successOf(recommended)),
      threshold: Math.round(BID_THRESHOLDS[recommended] * 100),
    };
  }
  return { reason: "prefer", best, recommended };
}

// A scenario with a history is a complete deal: rebuild it so that the coach can simulate it.
function createLessonGame(index) {
  const scenario = SCENARIOS[index];
  const game = createScenarioGame(index);
  if (!scenario.history) {
    return game;
  }

  const { trick, leader, currentPlayer } = game;
  Object.assign(game, {
    kind: "lesson",
    taker: scenario.taker,
    contract: CONTRACTS.garde,
    dogSize: scenario.discard.length,
    revealedDog: scenario.dog.map(cardById),
    log: [],
    trick: [],
    playedCards: [],
  });
  game.players.forEach((player, seat) => {
    player.team = seat === scenario.taker ? "taker" : "defense";
  });
  // Replayed by the rules of the game, so that the tricks and the points already taken are counted.
  const taker = game.players[scenario.taker];
  taker.hand = [...taker.hand, ...scenario.discard.map(cardById)];
  applyDiscard(game, scenario.discard);
  for (const [first, ids] of scenario.history) {
    game.leader = first;
    game.trick = ids.map((id, offset) => ({ player: (first + offset) % game.players.length, card: cardById(id) }));
    game.playedCards.push(...game.trick.map((entry) => ({ ...entry, trickNumber: game.trickNumber })));
    resolveTrick(game);
  }
  game.playedCards.push(...trick.map((entry) => ({ ...entry, trickNumber: game.trickNumber })));

  return Object.assign(game, { trick, leader, currentPlayer });
}
