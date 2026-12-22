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

function knownVoidSuits(game) {
  const voids = new Map();
  const ensure = (playerIndex) => {
    if (!voids.has(playerIndex)) {
      voids.set(playerIndex, new Set());
    }
    return voids.get(playerIndex);
  };
  const inspectEntries = (entries = []) => {
    const lead = findLeadCard(entries);
    if (!lead || lead.type !== "suit") {
      return;
    }

    for (const entry of entries) {
      if (entry.card.type === "excuse") {
        continue;
      }
      if (entry.card.type !== "suit" || entry.card.suit !== lead.suit) {
        ensure(entry.player).add(lead.suit);
      }
    }
  };

  for (const review of game.trickReviews || []) {
    inspectEntries(review.cards || []);
  }
  inspectEntries(game.trick || []);

  return voids;
}

function knownCuttersAfter(game, playerIndex, suitId) {
  if (!suitId) {
    return [];
  }

  const voids = knownVoidSuits(game);
  return playersAfterCurrentInTrick(game, playerIndex).filter((index) => voids.get(index)?.has(suitId));
}

function allSeenEntries(game) {
  const entries = [];
  const seenIds = new Set();
  const addEntry = (entry, trickNumber) => {
    if (!entry?.card) {
      return;
    }
    const key = `${trickNumber}:${entry.player}:${entry.card.id}`;
    if (seenIds.has(key)) {
      return;
    }
    entries.push({ player: entry.player, trickNumber, card: entry.card });
    seenIds.add(key);
  };

  for (const review of game.trickReviews || []) {
    for (const entry of review.cards || []) {
      addEntry(entry, review.trickNumber);
    }
  }
  for (const entry of game.playedCards || []) {
    addEntry(entry, entry.trickNumber);
  }

  for (const entry of game.trick || []) {
    addEntry(entry, game.trickNumber);
  }

  return entries;
}

function cardMemorySummary(game) {
  const entries = allSeenEntries(game);
  const cards = entries.map((entry) => entry.card);
  const bySuit = SUITS.map((suit) => {
    const suitCards = cards.filter((card) => card.type === "suit" && card.suit === suit.id);
    const heads = suitCards
      .filter((card) => card.points >= 2.5)
      .sort((a, b) => b.strength - a.strength);
    return {
      ...suit,
      seen: suitCards.length,
      total: RANKS.length,
      heads,
      remaining: RANKS.length - suitCards.length,
    };
  });
  const trumps = cards
    .filter((card) => card.type === "trump")
    .sort((a, b) => a.strength - b.strength);
  const bouts = BOUT_IDS.map((id) => {
    const entry = entries.find((item) => item.card.id === id);
    return {
      id,
      card: cardById(id),
      seen: Boolean(entry),
      player: entry?.player ?? null,
      trickNumber: entry?.trickNumber ?? null,
    };
  });
  const voids = Array.from(knownVoidSuits(game).entries())
    .map(([player, suits]) => ({
      player,
      suits: Array.from(suits).map((suitId) => SUITS.find((suit) => suit.id === suitId)).filter(Boolean),
    }))
    .filter((entry) => entry.suits.length > 0);

  return {
    totalSeen: cards.length,
    bySuit,
    trumps,
    trumpCount: trumps.length,
    highestTrump: trumps[trumps.length - 1] || null,
    bouts,
    voids,
  };
}

function explainTrickWinner(entries, winner, game) {
  const winningEntry = getWinningEntry(entries);
  const lead = findLeadCard(entries);
  const trumps = entries.filter((entry) => entry.card.type === "trump");
  const value = pointsOf(entries.map((entry) => entry.card));

  if (!winningEntry || !lead) {
    return `Pli de ${formatPoints(value)} point(s).`;
  }

  const winnerName = playerName(game, winner);
  if (winningEntry.card.type === "trump" && lead.type === "suit") {
    return `${winnerName} gagne avec ${cardName(winningEntry.card)}: il coupe la couleur demandée (${lead.suitName}). Le pli vaut ${formatPoints(value)} point(s).`;
  }
  if (winningEntry.card.type === "trump") {
    return `${winnerName} gagne avec ${cardName(winningEntry.card)}: c'est le plus fort atout posé. Le pli vaut ${formatPoints(value)} point(s).`;
  }
  if (trumps.length === 0) {
    return `${winnerName} gagne avec ${cardName(winningEntry.card)}: personne n'a coupé et c'est la plus forte carte en ${lead.suitName}. Le pli vaut ${formatPoints(value)} point(s).`;
  }
  return `${winnerName} gagne le pli. Le pli vaut ${formatPoints(value)} point(s).`;
}

function chooseOpponentCard(game, playerIndex, options = {}) {
  const hand = game.players[playerIndex].hand;
  const legal = getLegalCards(hand, game.trick);
  const level = OPPONENT_LEVELS[options.level] || opponentLevel();
  const analyses = legal.map((card) =>
    analyzeCandidate(game, playerIndex, card, options.samples ?? level.samples, {
      perfectKnowledge: options.perfectKnowledge ?? false,
    })
  );
  adjustAnalysisForProfile(game, playerIndex, analyses);
  analyses.sort((a, b) => b.score - a.score);

  const randomness = options.randomness ?? level.randomness;
  if (Math.random() < randomness && analyses.length > 1) {
    const topCount = level === OPPONENT_LEVELS.beginner ? 5 : 3;
    const top = analyses.slice(0, Math.min(topCount, analyses.length));
    return top[Math.floor(Math.random() * top.length)].card;
  }

  return analyses[0]?.card || legal[0];
}

function adjustAnalysisForProfile(game, playerIndex, analyses) {
  const player = game.players[playerIndex];
  const profile = player.profile || OPPONENT_PROFILES[0];
  const currentWinner = getWinningEntry(game.trick);
  const playerTeamName = playerTeam(game, playerIndex);
  const currentWinnerTeam = currentWinner ? playerTeam(game, currentWinner.player) : null;
  const allyIsWinning = Boolean(
    currentWinner && currentWinner.player !== playerIndex && currentWinnerTeam === playerTeamName
  );
  const opponentIsWinning = Boolean(currentWinner && currentWinnerTeam && currentWinnerTeam !== playerTeamName);
  const lead = findLeadCard(game.trick);
  const cuttersAfter = lead?.type === "suit" ? knownCuttersAfter(game, playerIndex, lead.suit) : [];
  const allyCanCutAfter = cuttersAfter.some((index) => playerTeam(game, index) === playerTeamName);
  const opponentCanCutAfter = cuttersAfter.some((index) => playerTeam(game, index) !== playerTeamName);

  for (const analysis of analyses) {
    const teamWinRate = analysis.teamWinRate ?? analysis.winRate;

    if (profile.id === "aggressive") {
      analysis.score += Math.round(analysis.winRate * 7);
      if (analysis.card.type === "trump" && analysis.card.strength >= 15) {
        analysis.score += 3;
      }
    }

    if (profile.id === "prudent") {
      if (analysis.card.bout && teamWinRate < 0.75) {
        analysis.score -= 10;
      }
      if (analysis.winRate < 0.3 && analysis.card.points <= 0.5) {
        analysis.score += 5;
      }
    }

    if (allyIsWinning && analysis.teamWinNow) {
      if (analysis.card.points >= 3.5) {
        analysis.score += playerTeamName === "defense" ? 12 : 8;
      }
      if (analysis.card.type === "trump" && analysis.card.strength >= 15 && !analysis.winsNow) {
        analysis.score -= 9;
      }
    }

    if (opponentIsWinning) {
      if (analysis.teamWinNow || teamWinRate > 0.5) {
        analysis.score += playerTeamName === "defense" && currentWinnerTeam === "taker" ? 12 : 8;
      }
      if (!analysis.teamWinNow && analysis.card.points >= 3.5 && teamWinRate < 0.45) {
        analysis.score -= playerTeamName === "defense" && currentWinnerTeam === "taker" ? 14 : 10;
      }
      if (!analysis.teamWinNow && analysis.card.points <= 0.5) {
        analysis.score += 4;
      }
    }

    if (allyCanCutAfter && analysis.card.type === "trump" && analysis.card.strength >= 14 && !analysis.winsNow) {
      analysis.score -= 7;
    }

    if (opponentCanCutAfter && analysis.card.points >= 3.5 && !analysis.winsNow) {
      analysis.score -= 8;
    }

    if (profile.id === "defender" && player.team === "defense") {
      if (currentWinnerTeam === "taker" && teamWinRate > 0.45) {
        analysis.score += 7;
      }
      if (currentWinnerTeam === "defense" && analysis.card.points >= 3.5 && teamWinRate >= 0.45) {
        analysis.score += 5;
      }
      if (currentWinnerTeam !== "defense" && analysis.card.points >= 3.5 && teamWinRate < 0.45) {
        analysis.score -= 8;
      }
    }

    analysis.score = Math.max(1, Math.min(99, analysis.score));
  }
}

function knownCardIdsForSimulation(game, playerIndex) {
  const ids = new Set();
  for (const card of game.players[playerIndex].hand) {
    ids.add(card.id);
  }

  for (const entry of allSeenEntries(game)) {
    ids.add(entry.card.id);
  }

  if (playerIndex === game.taker) {
    for (const card of game.discard || []) {
      ids.add(card.id);
    }
  }

  if (game.phase === "dog" && playerIndex === game.taker) {
    for (const card of game.dog || []) {
      ids.add(card.id);
    }
  }

  return ids;
}

function createImperfectSimulation(game, playerIndex) {
  const simulation = cloneGame(game);
  const knownIds = knownCardIdsForSimulation(game, playerIndex);
  const unknownPool = shuffle(
    CARD_LIBRARY.filter((card) => !knownIds.has(card.id)).map(cloneCard)
  );

  for (let index = 0; index < simulation.players.length; index += 1) {
    if (index === playerIndex) {
      simulation.players[index].hand = simulation.players[index].hand.map(cloneCard);
      continue;
    }

    const hiddenCount = game.players[index].hand.length;
    simulation.players[index].hand = sortHand(unknownPool.splice(0, hiddenCount));
  }

  return simulation;
}

function simulateCandidate(game, playerIndex, candidate, samples, options = {}) {
  let wins = 0;
  let teamWins = 0;
  let pointSwing = 0;
  let teamPointSwing = 0;

  for (let sample = 0; sample < samples; sample += 1) {
    const simulation = options.perfectKnowledge
      ? cloneGame(game)
      : createImperfectSimulation(game, playerIndex);
    const playerHand = simulation.players[playerIndex].hand;
    removeCardFromHand(playerHand, candidate.id);
    simulation.trick.push({ player: playerIndex, card: cloneCard(candidate) });

    let cursor = nextPlayer(playerIndex, simulation.players.length);
    while (simulation.trick.length < simulation.players.length) {
      const choice = chooseOpponentCard(simulation, cursor, {
        randomness: 0.42,
        samples: 0,
        perfectKnowledge: false,
      });
      removeCardFromHand(simulation.players[cursor].hand, choice.id);
      simulation.trick.push({ player: cursor, card: choice });
      cursor = nextPlayer(cursor, simulation.players.length);
    }

    const winner = getWinningEntry(simulation.trick)?.player;
    const trickPoints = pointsOf(simulation.trick.map((entry) => entry.card));
    const playerTeamName = playerTeam(simulation, playerIndex);
    const winnerTeam = winner === undefined ? "undecided" : playerTeam(simulation, winner);
    if (winner === playerIndex) {
      wins += 1;
      pointSwing += trickPoints;
    } else {
      pointSwing -= trickPoints * 0.6;
    }
    if (playerTeamName !== "undecided" && winnerTeam === playerTeamName) {
      teamWins += 1;
      teamPointSwing += trickPoints;
    } else {
      teamPointSwing -= trickPoints * 0.6;
    }
  }

  const immediateValue = pointsOf([...game.trick.map((entry) => entry.card), candidate]);
  const teamWinNow = wouldTeamWinAfter(game, playerIndex, candidate);

  return {
    winRate: samples > 0 ? wins / samples : wouldCurrentlyWin(game, playerIndex, candidate) ? 1 : 0,
    teamWinRate: samples > 0 ? teamWins / samples : teamWinNow ? 1 : 0,
    averageSwing: samples > 0 ? pointSwing / samples : 0,
    averageTeamSwing: samples > 0 ? teamPointSwing / samples : teamWinNow ? immediateValue : -immediateValue * 0.5,
  };
}

function analyzeCandidate(game, playerIndex, card, samples = 60, options = {}) {
  const legal = isLegalCard(card, game.players[playerIndex].hand, game.trick);
  const lead = findLeadCard(game.trick);
  const currentWinner = getWinningEntry(game.trick);
  const playerTeamName = playerTeam(game, playerIndex);
  const currentWinnerTeam = currentWinner ? playerTeam(game, currentWinner.player) : null;
  const trickValue = pointsOf(game.trick.map((entry) => entry.card));
  const winsNow = wouldCurrentlyWin(game, playerIndex, card);
  const afterWinner = winnerAfterCard(game, playerIndex, card);
  const winningTeamAfter = afterWinner ? playerTeam(game, afterWinner.player) : null;
  const teamWinNow = playerTeamName !== "undecided" && winningTeamAfter === playerTeamName;
  const allyCurrentlyWinning = Boolean(
    currentWinner && currentWinner.player !== playerIndex && currentWinnerTeam === playerTeamName
  );
  const opponentCurrentlyWinning = Boolean(
    currentWinner && currentWinnerTeam && currentWinnerTeam !== playerTeamName
  );
  const cuttersAfter = lead?.type === "suit" ? knownCuttersAfter(game, playerIndex, lead.suit) : [];
  const allyCuttersAfter = cuttersAfter.filter((index) => playerTeam(game, index) === playerTeamName);
  const opponentCuttersAfter = cuttersAfter.filter((index) => playerTeam(game, index) !== playerTeamName);
  const simulation = legal && samples > 0 ? simulateCandidate(game, playerIndex, card, samples, options) : {
    winRate: winsNow ? 1 : 0,
    teamWinRate: teamWinNow ? 1 : 0,
    averageSwing: winsNow ? trickValue + card.points : -(trickValue + card.points) * 0.5,
    averageTeamSwing: teamWinNow ? trickValue + card.points : -(trickValue + card.points) * 0.5,
  };
  const reasons = [];
  let score = 45;

  if (!legal) {
    return {
      card,
      legal: false,
      score: 0,
      winRate: 0,
      averageSwing: 0,
      reasons: ["Cette carte ne respecte pas la couleur ou la surcoupe obligatoire."],
      headline: "Carte non jouable",
    };
  }

  const teamWinRate = simulation.teamWinRate ?? simulation.winRate;
  const averageTeamSwing = simulation.averageTeamSwing ?? simulation.averageSwing;

  score += simulation.winRate * 25;
  score += teamWinRate * 14;
  score += Math.max(-10, Math.min(12, simulation.averageSwing * 1.2));
  score += Math.max(-10, Math.min(14, averageTeamSwing * 1.2));

  if (!lead) {
    reasons.push("Vous entamez: la carte choisie fixe la couleur ou le rythme du pli.");
    if (card.type === "trump" && card.strength >= 16) {
      score += 5;
      reasons.push("Un gros atout peut prendre le contrôle, mais il engage une ressource forte.");
    }
  }

  if (lead?.type === "suit" && card.type === "suit" && card.suit === lead.suit) {
    reasons.push(`Vous fournissez ${lead.suitName}, ce qui respecte la demande.`);
    if (!winsNow && card.points <= 0.5) {
      score += 8;
      reasons.push("Vous limitez les points donnés en jouant une petite carte.");
    }
  }

  if (lead?.type === "suit" && card.type === "trump") {
    const bestTrump = highestTrumpInTrick(game.trick);
    if (card.strength > bestTrump) {
      score += 7;
      reasons.push("Vous coupez et prenez provisoirement le pli.");
    }
    const legalTrumps = getLegalCards(game.players[playerIndex].hand, game.trick).filter(
      (candidate) => candidate.type === "trump"
    );
    const lowestWinningTrump = legalTrumps
      .filter((candidate) => candidate.strength > bestTrump)
      .sort((a, b) => a.strength - b.strength)[0];
    if (lowestWinningTrump && lowestWinningTrump.id === card.id) {
      score += 10;
      reasons.push("C'est le plus petit atout suffisant: vous gardez les gros atouts.");
    }
  }

  if (lead?.type === "trump" && card.type === "trump") {
    const bestTrump = highestTrumpInTrick(game.trick);
    if (card.strength > bestTrump) {
      score += 8;
      reasons.push("Vous surcoupez, donc vous respectez la contrainte de monter a l'atout.");
    } else {
      reasons.push("Vous jouez atout sans reprendre la main.");
    }
  }

  if (allyCurrentlyWinning && teamWinNow) {
    if (card.points >= 3.5) {
      score += 18;
      reasons.push(
        `${playerName(game, currentWinner.player)} tient déjà le pli pour votre camp: charger cette tête peut rapporter sans rendre la main.`
      );
    } else if (!winsNow) {
      score += 5;
      reasons.push("Votre allié tient le pli: vous pouvez l'accompagner sans dépenser une carte forte.");
    }
  }

  if (opponentCurrentlyWinning) {
    const opponentCamp = strategicTeamLabel(currentWinnerTeam);
    if (teamWinNow) {
      score += playerTeamName === "defense" && currentWinnerTeam === "taker" ? 14 : 10;
      reasons.push(`Vous reprenez le pli au ${opponentCamp}, ce qui protège les points de votre camp.`);
    } else if (card.points >= 3.5) {
      score -= playerTeamName === "defense" && currentWinnerTeam === "taker" ? 16 : 12;
      reasons.push(`Le ${opponentCamp} tient le pli: donner une tête ici est dangereux.`);
    } else if (card.points <= 0.5) {
      score += 6;
      reasons.push("Le camp adverse tient le pli: vous limitez les points abandonnes.");
    }
  }

  if (lead?.type === "suit" && allyCuttersAfter.length > 0 && card.type === "trump" && card.strength >= 14 && !winsNow) {
    score -= 8;
    reasons.push(
      `${playerName(game, allyCuttersAfter[0])} est renonce connu en ${lead.suitName}: gardez ce gros atout si votre allié peut couper derrière.`
    );
  }

  if (lead?.type === "suit" && opponentCuttersAfter.length > 0 && card.points >= 3.5 && !winsNow) {
    score -= 8;
    reasons.push(
      `${playerName(game, opponentCuttersAfter[0])} est renonce connu en ${lead.suitName}: cette tête peut être coupée par le camp adverse.`
    );
  }

  if (card.bout) {
    const isProtectedWin = teamWinNow && teamWinRate >= 0.65;
    if (isProtectedWin) {
      score += 4;
      reasons.push("Le bout est engage dans une situation ou il a de bonnes chances de rester dans votre camp.");
    } else {
      score -= 18;
      reasons.push("Un bout joué sans sécurité est très coûteux si le pli échappe ensuite.");
    }
  }

  if (card.points >= 3.5 && !teamWinNow && teamWinRate < 0.45) {
    score -= 13;
    reasons.push("Cette tête risque d'offrir beaucoup de points au camp adverse sans garantir le pli.");
  }

  if (teamWinNow && trickValue + card.points >= 8) {
    score += 10;
    reasons.push("Le pli contient déjà beaucoup de points: le garder dans votre camp a une vraie valeur.");
  }

  if (card.type === "excuse") {
    score -= game.trick.length <= 1 ? 8 : 2;
    reasons.push("L'Excuse sauve un bout, mais elle ne prend pas la main dans ce prototype.");
  }

  if (reasons.length === 0) {
    reasons.push("Carte jouable, mais sans avantage strategique net dans cette position.");
  }

  const headline = buildHeadline(card, winsNow, simulation.winRate, simulation.averageSwing, teamWinNow, teamWinRate, averageTeamSwing);

  return {
    card,
    legal: true,
    score: Math.max(1, Math.min(99, Math.round(score))),
    winRate: simulation.winRate,
    teamWinRate,
    averageSwing: simulation.averageSwing,
    averageTeamSwing,
    reasons,
    headline,
    currentWinner: currentWinner?.player,
    currentWinnerTeam,
    winningTeamAfter,
    winsNow,
    teamWinNow,
  };
}

function buildHeadline(card, winsNow, winRate, averageSwing, teamWinNow = winsNow, teamWinRate = winRate, averageTeamSwing = averageSwing) {
  if (teamWinNow && !winsNow && teamWinRate >= 0.65) {
    return `${cardName(card)} aide votre camp a tenir`;
  }
  if (winsNow && winRate >= 0.65) {
    return `${cardName(card)} prend souvent le pli`;
  }
  if (averageTeamSwing > 2.5) {
    return `${cardName(card)} cree un bon gain de points`;
  }
  if (card.bout) {
    return `${cardName(card)} demande de la prudence`;
  }
  if (teamWinRate < 0.25) {
    return `${cardName(card)} sert surtout a limiter la perte`;
  }
  return `${cardName(card)} reste jouable`;
}

function bestAnalysis(game, playerIndex, samples = 80, options = {}) {
  return getLegalCards(game.players[playerIndex].hand, game.trick)
    .map((card) => analyzeCandidate(game, playerIndex, card, samples, options))
    .sort((a, b) => b.score - a.score);
}

function evaluateHandForBid(hand) {
  const trumps = hand.filter((card) => card.type === "trump");
  const bouts = hand.filter((card) => card.bout).length;
  const kings = hand.filter((card) => card.rank === "R").length;
  const queens = hand.filter((card) => card.rank === "D").length;
  const highTrumps = trumps.filter((card) => card.strength >= 16).length;
  const lowCards = hand.filter((card) => card.type === "suit" && card.points === 0.5).length;
  const longSuitBonus = SUITS.reduce((best, suit) => {
    const count = hand.filter((card) => card.suit === suit.id).length;
    return Math.max(best, count);
  }, 0);

  return trumps.length * 2.1 + highTrumps * 3.1 + bouts * 6.5 + kings * 3.2 + queens * 1.4 + longSuitBonus - lowCards * 0.25;
}

function chooseOpponentBid(game, playerIndex) {
  if (game.testDeal === "dog-easter-egg" && playerIndex !== 0) {
    return PASS_BID;
  }

  const profile = game.players[playerIndex].profile;
  const strength = evaluateHandForBid(game.players[playerIndex].hand) * profile.risk * opponentLevel().bidFactor;
  const options = nextContractOptions(game.bidding.highestContractId);
  let desired = PASS_BID;

  if (strength >= 31) {
    desired = "gardeContre";
  } else if (strength >= 27) {
    desired = "gardeSans";
  } else if (strength >= 22) {
    desired = "garde";
  } else if (strength >= 17) {
    desired = "petite";
  }

  if (desired === PASS_BID || !options.includes(desired)) {
    const fallback = [...options].reverse().find((contractId) => contractRank(contractId) <= contractRank(desired));
    return fallback || PASS_BID;
  }

  return desired;
}

function desiredBidForStrength(strength) {
  if (strength >= 31) {
    return "gardeContre";
  }
  if (strength >= 27) {
    return "gardeSans";
  }
  if (strength >= 22) {
    return "garde";
  }
  if (strength >= 17) {
    return "petite";
  }
  return PASS_BID;
}

function biddingAdvice(game, playerIndex = 0) {
  const hand = game.players[playerIndex].hand;
  const trumps = hand.filter((card) => card.type === "trump");
  const bouts = hand.filter((card) => card.bout).length;
  const kings = hand.filter((card) => card.rank === "R").length;
  const queens = hand.filter((card) => card.rank === "D").length;
  const highTrumps = trumps.filter((card) => card.strength >= 16).length;
  const lowCards = hand.filter((card) => card.type === "suit" && card.points === 0.5).length;
  const suitCounts = SUITS.map((suit) => ({
    suit,
    count: hand.filter((card) => card.suit === suit.id).length,
  })).sort((a, b) => b.count - a.count);
  const longestSuit = suitCounts[0];
  const strength = evaluateHandForBid(hand);
  const desired = desiredBidForStrength(strength);
  const options = nextContractOptions(game.bidding.highestContractId);
  let recommended = PASS_BID;

  if (desired !== PASS_BID) {
    recommended = options.includes(desired)
      ? desired
      : [...options].reverse().find((contractId) => contractRank(contractId) <= contractRank(desired)) || PASS_BID;
  }

  const reasons = [];
  if (bouts > 0) {
    reasons.push(`${bouts} bout${bouts > 1 ? "s" : ""}: gros levier pour abaisser l'objectif de points.`);
  }
  if (trumps.length >= 7) {
    reasons.push(`${trumps.length} atouts: bonne capacité à contrôler les plis.`);
  } else if (trumps.length <= 4) {
    reasons.push(`${trumps.length} atouts seulement: prudence, le contrôle sera limité.`);
  }
  if (highTrumps > 0) {
    reasons.push(`${highTrumps} gros atout${highTrumps > 1 ? "s" : ""} utile${highTrumps > 1 ? "s" : ""} pour reprendre la main.`);
  }
  if (kings > 0) {
    reasons.push(`${kings} roi${kings > 1 ? "s" : ""}: points solides à protéger ou valoriser.`);
  }
  if (queens >= 2) {
    reasons.push(`${queens} dames: potentiel de points, mais elles restent exposées sans tenue.`);
  }
  if (longestSuit?.count >= 5) {
    reasons.push(`Longue à ${longestSuit.suit.name}: ${longestSuit.count} cartes, utile pour construire un plan.`);
  }
  if (lowCards >= 7) {
    reasons.push(`${lowCards} petites cartes: le chien peut aider à nettoyer la main.`);
  }
  if (recommended === PASS_BID && strength < 17) {
    reasons.push("La main paraît trop courte pour ouvrir sans chien connu.");
  } else if (recommended === PASS_BID) {
    reasons.push("L'enchère actuelle est au-dessus de la force estimée de la main.");
  }

  return {
    strength,
    desired,
    recommended,
    options,
    reasons: reasons.slice(0, 5),
    stats: { trumps: trumps.length, bouts, kings, highTrumps },
  };
}

function chooseDiscardCards(hand, count = 6) {
  const legal = discardableCards(hand, count);
  const suitCounts = SUITS.reduce((counts, suit) => {
    counts[suit.id] = hand.filter((card) => card.type === "suit" && card.suit === suit.id).length;
    return counts;
  }, {});
  const discardScore = (card) => {
    if (card.bout) {
      return 1000;
    }
    if (card.type === "trump") {
      return 160 + card.strength * 2;
    }
    if (card.type === "excuse") {
      return 1000;
    }

    let score = card.points * 22 + card.strength * 0.35;
    const suitCount = suitCounts[card.suit] || 0;
    if (suitCount === 1) {
      score -= 12;
    } else if (suitCount === 2) {
      score -= 6;
    } else if (suitCount >= 6) {
      score += 4;
    }
    if (card.rank === "R") {
      score += 90;
    } else if (card.rank === "D") {
      score += 32;
    } else if (card.rank === "C") {
      score += 18;
    } else if (card.rank === "V") {
      score += 8;
    }
    return score;
  };

  return [...legal]
    .sort((a, b) => {
      const scoreDelta = discardScore(a) - discardScore(b);
      if (Math.abs(scoreDelta) > 0.001) {
        return scoreDelta;
      }
      return a.strength - b.strength;
    })
    .slice(0, count);
}

function suggestedDiscardCards(game) {
  if (!game || game.phase !== "discard" || game.taker !== 0) {
    return [];
  }
  return chooseDiscardCards(game.players[0].hand, game.dogSize || 6);
}

function discardableCards(hand, count = 6) {
  const preferred = hand.filter(
    (card) => card.type === "suit" && card.rank !== "R" && !card.bout
  );
  if (preferred.length >= count) {
    return preferred;
  }

  const withoutBoutsAndKings = hand.filter((card) => !card.bout && card.rank !== "R");
  if (withoutBoutsAndKings.length >= count) {
    return withoutBoutsAndKings;
  }

  return hand.filter((card) => !card.bout);
}
