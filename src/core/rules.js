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

function contractRank(contractId) {
  return CONTRACT_ORDER.indexOf(contractId);
}

function nextContractOptions(currentContractId) {
  const currentRank = currentContractId ? contractRank(currentContractId) : -1;
  return CONTRACT_ORDER.filter((contractId) => contractRank(contractId) > currentRank);
}

function nextPlayer(player, playerCount = 4) {
  return (player + 1) % playerCount;
}

function findLeadCard(trick) {
  return trick.find((entry) => entry.card.type !== "excuse")?.card || null;
}

function highestTrumpInTrick(trick) {
  return trick
    .filter((entry) => entry.card.type === "trump")
    .reduce((max, entry) => Math.max(max, entry.card.strength), 0);
}

function getLegalCards(hand, trick) {
  if (hand.length === 0) {
    return [];
  }

  const excuse = hand.filter((card) => card.type === "excuse");
  const normalCards = hand.filter((card) => card.type !== "excuse");
  const lead = findLeadCard(trick);

  if (!lead) {
    return [...hand];
  }

  if (lead.type === "suit") {
    const sameSuit = normalCards.filter((card) => card.type === "suit" && card.suit === lead.suit);
    if (sameSuit.length > 0) {
      return [...sameSuit, ...excuse];
    }

    const trumps = normalCards.filter((card) => card.type === "trump");
    if (trumps.length === 0) {
      return [...hand];
    }

    const bestTrump = highestTrumpInTrick(trick);
    const overtrumps = trumps.filter((card) => card.strength > bestTrump);
    return [...(overtrumps.length > 0 ? overtrumps : trumps), ...excuse];
  }

  if (lead.type === "trump") {
    const trumps = normalCards.filter((card) => card.type === "trump");
    if (trumps.length === 0) {
      return [...hand];
    }

    const bestTrump = highestTrumpInTrick(trick);
    const overtrumps = trumps.filter((card) => card.strength > bestTrump);
    return [...(overtrumps.length > 0 ? overtrumps : trumps), ...excuse];
  }

  return [...hand];
}

function isLegalCard(card, hand, trick) {
  return getLegalCards(hand, trick).some((legal) => legal.id === card.id);
}

function illegalReason(card, hand, trick) {
  if (isLegalCard(card, hand, trick)) {
    return "";
  }

  const lead = findLeadCard(trick);
  if (!lead) {
    return "";
  }

  const hasLeadSuit = hand.some((item) => item.type === "suit" && item.suit === lead.suit);
  if (lead.type === "suit" && hasLeadSuit && card.suit !== lead.suit && card.type !== "excuse") {
    return `Vous devez fournir ${lead.suitName}.`;
  }

  const hasTrump = hand.some((item) => item.type === "trump");
  if (lead.type === "suit" && !hasLeadSuit && hasTrump && card.type !== "trump" && card.type !== "excuse") {
    return "Vous devez couper avec un atout.";
  }

  const bestTrump = highestTrumpInTrick(trick);
  const canOvertrump = hand.some((item) => item.type === "trump" && item.strength > bestTrump);
  if ((lead.type === "trump" || bestTrump > 0) && canOvertrump && card.type === "trump" && card.strength <= bestTrump) {
    return "Vous devez monter à l'atout.";
  }

  return "Cette carte n'est pas jouable dans ce pli.";
}

function getWinningEntry(trick) {
  const lead = findLeadCard(trick);
  if (!lead) {
    return trick[0] || null;
  }

  const trumps = trick.filter((entry) => entry.card.type === "trump");
  if (trumps.length > 0) {
    return trumps.reduce((best, entry) =>
      entry.card.strength > best.card.strength ? entry : best
    );
  }

  return trick
    .filter((entry) => entry.card.type === "suit" && entry.card.suit === lead.suit)
    .reduce((best, entry) => (entry.card.strength > best.card.strength ? entry : best));
}

function wouldCurrentlyWin(game, playerIndex, card) {
  const trick = [...game.trick, { player: playerIndex, card }];
  return getWinningEntry(trick)?.player === playerIndex;
}

function playerTeam(game, playerIndex) {
  return game.players[playerIndex]?.team || "undecided";
}

function strategicTeamLabel(team) {
  if (team === "taker") {
    return "camp preneur";
  }
  if (team === "defense") {
    return "defense";
  }
  return "camp";
}

function winnerAfterCard(game, playerIndex, card) {
  return getWinningEntry([...game.trick, { player: playerIndex, card }]);
}

function wouldTeamWinAfter(game, playerIndex, card) {
  const team = playerTeam(game, playerIndex);
  const winner = winnerAfterCard(game, playerIndex, card);
  return team !== "undecided" && winner ? playerTeam(game, winner.player) === team : false;
}

function playersAfterCurrentInTrick(game, playerIndex) {
  const remainingCount = Math.max(0, game.players.length - game.trick.length - 1);
  const players = [];
  let cursor = nextPlayer(playerIndex, game.players.length);

  for (let index = 0; index < remainingCount; index += 1) {
    players.push(cursor);
    cursor = nextPlayer(cursor, game.players.length);
  }

  return players;
}

function cardCanPayExcuseCompensation(card) {
  return card.type !== "excuse" && !card.bout && card.points === 0.5;
}

function settlePendingExcuseCompensations(game) {
  if (!game.pendingExcuseCompensations?.length) {
    return;
  }

  const remaining = [];
  for (const compensation of game.pendingExcuseCompensations) {
    const fromPlayer = game.players[compensation.from];
    const toPlayer = game.players[compensation.to];
    const card = fromPlayer.won.find(cardCanPayExcuseCompensation);

    if (!card) {
      remaining.push(compensation);
      continue;
    }

    const moved = removeCardFromPile(fromPlayer, card.id);
    addCardToPile(toPlayer, moved);
    game.log.unshift(
      `${fromPlayer.name} compense l'Excuse avec ${cardName(moved)} pour ${toPlayer.name}.`
    );
  }

  game.pendingExcuseCompensations = remaining;
}

function teamCards(game, team) {
  return game.players
    .filter((player) => player.team === team)
    .flatMap((player) => player.won);
}

function teamPoints(game, team) {
  return game.players
    .filter((player) => player.team === team)
    .reduce((sum, player) => sum + player.points, 0);
}

function countBouts(cards) {
  return cards.filter((card) => card.bout).length;
}

function targetForBouts(bouts) {
  if (bouts <= 0) {
    return 56;
  }
  if (bouts === 1) {
    return 51;
  }
  if (bouts === 2) {
    return 41;
  }
  return 36;
}

function scoringTakerPoints(takerPoints, target) {
  if (Number.isInteger(takerPoints)) {
    return takerPoints;
  }
  return takerPoints >= target ? Math.ceil(takerPoints) : Math.floor(takerPoints);
}

function detectHandfuls(players, playerCount = 4) {
  const thresholds = HANDFUL_THRESHOLDS[playerCount] || HANDFUL_THRESHOLDS[4];
  return players
    .map((player, index) => {
      const trumps = player.hand.filter((card) => card.type === "trump" || card.type === "excuse").length;
      if (trumps >= thresholds.triple) {
        return { player: index, level: "triple poignée", bonus: 40 };
      }
      if (trumps >= thresholds.double) {
        return { player: index, level: "double poignée", bonus: 30 };
      }
      if (trumps >= thresholds.poignee) {
        return { player: index, level: "poignée", bonus: 20 };
      }
      return null;
    })
    .filter(Boolean);
}

function calculateFinalScore(game) {
  const takerCards = teamCards(game, "taker");
  const takerPoints = teamPoints(game, "taker");
  const defensePoints = teamPoints(game, "defense");
  const bouts = countBouts(takerCards);
  const target = targetForBouts(bouts);
  const scoredTakerPoints = scoringTakerPoints(takerPoints, target);
  const scoredDefensePoints = 91 - scoredTakerPoints;
  const delta = scoredTakerPoints - target;
  const contractScore = (25 + Math.abs(delta)) * game.contract.multiplier;
  const petitBonus = game.petitAuBout
    ? (game.petitAuBout.team === "taker" ? 1 : -1) * 10 * game.contract.multiplier
    : 0;
  const totalHandfulBonus = (game.handfuls || []).reduce((sum, handful) => sum + handful.bonus, 0);
  const handfulBonus = (delta >= 0 ? 1 : -1) * totalHandfulBonus;
  const signedScore = (delta >= 0 ? 1 : -1) * contractScore + petitBonus + handfulBonus;
  const winnerTeam = delta >= 0 ? "taker" : "defense";

  return {
    taker: game.taker,
    contract: game.contract.name,
    multiplier: game.contract.multiplier,
    takerPoints,
    defensePoints,
    scoredTakerPoints,
    scoredDefensePoints,
    bouts,
    target,
    delta,
    contractScore,
    petitBonus,
    handfulBonus,
    signedScore,
    success: delta >= 0,
    winnerTeam,
  };
}

function playerFinalScore(game, playerIndex) {
  const final = game.finalScore;
  const player = game.players[playerIndex];
  if (!final || !player) {
    return 0;
  }
  if (player.team === "defense") {
    return -final.signedScore;
  }

  const defenseCount = game.players.filter((seat) => seat.team === "defense").length;
  const takerTeamCount = game.players.filter((seat) => seat.team === "taker").length;
  if (takerTeamCount <= 1) {
    return final.signedScore * defenseCount;
  }
  return playerIndex === game.taker ? final.signedScore * 2 : final.signedScore;
}

function campFinalScore(game, team) {
  return game.players.reduce((sum, player, index) => {
    if (player.team !== team) {
      return sum;
    }
    return sum + playerFinalScore(game, index);
  }, 0);
}
