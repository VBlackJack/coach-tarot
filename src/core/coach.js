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

// Coach decisions: number of simulated deals and time limit of one analysis.
const COACH_WORLDS = 400;
const COACH_MAX_MS = 100;
// A seeded analysis must be repeatable: its number of worlds should not depend on the speed of the machine.
const SEEDED_MAX_MS = 1000;
// Two cards are not told apart when the lost score is under this many standard errors, with a floor.
const EQUIVALENCE_SIGMAS = 1.6;
const EQUIVALENCE_FLOOR = 1;
// Coach score lost for each score point lost beyond the simulation noise.
const REGRET_TO_SCORE = 1;
const BEST_SCORE = 99;
const WORST_SCORE = 1;
// Highest score gaps still read as "close" and "playable"; same values as the labels of the interface.
const CLOSE_GAP = 6;
const PLAYABLE_GAP = 14;
// Smallest differences worth mentioning, used to rank what separates two cards.
const EFFECT_UNITS = { contract: 0.02, margin: 1, trick: 0.15, petit: 0.05 };
const HEURISTIC_REASON_LIMIT = 2;

// Program players. The config levels only give the labels.
const PROGRAM_LEVELS = {
  beginner: { worlds: 6, maxMs: 10, randomRate: 0.35, bidWorlds: 40, bidShift: 0.04, bidNoise: 0.1 },
  normal: { worlds: 40, maxMs: 25, randomRate: 0.04, bidWorlds: 60, bidShift: 0, bidNoise: 0.03 },
  strong: { worlds: 200, maxMs: 120, randomRate: 0, bidWorlds: 240, bidShift: -0.02, bidNoise: 0 },
};
const COMPARISON_LEVEL = { worlds: 20, maxMs: 6 };
const COMPARISON_RUNS = 20;

// Success rate needed to advise each contract.
const BID_THRESHOLDS = { petite: 0.5, garde: 0.58, gardeSans: 0.75, gardeContre: 0.85 };
// Fitted on fully played deals: above one half, corrected rate = 0.5 + (raw - 0.5) * factor.
const SUCCESS_SHRINK = { 3: 0.95, 4: 0.95, 5: 1.1 };
// Program players take more risks than the coach advises, so that about one deal in five is passed out at three
// and four players and a Garde contre stays rare.
const PROGRAM_BID_THRESHOLDS = {
  3: { petite: 0.39, garde: 0.56, gardeSans: 0.75, gardeContre: 0.9 },
  4: { petite: 0.31, garde: 0.5, gardeSans: 0.75, gardeContre: 0.9 },
  5: { petite: 0.55, garde: 0.68, gardeSans: 0.85, gardeContre: 0.97 },
};
// When the auction has removed the Garde, the two higher contracts are tried from a lower success rate (0.65 and
// 0.80 for the advice), provided their average score is positive.
const FORCED_BID_EASING = { gardeSans: 0.1, gardeContre: 0.05 };
const ROUNDING_MARGIN = 1e-9;
const PROFILE_BID_SHIFT = { player: 0, prudent: -0.04, aggressive: 0.06, defender: -0.02 };
// Below this static strength a program player passes without simulating.
const CLEAR_PASS_STRENGTH = { 3: 30, 4: 27, 5: 18 };
// The advice stops on this number of worlds, so that a hand always gets the same one: the success rate is then
// known to about 8 points either way (95 %). The time limit is only a guard for a very slow machine.
const ADVICE_WORLDS = 160;
const ADVICE_MAX_MS = 1000;
// Time limit of a program player's bid.
const PROGRAM_BID_MAX_MS = 110;
const ADVICE_CACHE_LIMIT = 40;
const TRUMP_COUNT = 21;
// Under this many times out of 100, a camp is said to rarely take a trick.
const RARE_RATE = 10;
const DISCARD_MAX_MS = 110;
const PROGRAM_DISCARD_MAX_MS = 30;

const HIGH_TRUMP = 16;
const LONG_SUIT = 5;
const SHORT_TRUMP_SHARE = 0.25;
const PROTECTED_PETIT_TRUMPS = 5;
// A hand strong enough to call its own king and play alone.
const HUGE_HAND_STRENGTH = 60;
const BIG_TRICK_POINTS = 8;
const ROYAL_POINTS = 3.5;
const LOW_POINTS = 0.5;

const adviceCache = new Map();
const discardCache = new Map();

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
  const trumpless = trumplessSeats(game);
  if (trumpsOutside(game, playerIndex) === 0) {
    return [];
  }
  return playersAfterCurrentInTrick(game, playerIndex).filter(
    (index) => voids.get(index)?.has(suitId) && !trumpless.has(index)
  );
}

// Seats that everybody knows to be out of trumps: they discarded a suit card where the rules asked for a trump.
function trumplessSeats(game) {
  const seats = new Set();
  for (const entries of [...(game.trickReviews || []).map((review) => review.cards || []), game.trick || []]) {
    const lead = findLeadCard(entries);
    if (!lead) {
      continue;
    }
    for (const entry of entries) {
      if (entry.card.type === "suit" && !(lead.type === "suit" && entry.card.suit === lead.suit)) {
        seats.add(entry.player);
      }
    }
  }
  return seats;
}

// Upper bound of the trumps in the other hands: all of them but those in the hand of the seat, those played and
// those discarded in sight. Trumps shown in a handful are still in a hand.
function trumpsOutside(game, seat) {
  const gone = [
    ...game.players[seat].hand,
    ...allSeenEntries(game).map((entry) => entry.card),
    ...(game.shownDiscard || []),
    ...(seat === game.taker ? game.discard || [] : []),
  ];
  return TRUMP_COUNT - new Set(gone.filter((card) => card.type === "trump").map((card) => card.id)).size;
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

// `marked` is what the trick scores for its winner: an Excuse that stays with its camp is not part of it.
function explainTrickWinner(entries, winner, game, marked) {
  const winningEntry = getWinningEntry(entries);
  const lead = findLeadCard(entries);
  const trumps = entries.filter((entry) => entry.card.type === "trump");
  const stored = game.trickReviews?.find((review) => review.cards === entries)?.trickPoints;
  const count = marked ?? stored ?? pointsOf(entries.map((entry) => entry.card));
  const points = formatPoints(count);

  if (!winningEntry || !lead) {
    return t("coach.trick.value", { count, points });
  }

  const params = {
    player: playerName(game, winner),
    card: cardPhrase(winningEntry.card),
    suit: lead.suitName,
    count,
    points,
  };
  const say = (key) => tSeat(`coach.trick.${key}`, winner, params);
  // In a slam, the Excuse takes the last trick although another card ranks higher.
  if (winningEntry.player !== winner && entries.some((entry) => entry.player === winner && entry.card.type === "excuse")) {
    return say("excuseSlam");
  }
  if (winningEntry.card.type === "trump" && lead.type === "suit") {
    return say("cut");
  }
  if (winningEntry.card.type === "trump") {
    return say("highestTrump");
  }
  if (trumps.length === 0) {
    return say("highestCard");
  }
  return say("plain");
}

// "le Roi de Coeur", "la Dame de Pique", "l'Atout 5".
function cardPhrase(card) {
  const name = cardName(card);
  if (card.type === "excuse" || card.type === "trump" || card.rank === "1") {
    return t("coach.article.elided", { card: name });
  }
  return t(card.rank === "D" ? "coach.article.feminine" : "coach.article.masculine", { card: name });
}

// The same, to begin a sentence.
function cardSubject(card) {
  const phrase = cardPhrase(card);
  return phrase.charAt(0).toUpperCase() + phrase.slice(1);
}

// The camp of a seat as far as `viewer` may know it.
function seatTeam(game, viewer, seat) {
  return publicTeam(game, viewer, seat);
}

const isKnownCamp = (camp) => camp === "taker" || camp === "defense";

// Rule of thumb evaluation of one card on the current trick. Each reason carries a sign: 1 in favour of the card,
// -1 against it, 0 neutral.
function analyzeCandidate(game, playerIndex, card) {
  const legal = legalCardsFor(game, playerIndex).some((candidate) => candidate.id === card.id);
  if (!legal) {
    return {
      card,
      legal: false,
      score: 0,
      winRate: 0,
      teamWinRate: 0,
      averageSwing: 0,
      averageTeamSwing: 0,
      reasons: [t("coach.reason.illegal", { Card: cardSubject(card) })],
      headline: t("coach.headline.illegal"),
    };
  }

  const lead = findLeadCard(game.trick);
  const currentWinner = trickHolder(game);
  const myCamp = seatTeam(game, playerIndex, playerIndex);
  const currentWinnerTeam = currentWinner ? seatTeam(game, playerIndex, currentWinner.player) : null;
  const trickValue = pointsOf(game.trick.map((entry) => entry.card));
  const afterWinner = trickWinner(game, [...game.trick, { player: playerIndex, card }]);
  const winsNow = afterWinner?.player === playerIndex;
  const winningTeamAfter = afterWinner ? seatTeam(game, playerIndex, afterWinner.player) : null;
  const teamWinNow = winsNow || (isKnownCamp(myCamp) && winningTeamAfter === myCamp);
  const allyIsWinning = Boolean(
    currentWinner && currentWinner.player !== playerIndex && isKnownCamp(myCamp) && currentWinnerTeam === myCamp
  );
  const opponentIsWinning = Boolean(isKnownCamp(myCamp) && isKnownCamp(currentWinnerTeam) && currentWinnerTeam !== myCamp);
  const cuttersAfter = lead?.type === "suit" ? knownCuttersAfter(game, playerIndex, lead.suit) : [];
  const allyCutters = cuttersAfter.filter((index) => isKnownCamp(myCamp) && seatTeam(game, playerIndex, index) === myCamp);
  const opponentCutters = cuttersAfter.filter((index) => {
    const camp = seatTeam(game, playerIndex, index);
    return isKnownCamp(myCamp) && isKnownCamp(camp) && camp !== myCamp;
  });
  // The Excuse stays with its camp, except in the last trick: it then changes camp, unless it wins a slam or the
  // other camp is making one.
  const isExcuse = card.type === "excuse";
  const lastTrick = game.trickNumber === totalTricksOf(game);
  const excuseSlam = isExcuse && lastTrick && winsNow;
  const slamAgainst = game.trickNumber > 1 && campTricks(game, playerTeam(game, playerIndex)) === 0 && !teamWinNow;
  const excuseMoves = isExcuse && lastTrick && !excuseSlam && !slamAgainst;
  const excuseKept = isExcuse && !excuseMoves && !excuseSlam;
  const pointsAtStake = isExcuse ? 0 : card.points;
  const swing = trickValue + pointsAtStake;
  const teamWinRate = teamWinNow ? 1 : 0;
  const attackedDefense = myCamp === "defense" && currentWinnerTeam === "taker";
  const reasons = [];
  // `seat` is given for a sentence about a player, which reads differently for the user.
  const note = (sign, key, params, seat) => {
    const message = `coach.reason.${key}`;
    const named = { card: cardPhrase(card), Card: cardSubject(card), ...params };
    reasons.push({ sign, text: seat === undefined ? t(message, named) : tSeat(message, seat, named) });
  };
  let score = 45 + (winsNow ? 25 : 0) + teamWinRate * 14;
  const averageSwing = winsNow ? swing : -swing * 0.5;
  const averageTeamSwing = teamWinNow ? swing : -swing * 0.5;
  score += Math.max(-10, Math.min(12, averageSwing * 1.2));
  score += Math.max(-10, Math.min(14, averageTeamSwing * 1.2));

  if (!lead) {
    note(0, "lead");
    if (card.type === "trump" && card.strength >= HIGH_TRUMP) {
      score += 5;
      note(1, "bigTrumpLead");
    }
  }

  if (lead?.type === "suit" && card.type === "suit" && card.suit === lead.suit) {
    note(0, "follow", { suit: lead.suitName });
    if (!winsNow && card.points <= LOW_POINTS) {
      score += 8;
      // Points are only known to be given away when the other camp holds the trick.
      if (opponentIsWinning) {
        note(1, "lowFollow");
      }
    }
  }

  if (lead?.type === "suit" && card.type === "trump") {
    const bestTrump = highestTrumpInTrick(game.trick);
    if (card.strength > bestTrump) {
      score += 7;
      note(1, "cut");
    }
    const lowestWinningTrump = legalCardsFor(game, playerIndex)
      .filter((candidate) => candidate.type === "trump" && candidate.strength > bestTrump)
      .sort((a, b) => a.strength - b.strength)[0];
    if (lowestWinningTrump && lowestWinningTrump.id === card.id) {
      score += 10;
      if (game.players[playerIndex].hand.some((item) => item.type === "trump" && item.strength > card.strength)) {
        note(1, "smallestCut");
      }
    }
  }

  if (lead?.type === "trump" && card.type === "trump") {
    if (card.strength > highestTrumpInTrick(game.trick)) {
      score += 8;
      note(1, "overtrump");
    } else {
      note(0, "underTrump");
    }
  }

  if (allyIsWinning && teamWinNow && !isExcuse) {
    if (card.points >= ROYAL_POINTS) {
      score += 18;
      note(1, "loadAlly", { player: playerName(game, currentWinner.player) }, currentWinner.player);
    } else if (!winsNow) {
      score += 5;
      if (card.points <= LOW_POINTS && !(card.type === "trump" && card.strength >= HIGH_TRUMP)) {
        note(1, "followAlly");
      }
    }
  }

  if (opponentIsWinning) {
    const camp = strategicTeamLabel(currentWinnerTeam);
    if (teamWinNow) {
      score += attackedDefense ? 14 : 10;
      note(1, "takeBack", { camp });
    } else if (pointsAtStake >= ROYAL_POINTS) {
      score -= attackedDefense ? 16 : 12;
      note(-1, "giftRoyal", { camp });
    } else if (card.points <= LOW_POINTS) {
      score += 6;
      // Said once: following low already tells that few points are given away.
      if (!reasons.some((reason) => reason.text === t("coach.reason.lowFollow"))) {
        note(1, "limitLoss");
      }
    }
  }

  if (lead?.type === "suit" && allyCutters.length > 0 && card.type === "trump" && card.strength >= 14 && !winsNow) {
    score -= 8;
    note(-1, "allyVoid", { player: playerName(game, allyCutters[0]), suit: lead.suitName }, allyCutters[0]);
  }

  if (lead?.type === "suit" && opponentCutters.length > 0 && pointsAtStake >= ROYAL_POINTS && !winsNow) {
    score -= 8;
    note(-1, "opponentVoid", { player: playerName(game, opponentCutters[0]), suit: lead.suitName }, opponentCutters[0]);
  }

  if (card.bout && !isExcuse) {
    if (teamWinNow && teamWinRate >= 0.65) {
      score += 4;
      // Certain only when nobody plays after.
      if (game.trick.length === game.players.length - 1) {
        note(1, "boutSafe");
      }
    } else {
      score -= 18;
      note(-1, "boutUnsafe");
    }
  }

  if (pointsAtStake >= ROYAL_POINTS && !teamWinNow) {
    score -= 13;
    note(-1, "royalRisk");
  }

  if (teamWinNow && swing >= BIG_TRICK_POINTS) {
    score += 10;
    note(1, "bigTrick");
  }

  if (excuseSlam) {
    note(1, "excuseSlam");
  } else if (excuseMoves) {
    score -= 18;
    note(-1, "excuseLast");
  } else if (excuseKept) {
    score -= game.trick.length <= 1 ? 8 : 2;
    note(0, "excuse");
  }

  if (reasons.length === 0) {
    note(0, "none");
  }

  return {
    card,
    legal: true,
    score: Math.max(WORST_SCORE, Math.min(BEST_SCORE, Math.round(score))),
    rawScore: Math.round(score),
    winRate: winsNow ? 1 : 0,
    teamWinRate,
    averageSwing,
    averageTeamSwing,
    reasons,
    headline: buildHeadline(card, winsNow, teamWinNow, averageTeamSwing, card.bout && !excuseKept),
    currentWinner: currentWinner?.player,
    currentWinnerTeam,
    winningTeamAfter,
    winsNow,
    teamWinNow,
  };
}

function buildHeadline(card, winsNow, teamWinNow, averageTeamSwing, atRisk) {
  const key =
    teamWinNow && !winsNow
      ? "helps"
      : winsNow
        ? "takes"
        : averageTeamSwing > 2.5
          ? "gains"
          : atRisk
            ? "careful"
            : "playable";
  return t(`coach.headline.${key}`, { card: cardName(card) });
}

// Analyses of every playable card, best first. With samples === 0 only the rules of thumb are used; otherwise the
// whole deal is simulated on the information available to the seat.
function bestAnalysis(game, playerIndex, samples = 80, options = {}) {
  const legal = legalCardsFor(game, playerIndex);
  // Lesson positions are not full deals: they cannot be played to the end.
  if (samples !== 0 && game.kind !== "scenario") {
    return simulatedAnalyses(game, playerIndex, options);
  }
  const analyses = legal.map((card) => analyzeCandidate(game, playerIndex, card));
  if (game.kind === "scenario") {
    rankLessonCards(analyses);
  }
  return analyses
    .sort((a, b) => b.score - a.score)
    .map((analysis) => ({ ...analysis, reasons: analysis.reasons.map((reason) => reason.text) }));
}

// In a lesson the best card gets the top score, and a trump higher than needed to take the trick costs points.
function rankLessonCards(analyses) {
  const winningTrumps = analyses.filter((item) => item.winsNow && item.card.type === "trump");
  const smallest = Math.min(...winningTrumps.map((item) => item.card.strength));
  for (const analysis of winningTrumps) {
    analysis.rawScore -= analysis.card.strength - smallest;
  }
  const best = Math.max(...analyses.map((item) => item.rawScore));
  for (const analysis of analyses) {
    analysis.score = Math.max(WORST_SCORE, BEST_SCORE - (best - analysis.rawScore));
  }
}

function simulatedAnalyses(game, playerIndex, options) {
  const result = TarotEngine.analyze(TarotEngine.buildView(game, playerIndex), {
    worlds: options.worlds ?? COACH_WORLDS,
    maxMs: options.maxMs ?? (options.seed === undefined ? COACH_MAX_MS : SEEDED_MAX_MS),
    seed: options.seed,
  });
  const top = Math.max(...result.cards.map((item) => item.utility));
  const analyses = result.cards.map((item) => {
    const base = analyzeCandidate(game, playerIndex, cardById(item.cardId));
    const regret = top - item.utility;
    const noise = Math.max(EQUIVALENCE_FLOOR, EQUIVALENCE_SIGMAS * item.standardError);
    const score = Math.round(BEST_SCORE - REGRET_TO_SCORE * Math.max(0, regret - noise));
    return {
      ...base,
      score: Math.max(WORST_SCORE, Math.min(BEST_SCORE, score)),
      winRate: item.selfRate,
      teamWinRate: item.trickRate,
      averageSwing: item.selfSwing,
      averageTeamSwing: item.trickSwing,
      contractRate: item.contractRate,
      expectedMargin: item.margin,
      petitRate: item.petitRate,
      regret,
      equivalent: regret <= noise,
      worlds: result.worlds,
    };
  });
  analyses.sort(
    (a, b) =>
      b.score - a.score || a.regret - b.regret || a.card.points - b.card.points || a.card.strength - b.card.strength
  );
  return analyses.map((analysis, index) => explainAnalysis(analyses, analysis, index, game, playerIndex));
}

// Every rate is shown rounded down: a rate just under a threshold never reads as reaching it.
function displayRate(rate) {
  return Math.floor(rate * 100 + ROUNDING_MARGIN);
}

function marginPhrase(margin) {
  const points = Math.round(margin);
  if (points === 0) {
    return t("coach.margin.even");
  }
  return t(points > 0 ? "coach.margin.ahead" : "coach.margin.behind", { count: Math.abs(points) });
}

// The largest difference with `other` that goes the way of the verdict.
function mainEffect(analysis, other, direction) {
  const effects = [
    { key: "contract", value: analysis.contractRate, reference: other.contractRate, shown: displayRate },
    { key: "margin", value: analysis.expectedMargin, reference: other.expectedMargin, shown: Math.round },
    { key: "trick", value: analysis.teamWinRate, reference: other.teamWinRate, shown: displayRate },
  ];
  if (analysis.petitRate !== null && other.petitRate !== null) {
    effects.push({ key: "petit", value: analysis.petitRate, reference: other.petitRate, shown: displayRate });
  }
  return effects
    .filter((effect) => (effect.shown(effect.value) - effect.shown(effect.reference)) * direction > 0)
    .map((effect) => ({ ...effect, size: Math.abs(effect.value - effect.reference) / EFFECT_UNITS[effect.key] }))
    .sort((a, b) => b.size - a.size)[0];
}

function simulationReason(analyses, analysis, index) {
  const card = { card: cardPhrase(analysis.card), Card: cardSubject(analysis.card) };
  if (analyses.length === 1) {
    return t("coach.simulation.only", card);
  }
  const isBest = index === 0;
  const other = analyses[isBest ? 1 : 0];
  const params = { ...card, other: cardPhrase(other.card) };
  if (isBest && other.equivalent) {
    return t("coach.simulation.tiedBest", params);
  }
  if (!isBest && analysis.equivalent) {
    return t("coach.simulation.tied", params);
  }

  const effect = mainEffect(analysis, other, isBest ? 1 : -1);
  if (!effect) {
    return t(isBest ? "coach.simulation.overallBest" : "coach.simulation.overall", params);
  }
  const shown = (value) => (effect.key === "margin" ? marginPhrase(value) : displayRate(value));
  return t(`coach.simulation.${effect.key}`, {
    ...params,
    value: shown(effect.value),
    reference: shown(effect.reference),
  });
}

// Who holds the trick on the table. The Excuse alone holds nothing, unless it closes a slam.
function trickHolder(game) {
  return findLeadCard(game.trick) || excuseWinsTrick(game, game.trick) ? trickWinner(game) : null;
}

// One true fact of the position that helps to choose among cards the simulations do not separate, or null.
// A review is read once the trick is over: `past` words the fact as it was before the card.
function tacticalReason(game, seat, card, past = false) {
  const when = (key) => `coach.${past ? "before" : "tactic"}.${key}`;
  const hand = game.players[seat].hand;
  const camp = seatTeam(game, seat, seat);
  const leading = game.trick.length === 0;
  const holding = trickHolder(game);
  if (holding) {
    const holder = holding.player;
    const holderCamp = seatTeam(game, seat, holder);
    if (holder !== seat && isKnownCamp(camp) && isKnownCamp(holderCamp)) {
      const key = when(holderCamp === camp ? "allyHolds" : "opponentHolds");
      return tSeat(key, holder, { player: playerName(game, holder) });
    }
  }
  const suit = leading ? card.suit : findLeadCard(game.trick)?.suit;
  const holdsCalled = hand.some((item) => item.id === game.calledCard?.id);
  const calledInDog = (game.revealedDog || []).some((item) => item.id === game.calledCard?.id);
  if (suit && game.calledCard?.suit === suit && !game.partnerRevealed && !holdsCalled && !calledInDog) {
    return t(when("calledSuit"), { suit: game.calledCard.suitName });
  }
  if (leading && card.type === "suit") {
    const length = hand.filter((item) => item.suit === card.suit).length;
    if (length >= LONG_SUIT) {
      return t(when("longSuit"), { suit: card.suitName, count: length });
    }
  }
  if (card.type === "trump") {
    const outside = trumpsOutside(game, seat);
    if (outside > 0) {
      return t(when("trumpsLeft"), { count: outside });
    }
  }
  if (camp === "taker" && game.trickReviews?.length) {
    // More bouts can only lower the target: what is missing is an upper bound.
    const score = publicScore(game, seat);
    const missing = score.target - score.takerPoints;
    if (!score.partnerUnknown && missing > 0) {
      return t(when("pointsNeeded"), { count: missing, points: formatPoints(missing) });
    }
  }
  if (!leading && game.trick.length === game.players.length - 1) {
    return t(when("lastToPlay"));
  }
  return null;
}

// Card points that leave with the card: the Excuse keeps its own, except in the last trick.
function pointsAtRisk(game, card) {
  if (card.type !== "excuse") {
    return card.points;
  }
  const lost = game.trickNumber === totalTricksOf(game) && campTricks(game, playerTeam(game, game.currentPlayer)) > 0;
  return lost ? card.points : 0;
}

// The measured difference between the advised card and the played one.
function measuredDifference(best, played, names) {
  if (!Number.isFinite(best.contractRate) || !Number.isFinite(played.contractRate)) {
    return t("coach.choice.preferred", names);
  }
  if (displayRate(best.contractRate) > displayRate(played.contractRate)) {
    return t("coach.choice.contract", {
      ...names,
      value: displayRate(best.contractRate),
      reference: displayRate(played.contractRate),
    });
  }
  if (Math.round(best.expectedMargin) > Math.round(played.expectedMargin)) {
    return t("coach.choice.margin", {
      ...names,
      value: marginPhrase(best.expectedMargin),
      reference: marginPhrase(played.expectedMargin),
    });
  }
  return t("coach.choice.overall", names);
}

// One cause of the difference, only when the cards in sight or the simulations establish it.
function concreteCause(best, played, game, seat, names) {
  const camp = seatTeam(game, seat, seat);
  const leading = game.trick.length === 0;
  const last = game.trick.length === game.players.length - 1;
  const playedRisk = pointsAtRisk(game, played.card);
  const bestRisk = pointsAtRisk(game, best.card);
  const holder = trickHolder(game);
  const holderCamp = holder ? seatTeam(game, seat, holder.player) : null;
  const opponentHolds = isKnownCamp(camp) && isKnownCamp(holderCamp) && camp !== holderCamp;
  const rates = Number.isFinite(best.teamWinRate) && Number.isFinite(played.teamWinRate);

  if (last && opponentHolds && best.teamWinNow && !played.teamWinNow) {
    return t("coach.cause.bestTakes", names);
  }
  if (last && !played.teamWinNow && opponentHolds && playedRisk - bestRisk >= 1) {
    const cut = findLeadCard(game.trick)?.type === "suit" && played.card.type === "suit" && holder.card.type === "trump";
    return t(cut ? "coach.cause.cut" : "coach.cause.given", { ...names, count: playedRisk, points: formatPoints(playedRisk) });
  }
  if (last && best.teamWinNow && played.teamWinNow && bestRisk - playedRisk >= 1.5) {
    return t("coach.cause.saved", { ...names, count: bestRisk, points: formatPoints(bestRisk) });
  }
  if (!last && rates && playedRisk >= 1.5 && playedRisk > bestRisk && played.teamWinRate < 0.5) {
    const figures = { rate: displayRate(played.teamWinRate), count: playedRisk, points: formatPoints(playedRisk) };
    return t(figures.rate < RARE_RATE ? "coach.cause.rarely" : "coach.cause.exposed", { ...names, ...figures });
  }
  if (played.card.id === PETIT_ID && best.petitRate - played.petitRate >= 0.1) {
    return t("coach.cause.petit", { ...names, value: displayRate(best.petitRate), reference: displayRate(played.petitRate) });
  }
  const bigTrump = played.card.type === "trump" && played.card.strength >= HIGH_TRUMP;
  const trickPoints = pointsOf(game.trick.map((entry) => entry.card));
  if (bigTrump && !leading && trickPoints < BIG_TRICK_POINTS / 2 &&
      !(best.card.type === "trump" && best.card.strength >= played.card.strength)) {
    return t("coach.cause.bigTrump", { ...names, count: trickPoints, points: formatPoints(trickPoints) });
  }
  if (last && best.winsNow && played.winsNow && played.card.type === "trump" && best.card.type === "trump" &&
      best.card.strength < played.card.strength) {
    return t("coach.cause.smallerTrump", names);
  }
  if (leading && played.card.type === "suit" && best.card.suit !== played.card.suit) {
    const voids = knownVoidSuits(game);
    const trumpless = trumplessSeats(game);
    const anyTrump = trumpsOutside(game, seat) > 0;
    const cutter = game.players.findIndex((_, other) => {
      const otherCamp = seatTeam(game, seat, other);
      return anyTrump && !trumpless.has(other) && other !== seat && isKnownCamp(camp) && isKnownCamp(otherCamp) &&
        otherCamp !== camp && voids.get(other)?.has(played.card.suit);
    });
    if (cutter >= 0) {
      const figures = { ...names, player: playerName(game, cutter), suit: played.card.suitName };
      return tSeat("coach.cause.voidSuit", cutter, figures);
    }
  }
  if (!last && rates && best.teamWinRate - played.teamWinRate >= EFFECT_UNITS.trick) {
    return t("coach.cause.trickRate", { ...names, value: displayRate(best.teamWinRate), reference: displayRate(played.teamWinRate) });
  }
  return null;
}

// One or two sentences on the card the user played, compared with the advised one only. `best` and `played` are
// analyses from bestAnalysis; `context` is { game, seat } as they were before the card left the hand.
function explainChoice(best, played, { game, seat = 0 }) {
  const names = {
    best: cardPhrase(best.card),
    Best: cardSubject(best.card),
    played: cardPhrase(played.card),
    Played: cardSubject(played.card),
  };
  if (legalCardsFor(game, seat).length === 1) {
    return [t("coach.choice.only", names)];
  }
  const same = best.card.id === played.card.id;
  if (same) {
    const tactic = tacticalReason(game, seat, played.card, true);
    return [t("coach.choice.best", names), ...(tactic ? [tactic] : [])];
  }
  if (played.equivalent) {
    return [t("coach.choice.tied", names)];
  }
  if (best.score - played.score <= CLOSE_GAP) {
    return [t("coach.choice.close", names)];
  }
  const cause = concreteCause(best, played, game, seat, names);
  return [measuredDifference(best, played, names), ...(cause ? [cause] : [])];
}

function explainAnalysis(analyses, analysis, index, game, seat) {
  const direction = analysis.equivalent ? 1 : -1;
  const reasons = [simulationReason(analyses, analysis, index)].concat(
    analysis.reasons
      .filter((reason) => reason.sign === direction)
      .slice(0, HEURISTIC_REASON_LIMIT)
      .map((reason) => reason.text)
  );
  // Cards that are not told apart still deserve a word on the position.
  if (analyses.length > 1 && analysis.equivalent && reasons.length === 1) {
    const tactic = tacticalReason(game, seat, analysis.card);
    if (tactic) {
      reasons.push(tactic);
    }
  }
  const gap = analyses[0].score - analysis.score;
  const key =
    index === 0 ? "best" : analysis.equivalent ? "tied" : gap <= CLOSE_GAP ? "close" : gap <= PLAYABLE_GAP ? "weaker" : "costly";
  return { ...analysis, reasons, headline: t(`coach.verdict.${key}`, { card: cardName(analysis.card) }) };
}

function programLevel(id = state.settings.opponentLevel) {
  return PROGRAM_LEVELS[id] || PROGRAM_LEVELS.normal;
}

function chooseOpponentCard(game, playerIndex, options = {}) {
  const legal = legalCardsFor(game, playerIndex);
  if (legal.length <= 1) {
    return legal[0];
  }
  if (options.samples === 0) {
    return chooseHeuristicCard(game, playerIndex, legal, options);
  }

  const level = programLevel(options.level);
  const result = TarotEngine.analyze(TarotEngine.buildView(game, playerIndex), {
    worlds: options.worlds ?? level.worlds,
    maxMs: options.maxMs ?? level.maxMs,
    seed: options.seed,
  });
  const ranked = [...result.cards].sort((a, b) => b.utility - a.utility);
  const careless = Math.random() < (options.randomness ?? level.randomRate);
  const pick = careless ? Math.floor(Math.random() * Math.ceil(ranked.length / 2)) : 0;
  return legal.find((card) => card.id === ranked[pick].cardId) || legal[0];
}

// Quick choice by the rules of thumb, without any simulation.
function chooseHeuristicCard(game, playerIndex, legal, options) {
  const level = OPPONENT_LEVELS[options.level] || opponentLevel();
  const analyses = legal.map((card) => analyzeCandidate(game, playerIndex, card));
  adjustAnalysisForProfile(game, playerIndex, analyses);
  analyses.sort((a, b) => b.score - a.score);

  if (Math.random() < (options.randomness ?? level.randomness) && analyses.length > 1) {
    const top = analyses.slice(0, 3);
    return top[Math.floor(Math.random() * top.length)].card;
  }
  return analyses[0]?.card || legal[0];
}

function adjustAnalysisForProfile(game, playerIndex, analyses) {
  const profile = game.players[playerIndex].profile || OPPONENT_PROFILES[0];
  const myCamp = seatTeam(game, playerIndex, playerIndex);

  for (const analysis of analyses) {
    if (profile.id === "aggressive" && analysis.card.type === "trump" && analysis.card.strength >= 15) {
      analysis.score += 3;
    }
    const exposed = analysis.card.bout && analysis.card.type !== "excuse";
    if (profile.id === "prudent" && exposed && analysis.teamWinRate < 0.75) {
      analysis.score -= 10;
    }
    if (
      profile.id === "defender" &&
      myCamp === "defense" &&
      analysis.currentWinnerTeam === "taker" &&
      analysis.teamWinNow
    ) {
      analysis.score += 7;
    }
    analysis.score = Math.max(WORST_SCORE, Math.min(BEST_SCORE, analysis.score));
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

  for (const card of game.shownDiscard || []) {
    ids.add(card.id);
  }
  for (const handful of game.handfuls || []) {
    for (const id of handful.cards || []) {
      ids.add(id);
    }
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

// Stable number built from a text, so that the same hand always gets the same simulated advice.
function textSeed(text) {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 16777619);
  }
  return hash >>> 0;
}

function calibratedSuccess(raw, playerCount) {
  return raw <= 0.5 ? raw : Math.min(1, 0.5 + (raw - 0.5) * (SUCCESS_SHRINK[playerCount] || 1));
}

function calibratedEstimates(estimates, playerCount) {
  return Object.fromEntries(
    Object.entries(estimates).map(([id, estimate]) => [
      id,
      { success: calibratedSuccess(estimate.success, playerCount), value: estimate.value },
    ])
  );
}

// Highest contract whose success rate is high enough. The two contracts without the dog must also pay more.
function isForcedAuction(options) {
  return options.length > 0 && !options.includes("garde");
}

// Contract worth taking above a Garde already announced, or null.
function forcedContract(estimates, thresholds, shift, options) {
  const reaches = (id) =>
    options.includes(id) &&
    estimates[id].value > 0 &&
    estimates[id].success >= thresholds[id] - FORCED_BID_EASING[id] - shift - ROUNDING_MARGIN;
  const sans = reaches("gardeSans");
  if (reaches("gardeContre") && (!sans || estimates.gardeContre.value > estimates.gardeSans.value)) {
    return "gardeContre";
  }
  return sans ? "gardeSans" : null;
}

function contractForEstimates(estimates, thresholds = BID_THRESHOLDS, shift = 0, options = CONTRACT_ORDER) {
  if (isForcedAuction(options)) {
    const forced = forcedContract(estimates, thresholds, shift, options);
    if (forced) {
      return forced;
    }
  }
  const reaches = (id) => estimates[id].success >= thresholds[id] - shift;
  if (reaches("gardeContre") && estimates.gardeContre.value > estimates.gardeSans.value) {
    return "gardeContre";
  }
  if (reaches("gardeSans") && estimates.gardeSans.value > estimates.garde.value) {
    return "gardeSans";
  }
  if (reaches("garde")) {
    return "garde";
  }
  return reaches("petite") ? "petite" : PASS_BID;
}

function estimatesFor(game, playerIndex, options) {
  const playerCount = game.players.length;
  const hand = game.players[playerIndex].hand;
  const raw = TarotEngine.estimateContracts(
    hand.map((card) => card.id),
    {
      ...options,
      playerCount,
      seat: playerIndex,
      first: game.leader ?? 0,
      calledCard: playerCount === CALLING_PLAYER_COUNT ? chooseCallFromHand(hand, callableCards(game, playerIndex)).cardId : null,
    }
  );
  return calibratedEstimates(raw, playerCount);
}

function chooseOpponentBid(game, playerIndex) {
  if (game.testDeal === "dog-easter-egg" && playerIndex !== 0) {
    return PASS_BID;
  }

  const player = game.players[playerIndex];
  if (evaluateHandForBid(player.hand) < CLEAR_PASS_STRENGTH[game.players.length]) {
    return PASS_BID;
  }

  const level = programLevel();
  const playerCount = game.players.length;
  const estimates = estimatesFor(game, playerIndex, { worlds: level.bidWorlds, maxMs: PROGRAM_BID_MAX_MS });
  const shift =
    (PROFILE_BID_SHIFT[player.profile?.id] || 0) +
    level.bidShift +
    (Math.random() - 0.5) * level.bidNoise;
  const options = nextContractOptions(game.bidding.highestContractId);
  const desired = contractForEstimates(estimates, PROGRAM_BID_THRESHOLDS[playerCount], shift, options);
  return options.includes(desired) ? desired : PASS_BID;
}

function handWeakness(hand, playerCount) {
  const trumps = hand.filter((card) => card.type === "trump");
  if (!hand.some((card) => card.bout)) {
    return t("coach.bid.noBout", { target: targetForBouts(0) });
  }
  if (trumps.length < hand.length * SHORT_TRUMP_SHARE) {
    return t("coach.bid.fewTrumps");
  }
  if (hand.some((card) => card.id === "trump-1") && trumps.length < PROTECTED_PETIT_TRUMPS) {
    return t("coach.bid.exposedPetit");
  }
  const holds = (suit, rank) => hand.some((card) => card.id === `${suit.id}-${rank}`);
  const bare = SUITS.find((suit) => holds(suit, "D") && !holds(suit, "R"));
  if (bare) {
    return t("coach.bid.bareQueen", { suit: bare.name });
  }
  const loose = SUITS.find(
    (suit) => hand.filter((card) => card.suit === suit.id).length >= LONG_SUIT && !holds(suit, "R")
  );
  return loose ? t("coach.bid.looseSuit", { suit: loose.name }) : null;
}

function biddingReasons(game, hand, advice) {
  const bouts = hand.filter((card) => card.bout).length;
  const trumps = hand.filter((card) => card.type === "trump");
  const high = trumps.filter((card) => card.strength >= HIGH_TRUMP).length;
  const quoted = advice.recommended === PASS_BID ? "petite" : advice.recommended;
  // Rounded like the figure of the panel.
  const rate = displayRate(advice.estimates[quoted].success);
  const reasons = [t("coach.bid.success", { contract: CONTRACTS[quoted].name, rate })];
  if (bouts) {
    reasons.push(t("coach.bid.bouts", { count: bouts, target: targetForBouts(bouts) }));
  }
  if (trumps.length) {
    const key = high ? "coach.bid.trumpsHigh" : "coach.bid.trumps";
    reasons.push(t(key, { count: trumps.length, high, strength: HIGH_TRUMP }));
  }
  if (isForcedAuction(advice.options) && advice.recommended !== PASS_BID) {
    reasons.push(t("coach.bid.forced", { contract: CONTRACTS[advice.recommended].name }));
  }
  const weakness = handWeakness(hand, game.players.length);
  if (weakness) {
    reasons.push(weakness);
  }
  if (advice.recommended === PASS_BID && advice.desired !== PASS_BID) {
    reasons.push(t("coach.bid.outbid"));
  }
  return reasons;
}

// Called at every render: the simulation is kept for each hand and auction state.
function biddingAdvice(game, playerIndex = 0) {
  const hand = game.players[playerIndex].hand;
  // The simulation depends on the hand and the table, not on the auction: the seed leaves the auction out.
  const handKey = [game.players.length, playerIndex, game.leader, ...hand.map((card) => card.id)].join("|");
  const key = `${handKey}|${game.bidding.highestContractId || ""}`;
  const cached = adviceCache.get(key);
  if (cached) {
    return cached;
  }

  const estimates = estimatesFor(game, playerIndex, {
    worlds: ADVICE_WORLDS,
    maxMs: ADVICE_MAX_MS,
    seed: textSeed(handKey),
  });
  const options = nextContractOptions(game.bidding.highestContractId);
  const desired = contractForEstimates(estimates, BID_THRESHOLDS, 0, options);
  const advice = {
    strength: evaluateHandForBid(hand),
    desired,
    recommended: options.includes(desired) ? desired : PASS_BID,
    options,
    estimates,
    stats: {
      trumps: hand.filter((card) => card.type === "trump").length,
      bouts: hand.filter((card) => card.bout).length,
      kings: hand.filter((card) => card.rank === "R").length,
      highTrumps: hand.filter((card) => card.type === "trump" && card.strength >= HIGH_TRUMP).length,
    },
  };
  advice.reasons = biddingReasons(game, hand, advice);

  if (adviceCache.size >= ADVICE_CACHE_LIMIT) {
    adviceCache.delete(adviceCache.keys().next().value);
  }
  adviceCache.set(key, advice);
  return advice;
}

// Which card to call, from the hand of the caller only.
function chooseCallFromHand(hand, callable) {
  const huge = evaluateHandForBid(hand) >= HUGE_HAND_STRENGTH;
  const options = callable.map((cardId) => {
    const card = cardById(cardId);
    const suit = hand.filter((item) => item.suit === card.suit);
    const held = suit.some((item) => item.id === cardId);
    const backing = suit.some((item) => item.strength === card.strength - 1);
    let score;
    if (held) {
      // Calling one's own card means playing alone.
      score = huge ? 1 : -100 + suit.length;
    } else {
      score = 2 + (backing ? 4 : 0) + Math.min(suit.length, 4) - (suit.length === 0 ? 2 : 0);
    }
    return { cardId, card, held, backing, length: suit.length, score };
  });
  return options.reduce((best, option) => (option.score > best.score ? option : best));
}

function chooseOpponentCall(game, seat) {
  return chooseCallFromHand(game.players[seat].hand, callableCards(game, seat)).cardId;
}

function suggestedCall(game) {
  const seat = game.taker ?? 0;
  const choice = chooseCallFromHand(game.players[seat].hand, callableCards(game, seat));
  const params = { card: cardPhrase(choice.card), suit: choice.card.suitName, count: choice.length };
  const reasons = [];
  if (choice.held) {
    reasons.push(t("coach.call.alone", params));
  } else {
    if (choice.backing) {
      reasons.push(t("coach.call.backing", params));
    }
    reasons.push(t(choice.length ? "coach.call.length" : "coach.call.void", params));
    reasons.push(t("coach.call.partner", params));
  }
  return { cardId: choice.cardId, reasons };
}

// Static discard, used when the table situation is unknown.
function heuristicDiscardCards(hand, count = 6) {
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

// `context` is { game, seat } or { playerCount, seat, first, calledCard }. Without it the static choice is used.
function chooseDiscardCards(hand, count = 6, context = null) {
  if (!context) {
    return heuristicDiscardCards(hand, count);
  }

  const { game } = context;
  const playerCount = context.playerCount ?? game?.players.length ?? state.settings.playerCount;
  const calledCard = context.calledCard ?? game?.calledCard;
  const seat = context.seat ?? game?.taker ?? 0;
  // The advice to the user may take longer than a program player.
  const forUser = seat === 0 && !game?.simulation;
  const plan = TarotEngine.planDiscard(
    {
      hand: hand.map((card) => card.id),
      size: count,
      playerCount,
      seat,
      first: context.first ?? game?.leader ?? 0,
      calledCard: typeof calledCard === "string" ? calledCard : calledCard?.id,
    },
    { maxMs: forUser ? DISCARD_MAX_MS : PROGRAM_DISCARD_MAX_MS, seed: context.seed }
  );
  if (plan.discard.length !== count) {
    return heuristicDiscardCards(hand, count);
  }
  return plan.discard.map((cardId) => hand.find((card) => card.id === cardId));
}

function suggestedDiscardCards(game) {
  if (!game || game.phase !== "discard" || game.taker !== 0) {
    return [];
  }
  const hand = game.players[0].hand;
  const count = game.dogSize || 6;
  const key = [game.players.length, game.calledCard?.id, game.leader, ...hand.map((card) => card.id)].join("|");
  if (!discardCache.has(key)) {
    discardCache.clear();
    const chosen = chooseDiscardCards(hand, count, { game, seat: 0, seed: textSeed(key) });
    discardCache.set(key, chosen.map((card) => card.id));
  }
  return discardCache.get(key).map((cardId) => hand.find((card) => card.id === cardId));
}

// ---- the same deal played by the program, to compare with the result of the user ----

// Rebuilds the deal up to the first card, with the same contract and taker.
function comparisonDeal(game) {
  const deal = createNewGame(game.kind, game.players.length, {
    dealer: game.initialDeal.dealer,
    initialDeal: game.initialDeal,
  });
  deal.taker = game.taker;
  deal.contract = game.contract;
  deal.players.forEach((player, index) => {
    Object.assign(player, { team: index === game.taker ? "taker" : "defense" });
  });
  // The discard of another taker is kept; the program makes its own call and discard in place of the user.
  const keptDiscard = game.taker !== 0 && game.contract.dogMode === "take" && game.discard?.length > 0;
  deal.simulation = !keptDiscard;

  if (game.players.length === CALLING_PLAYER_COUNT) {
    deal.phase = "call";
    const called = game.taker !== 0 && game.calledCard ? game.calledCard.id : chooseOpponentCall(deal, game.taker);
    applyCall(deal, called);
  } else {
    prepareGameAfterBidding(deal);
  }

  if (keptDiscard) {
    deal.players[deal.taker].hand = sortHand([...deal.players[deal.taker].hand, ...deal.dog]);
    deal.dog = [];
    applyDiscard(deal, game.discard.map((card) => card.id));
    deal.phase = "playing";
    deal.simulation = true;
  }
  return deal;
}

function playComparisonDeal(game) {
  const deal = comparisonDeal(game);
  while (deal.phase === "playing") {
    if (deal.trickComplete) {
      resolveTrick(deal);
      continue;
    }
    const seat = deal.currentPlayer;
    const card = chooseOpponentCard(deal, seat, { ...COMPARISON_LEVEL, randomness: 0 });
    if (!card || !playCard(deal, seat, card.id)) {
      break;
    }
  }
  return playerFinalScore(deal, 0);
}

// One step plays one full deal; the interface calls step() until it returns false.
function createCoachComparison(game, { runs = COMPARISON_RUNS } = {}) {
  // Without the cards as first dealt there is nothing to replay.
  if (!game.initialDeal) {
    return { step: () => false, result: () => null };
  }
  const scores = [];
  const userScore = playerFinalScore(game, 0);
  return {
    step() {
      if (scores.length < runs) {
        scores.push(playComparisonDeal(game));
      }
      return scores.length < runs;
    },
    result() {
      const played = scores.length;
      return {
        runs: played,
        userScore,
        mean: played ? scores.reduce((sum, score) => sum + score, 0) / played : 0,
        min: played ? Math.min(...scores) : 0,
        max: played ? Math.max(...scores) : 0,
        contractId: game.contract.id,
      };
    },
  };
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
