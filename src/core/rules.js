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
    return t("game.illegal.follow", { suit: lead.suitName });
  }

  const hasTrump = hand.some((item) => item.type === "trump");
  if (lead.type === "suit" && !hasLeadSuit && hasTrump && card.type !== "trump" && card.type !== "excuse") {
    return t("game.illegal.cut");
  }

  const bestTrump = highestTrumpInTrick(trick);
  const canOvertrump = hand.some((item) => item.type === "trump" && item.strength > bestTrump);
  if ((lead.type === "trump" || bestTrump > 0) && canOvertrump && card.type === "trump" && card.strength <= bestTrump) {
    return t("game.illegal.overtrump");
  }

  return t("game.illegal.other");
}

// Five players: the very first card cannot be in the called suit, except the called card itself.
function legalCardsFor(game, seat) {
  const legal = getLegalCards(game.players[seat].hand, game.trick);
  const called = game.calledCard;
  const isOpeningLead =
    game.players.length === CALLING_PLAYER_COUNT && called && game.trickNumber === 1 && game.trick.length === 0;
  if (!isOpeningLead) {
    return legal;
  }

  const allowed = legal.filter((card) => card.id === called.id || card.suit !== called.suit);
  return allowed.length > 0 ? allowed : legal;
}

function illegalReasonFor(game, seat, card) {
  if (legalCardsFor(game, seat).some((legal) => legal.id === card.id)) {
    return "";
  }
  return illegalReason(card, game.players[seat].hand, game.trick) || t("game.illegal.calledSuit");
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
    return t("game.camp.taker");
  }
  if (team === "defense") {
    return t("game.camp.defense");
  }
  return t("game.camp.unknown");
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

function totalTricksOf(game) {
  return game.totalTricks || 18;
}

function campTricks(game, team) {
  return game.players
    .filter((player) => player.team === team)
    .reduce((sum, player) => sum + (player.tricks || 0), 0);
}

// Slam case: a camp that won every previous trick takes the last one with the Excuse.
function excuseWinsTrick(game, trick) {
  const excuse = trick.find((entry) => entry.card.type === "excuse");
  if (!excuse || game.trickNumber !== totalTricksOf(game)) {
    return false;
  }
  const team = playerTeam(game, excuse.player);
  return team !== "undecided" && campTricks(game, team) === game.trickNumber - 1;
}

function trickWinner(game, trick = game.trick) {
  if (excuseWinsTrick(game, trick)) {
    return trick.find((entry) => entry.card.type === "excuse");
  }
  return getWinningEntry(trick);
}

function cardCanPayExcuseCompensation(card) {
  return card.type !== "excuse" && !card.bout && card.points === COMPENSATION_POINTS;
}

// The debt is owed camp to camp and can be paid from any pile of the paying camp. While the partner is secret,
// settling would tell who it is: debts wait for the called card, or for the end of the deal.
function settlePendingExcuseCompensations(game, { endOfDeal = false } = {}) {
  const partnerIsSecret = game.players.length === CALLING_PLAYER_COUNT && !game.partnerRevealed;
  if (!game.pendingExcuseCompensations?.length || (partnerIsSecret && !endOfDeal)) {
    return;
  }

  const remaining = [];
  for (const compensation of game.pendingExcuseCompensations) {
    const fromPlayer = game.players[compensation.from];
    const toPlayer = game.players[compensation.to];
    if (fromPlayer.team === toPlayer.team) {
      continue;
    }

    const payer = [fromPlayer, ...game.players.filter((player) => player.team === fromPlayer.team)].find((player) =>
      player.won.some(cardCanPayExcuseCompensation)
    );
    if (!payer) {
      remaining.push(compensation);
      continue;
    }

    const moved = removeCardFromPile(payer, payer.won.find(cardCanPayExcuseCompensation).id);
    addCardToPile(toPlayer, moved);
    // The card is not named: it may come from a hidden discard or dog.
    game.log.unshift(
      tSeat("game.play.compensation", compensation.from, {
        from: fromPlayer.name,
        to: compensation.to === USER_SEAT ? t("game.seat.you") : toPlayer.name,
      })
    );
  }

  game.pendingExcuseCompensations = remaining;
}

function adjustPlayerPoints(player, amount) {
  player.pointsAdjustment = (player.pointsAdjustment || 0) + amount;
  player.points += amount;
}

// End of the deal: a debt that no card could pay is settled as half a point.
function writeOffExcuseCompensations(game) {
  for (const compensation of game.pendingExcuseCompensations || []) {
    adjustPlayerPoints(game.players[compensation.from], -COMPENSATION_POINTS);
    adjustPlayerPoints(game.players[compensation.to], COMPENSATION_POINTS);
  }
  game.pendingExcuseCompensations = [];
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
  return BOUT_TARGETS[Math.max(0, Math.min(BOUT_TARGETS.length - 1, bouts))];
}

function scoringTakerPoints(takerPoints, target) {
  if (Number.isInteger(takerPoints)) {
    return takerPoints;
  }
  return takerPoints >= target ? Math.ceil(takerPoints) : Math.floor(takerPoints);
}

function trumpCards(hand) {
  return hand.filter((card) => card.type === "trump");
}

function isPetitSec(hand) {
  const trumps = trumpCards(hand);
  return trumps.length === 1 && trumps[0].id === PETIT_ID && !hand.some((card) => card.id === EXCUSE_ID);
}

// The Excuse only completes the count. Extra trumps: show the lowest, keeping the Petit hidden.
function handfulFor(hand, playerCount) {
  const thresholds = HANDFUL_THRESHOLDS[playerCount] || HANDFUL_THRESHOLDS[4];
  const trumps = trumpCards(hand).sort((a, b) => a.strength - b.strength);
  const excuse = hand.find((card) => card.type === "excuse");
  const tier = HANDFUL_TIERS.find((item) => trumps.length + (excuse ? 1 : 0) >= thresholds[item.id]);
  if (!tier) {
    return null;
  }

  const needed = thresholds[tier.id];
  let shown = trumps;
  if (trumps.length < needed) {
    shown = [...trumps, excuse];
  } else if (trumps.length > needed) {
    shown = trumps.filter((card) => card.id !== PETIT_ID).slice(0, needed);
  }
  return { level: tier.name, bonus: tier.bonus, cards: shown.map((card) => card.id) };
}

function detectHandfuls(players, playerCount = 4) {
  return players
    .map((player, index) => {
      const handful = handfulFor(player.hand, playerCount);
      return handful ? { player: index, ...handful } : null;
    })
    .filter(Boolean);
}

function discardTrumpsNeeded(hand, count) {
  const others = hand.filter((card) => card.type === "suit" && card.rank !== "R");
  return Math.max(0, count - others.length);
}

// Why a card refused by the discard is protected.
function discardProtectionReason(card) {
  const isHigh = card.bout || (card.type === "suit" && card.rank === "R");
  return t(isHigh ? "game.discard.protectedHigh" : "game.discard.protectedTrump");
}

// The whole selection is checked: no king, no bout, and only as many trumps as required.
function isDiscardAllowed(hand, cardIds, count) {
  const cards = [...new Set(cardIds)].map((id) => hand.find((card) => card.id === id)).filter(Boolean);
  if (cardIds.length !== count || cards.length !== count) {
    return false;
  }
  if (cards.some((card) => card.bout || (card.type === "suit" && card.rank === "R"))) {
    return false;
  }
  return trumpCards(cards).length === discardTrumpsNeeded(hand, count);
}

function slamCamp(game) {
  const total = game.totalTricks || 0;
  if (total === 0) {
    return null;
  }
  return ["taker", "defense"].find((team) => campTricks(game, team) === total) || null;
}

function calculateFinalScore(game) {
  const takerCards = teamCards(game, "taker");
  const takerPoints = teamPoints(game, "taker");
  const defensePoints = teamPoints(game, "defense");
  const bouts = countBouts(takerCards);
  const target = targetForBouts(bouts);
  const scoredTakerPoints = scoringTakerPoints(takerPoints, target);
  const scoredDefensePoints = TOTAL_POINTS - scoredTakerPoints;
  const delta = scoredTakerPoints - target;
  const contractScore = (CONTRACT_BASE_SCORE + Math.abs(delta)) * game.contract.multiplier;
  const petitBonus = game.petitAuBout
    ? (game.petitAuBout.team === "taker" ? 1 : -1) * PETIT_BONUS * game.contract.multiplier
    : 0;
  const totalHandfulBonus = (game.handfuls || []).reduce((sum, handful) => sum + handful.bonus, 0);
  const handfulBonus = (delta >= 0 ? 1 : -1) * totalHandfulBonus;
  const slam = slamCamp(game);
  const slamBonus = slam ? (slam === "taker" ? 1 : -1) * SLAM_BONUS : 0;
  const signedScore = (delta >= 0 ? 1 : -1) * contractScore + petitBonus + handfulBonus + slamBonus;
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
    slam,
    slamBonus,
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

function takerHeldCalledCard(game) {
  const id = game.calledCard.id;
  return Boolean(
    game.initialDeal?.hands?.[game.taker]?.includes(id) ||
      game.players[game.taker].hand.some((card) => card.id === id) ||
      (game.playedCards || []).some((entry) => entry.player === game.taker && entry.card.id === id)
  );
}

// What `viewer` is entitled to know about the camp of `seat`.
function publicTeam(game, viewer, seat) {
  if (game.taker === null || game.taker === undefined) {
    return "undecided";
  }
  if (seat === game.taker) {
    return "taker";
  }
  if (game.players.length !== CALLING_PLAYER_COUNT) {
    return "defense";
  }
  if (game.partnerRevealed || game.phase === "ended") {
    return game.players[seat].team === "taker" ? "taker" : "defense";
  }
  if (!game.calledCard) {
    return "unknown";
  }
  if (viewer === game.taker) {
    return takerHeldCalledCard(game) ? "defense" : "unknown";
  }
  if (viewer === game.calledPlayer) {
    return seat === viewer ? "taker" : "defense";
  }
  return seat === viewer ? "defense" : "unknown";
}

function publicScore(game, viewer) {
  const piles = { taker: [], defense: [] };
  const points = { taker: 0, defense: 0 };
  const add = (team, cards) => {
    if (piles[team]) {
      piles[team].push(...cards);
      points[team] += pointsOf(cards);
    }
  };
  let hiddenCards = 0;
  const ended = game.phase === "ended";

  if (ended) {
    for (const team of ["taker", "defense"]) {
      piles[team] = teamCards(game, team);
      points[team] = teamPoints(game, team);
    }
  } else {
    for (const review of game.trickReviews || []) {
      const winnerTeam = publicTeam(game, viewer, review.winner);
      for (const entry of review.cards) {
        const ownTeam = entry.card.type === "excuse" ? publicTeam(game, viewer, entry.player) : winnerTeam;
        add(ownTeam, [entry.card]);
        if (ownTeam !== winnerTeam && piles[ownTeam] && piles[winnerTeam]) {
          points[ownTeam] -= COMPENSATION_POINTS;
          points[winnerTeam] += COMPENSATION_POINTS;
        }
      }
    }

    const dogMode = game.contract?.dogMode;
    if (dogMode === "take") {
      const known = viewer === game.taker ? game.discard || [] : game.shownDiscard || [];
      add("taker", known);
      hiddenCards = game.discard?.length ? game.discard.length - known.length : 0;
    } else if (dogMode) {
      hiddenCards = game.dogSize || 0;
    }
  }

  const bouts = countBouts(piles.taker);
  return {
    takerPoints: points.taker,
    defensePoints: points.defense,
    bouts,
    target: targetForBouts(bouts),
    hiddenCards,
    partnerUnknown:
      game.taker !== null && game.players.some((_, seat) => publicTeam(game, viewer, seat) === "unknown"),
  };
}
