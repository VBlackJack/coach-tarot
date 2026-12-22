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

const CARD_RANK_NAME_KEYS = {
  1: "game.card.rank.ace",
  V: "game.card.rank.jack",
  C: "game.card.rank.knight",
  D: "game.card.rank.queen",
  R: "game.card.rank.king",
};

const CARD_LIBRARY = createDeck();
const CARD_BY_ID = new Map(CARD_LIBRARY.map((card) => [card.id, card]));

function createDeck() {
  const cards = [];

  for (const suit of SUITS) {
    for (const rank of RANKS) {
      cards.push({
        id: `${suit.id}-${rank.id}`,
        type: "suit",
        suit: suit.id,
        suitName: suit.name,
        symbol: suit.symbol,
        color: suit.color,
        rank: rank.id,
        label: rank.label,
        strength: rank.strength,
        points: rank.points,
        bout: false,
      });
    }
  }

  for (let value = 1; value <= 21; value += 1) {
    cards.push({
      id: `trump-${value}`,
      type: "trump",
      suit: "trump",
      suitName: t("game.suit.trump"),
      symbol: "A",
      color: "gold",
      rank: String(value),
      label: String(value),
      strength: value,
      points: value === 1 || value === 21 ? 4.5 : 0.5,
      bout: value === 1 || value === 21,
    });
  }

  cards.push({
    id: "excuse",
    type: "excuse",
    suit: "excuse",
    suitName: t("game.suit.excuse"),
    symbol: "E",
    color: "blue",
    rank: "Excuse",
    label: t("game.card.excuse"),
    strength: 0,
    points: 4.5,
    bout: true,
  });

  return cards;
}

function cardById(id) {
  const card = CARD_BY_ID.get(id);
  if (!card) {
    throw new Error(t("game.card.unknown", { id }));
  }
  return { ...card };
}

function cloneCard(card) {
  return { ...card };
}

function shuffle(items) {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}

function sortHand(hand) {
  const suitOrder = {
    trump: 0,
    excuse: 1,
    spades: 2,
    hearts: 3,
    diamonds: 4,
    clubs: 5,
  };

  return [...hand].sort((a, b) => {
    if (suitOrder[a.suit] !== suitOrder[b.suit]) {
      return suitOrder[a.suit] - suitOrder[b.suit];
    }
    return a.strength - b.strength;
  });
}

function pointsOf(cards) {
  return cards.reduce((sum, card) => sum + card.points, 0);
}

function cardName(card) {
  if (card.type === "trump") {
    return t("game.card.trumpName", { value: card.label });
  }
  if (card.type === "excuse") {
    return t("game.card.excuse");
  }
  const rankKey = CARD_RANK_NAME_KEYS[card.rank];
  return t("game.card.suitName", { rank: rankKey ? t(rankKey) : card.label, suit: card.suitName });
}

function cardShort(card) {
  if (card.type === "trump") {
    return t("game.card.trumpShort", { value: card.label });
  }
  if (card.type === "excuse") {
    return t("game.card.excuseShort");
  }
  return `${card.label}${card.symbol}`;
}

function formatPoints(points) {
  return Number.isInteger(points) ? String(points) : points.toFixed(1).replace(".", ",");
}
