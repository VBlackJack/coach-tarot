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

function cloneGame(game) {
  return {
    ...game,
    players: game.players.map((player) => ({
      ...player,
      hand: player.hand.map(cloneCard),
      won: player.won ? player.won.map(cloneCard) : [],
    })),
    revealedDog: (game.revealedDog || []).map(cloneCard),
    shownDiscard: (game.shownDiscard || []).map(cloneCard),
    bidding: game.bidding
      ? {
          ...game.bidding,
          passed: [...(game.bidding.passed || [])],
          spoken: [...(game.bidding.spoken || [])],
          history: (game.bidding.history || []).map((entry) => ({ ...entry })),
        }
      : game.bidding,
    handfuls: (game.handfuls || []).map((handful) => ({ ...handful, cards: [...(handful.cards || [])] })),
    pendingExcuseCompensations: (game.pendingExcuseCompensations || []).map((entry) => ({ ...entry })),
    cancelled: game.cancelled ? { ...game.cancelled } : null,
    dog: game.dog ? game.dog.map(cloneCard) : [],
    discard: game.discard ? game.discard.map(cloneCard) : [],
    trick: game.trick.map((entry) => ({ player: entry.player, card: cloneCard(entry.card) })),
    trickComplete: game.trickComplete || false,
    lastPlay: game.lastPlay ? { ...game.lastPlay, card: cloneCard(game.lastPlay.card) } : null,
    calledCard: game.calledCard ? cloneCard(game.calledCard) : null,
    playedCards: (game.playedCards || []).map((entry) => ({
      player: entry.player,
      trickNumber: entry.trickNumber,
      card: cloneCard(entry.card),
    })),
    trickReviews: game.trickReviews ? [...game.trickReviews] : [],
    log: [...game.log],
  };
}

function defaultDrillStats() {
  return Object.fromEntries(DRILL_TYPES.map((type) => [type, { attempts: 0, successes: 0, streak: 0, best: 0 }]));
}

function defaultProgress() {
  return {
    completedLessons: 0,
    learningAttempts: 0,
    goodLearningChoices: 0,
    gamesFinished: 0,
    takerWins: 0,
    defenseWins: 0,
    userWins: 0,
    cumulativeTakerScore: 0,
    cumulativeDefenseScore: 0,
    cumulativeUserScore: 0,
    cumulativeCoachGap: 0,
    analyzedGameChoices: 0,
    coachScale: COACH_SCALE,
    lastMode: "home",
    drills: defaultDrillStats(),
  };
}

function defaultSettings() {
  return {
    playerCount: 4,
    opponentSpeed: "slow",
    opponentLevel: "normal",
    coachMode: "full",
    sideTab: "coach",
    sidePanel: "actions",
    navCollapsed: false,
    sidePanelCollapsed: false,
    cardSize: "normal",
  };
}

function finiteNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function nonNegativeInteger(value, fallback = 0) {
  return Math.max(0, Math.trunc(finiteNumber(value, fallback)));
}

function sanitizeDrillStats(input) {
  const stats = defaultDrillStats();
  for (const type of DRILL_TYPES) {
    const source = input?.[type];
    const attempts = nonNegativeInteger(source?.attempts);
    const successes = Math.min(attempts, nonNegativeInteger(source?.successes));
    const streak = Math.min(successes, nonNegativeInteger(source?.streak));
    const best = Math.min(successes, Math.max(streak, nonNegativeInteger(source?.best)));
    stats[type] = { attempts, successes, streak, best };
  }
  return stats;
}

function sanitizeProgress(input = {}) {
  const defaults = defaultProgress();
  const source = input && typeof input === "object" ? input : {};
  const stats = { ...defaults };

  for (const field of [
    "completedLessons",
    "learningAttempts",
    "goodLearningChoices",
    "gamesFinished",
    "takerWins",
    "defenseWins",
    "userWins",
    "analyzedGameChoices",
  ]) {
    stats[field] = nonNegativeInteger(source[field], defaults[field]);
  }

  for (const field of [
    "cumulativeTakerScore",
    "cumulativeDefenseScore",
    "cumulativeUserScore",
    "cumulativeCoachGap",
  ]) {
    stats[field] = finiteNumber(source[field], defaults[field]);
  }

  // Coach gaps measured on another scale cannot be compared: start them again.
  if (source.coachScale !== COACH_SCALE) {
    stats.cumulativeCoachGap = 0;
    stats.analyzedGameChoices = 0;
  }

  if (typeof source.lastMode === "string" && MODES.some((mode) => mode.id === source.lastMode)) {
    stats.lastMode = source.lastMode;
  }
  stats.drills = sanitizeDrillStats(source.drills);

  return stats;
}

function sanitizeSettings(input = {}) {
  const settings = { ...defaultSettings(), ...(input && typeof input === "object" ? input : {}) };
  settings.playerCount = Number(settings.playerCount);
  if (!PLAYER_PRESETS[settings.playerCount]) {
    settings.playerCount = defaultSettings().playerCount;
  }
  if (!OPPONENT_SPEEDS[settings.opponentSpeed]) {
    settings.opponentSpeed = defaultSettings().opponentSpeed;
  }
  if (!OPPONENT_LEVELS[settings.opponentLevel]) {
    settings.opponentLevel = defaultSettings().opponentLevel;
  }
  if (!COACH_MODES[settings.coachMode]) {
    settings.coachMode = defaultSettings().coachMode;
  }
  if (!SIDE_TABS.some((tab) => tab.id === settings.sideTab)) {
    settings.sideTab = defaultSettings().sideTab;
  }
  if (!SIDE_PANELS.some((panel) => panel.id === settings.sidePanel)) {
    settings.sidePanel = defaultSettings().sidePanel;
  }
  if (!["normal", "large"].includes(settings.cardSize)) {
    settings.cardSize = defaultSettings().cardSize;
  }
  settings.navCollapsed = Boolean(settings.navCollapsed);
  settings.sidePanelCollapsed = Boolean(settings.sidePanelCollapsed);
  return settings;
}

function readStoredKey(key) {
  try {
    const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(key);
    const data = raw ? JSON.parse(raw) : null;
    return data && typeof data === "object" ? data : null;
  } catch (error) {
    return null;
  }
}

function readStoredData() {
  for (const key of [STORAGE_KEY, ...LEGACY_STORAGE_KEYS]) {
    const data = readStoredKey(key);
    if (data) {
      return data;
    }
  }
  return {};
}

function loadProgress() {
  const stored = readStoredData();
  const { settings, stats, ...legacyStats } = stored && typeof stored === "object" ? stored : {};
  void settings;
  return sanitizeProgress(stats || legacyStats);
}

function loadSettings() {
  const stored = readStoredData();
  return sanitizeSettings(stored?.settings || {});
}

function reviveStoredCard(input) {
  const id = typeof input === "string" ? input : input?.id;
  if (typeof id !== "string") {
    return null;
  }

  try {
    return cardById(id);
  } catch (error) {
    return null;
  }
}

function reviveStoredCards(cards) {
  if (!Array.isArray(cards)) {
    return [];
  }
  return cards.map(reviveStoredCard).filter(Boolean);
}

function boundedPlayerIndex(value, playerCount, fallback = 0) {
  const index = Math.trunc(finiteNumber(value, fallback));
  if (index < 0 || index >= playerCount) {
    return fallback;
  }
  return index;
}

function sanitizeStoredTeam(team, fallback = "undecided") {
  return ["taker", "defense", "undecided"].includes(team) ? team : fallback;
}

function sanitizeStoredPlayer(player, index, playerCount, taker) {
  const names = playerNamesForCount(playerCount);
  const fallback = createPlayer(names[index] || `J${index + 1}`, index, taker);
  const won = reviveStoredCards(player?.won);

  return {
    ...fallback,
    name: typeof player?.name === "string" && player.name.trim() ? player.name.trim().slice(0, 32) : fallback.name,
    profile: OPPONENT_PROFILES[index] || OPPONENT_PROFILES[0],
    team: sanitizeStoredTeam(player?.team, fallback.team),
    hand: sortHand(reviveStoredCards(player?.hand)),
    won,
    tricks: nonNegativeInteger(player?.tricks, 0),
    pointsAdjustment: finiteNumber(player?.pointsAdjustment, 0),
    points: pointsOf(won) + finiteNumber(player?.pointsAdjustment, 0),
    announcedHandful: Boolean(player?.announcedHandful),
  };
}

function sanitizeStoredTrickEntries(entries, playerCount) {
  if (!Array.isArray(entries)) {
    return [];
  }

  return entries
    .map((entry) => {
      const card = reviveStoredCard(entry?.card);
      if (!card) {
        return null;
      }
      return {
        player: boundedPlayerIndex(entry?.player, playerCount, 0),
        card,
      };
    })
    .filter(Boolean);
}

function sanitizeStoredPlayedEntries(entries, playerCount) {
  if (!Array.isArray(entries)) {
    return [];
  }

  return entries
    .map((entry) => {
      const card = reviveStoredCard(entry?.card);
      if (!card) {
        return null;
      }
      return {
        player: boundedPlayerIndex(entry?.player, playerCount, 0),
        trickNumber: nonNegativeInteger(entry?.trickNumber, 1),
        card,
      };
    })
    .filter(Boolean);
}

function sanitizeStoredAnalysis(analysis) {
  const card = reviveStoredCard(analysis?.card);
  if (!card) {
    return null;
  }

  return {
    card,
    legal: analysis?.legal !== false,
    score: Math.max(0, Math.min(100, Math.round(finiteNumber(analysis?.score, 0)))),
    winRate: Math.max(0, Math.min(1, finiteNumber(analysis?.winRate, 0))),
    teamWinRate: Math.max(0, Math.min(1, finiteNumber(analysis?.teamWinRate, finiteNumber(analysis?.winRate, 0)))),
    averageSwing: finiteNumber(analysis?.averageSwing, 0),
    averageTeamSwing: finiteNumber(analysis?.averageTeamSwing, finiteNumber(analysis?.averageSwing, 0)),
    winsNow: Boolean(analysis?.winsNow),
    teamWinNow: Boolean(analysis?.teamWinNow),
    headline: typeof analysis?.headline === "string" ? analysis.headline.slice(0, 160) : t("game.stored.headline"),
    reasons: Array.isArray(analysis?.reasons)
      ? analysis.reasons.filter((reason) => typeof reason === "string").slice(0, 5)
      : [],
  };
}

function sanitizeStoredUserReview(review) {
  const played = reviveStoredCard(review?.played);
  const best = reviveStoredCard(review?.best);
  if (!played || !best) {
    return null;
  }

  return {
    played,
    playedScore: Math.max(0, Math.min(100, Math.round(finiteNumber(review?.playedScore, 0)))),
    playedHeadline: typeof review?.playedHeadline === "string" ? review.playedHeadline.slice(0, 160) : "",
    playedReasons: Array.isArray(review?.playedReasons)
      ? review.playedReasons.filter((reason) => typeof reason === "string").slice(0, 5)
      : [],
    best,
    bestScore: Math.max(0, Math.min(100, Math.round(finiteNumber(review?.bestScore, 0)))),
    bestHeadline: typeof review?.bestHeadline === "string" ? review.bestHeadline.slice(0, 160) : "",
    bestReasons: Array.isArray(review?.bestReasons)
      ? review.bestReasons.filter((reason) => typeof reason === "string").slice(0, 5)
      : [],
    gap: Math.max(0, Math.min(100, finiteNumber(review?.gap, 0))),
    ...sanitizeStoredComparison(review?.comparison),
  };
}

// Absent from older saves: the interface then shows the reasons.
function sanitizeStoredComparison(comparison) {
  const sentences = (Array.isArray(comparison) ? comparison : [comparison])
    .filter((sentence) => typeof sentence === "string" && sentence)
    .slice(0, 2);
  return sentences.length ? { comparison: sentences } : {};
}

function sanitizeStoredPendingUserReview(review) {
  const played = sanitizeStoredAnalysis(review?.played);
  const best = sanitizeStoredAnalysis(review?.best);
  if (!played || !best) {
    return null;
  }
  return {
    trickNumber: nonNegativeInteger(review?.trickNumber, 1),
    played,
    best,
    ...sanitizeStoredComparison(review?.comparison),
  };
}

function sanitizeStoredTrickReviews(reviews, playerCount) {
  if (!Array.isArray(reviews)) {
    return [];
  }

  return reviews
    .map((review) => {
      const cards = sanitizeStoredTrickEntries(review?.cards, playerCount);
      return {
        trickNumber: nonNegativeInteger(review?.trickNumber, 1),
        winner: boundedPlayerIndex(review?.winner, playerCount, 0),
        cards,
        trickPoints: finiteNumber(review?.trickPoints, pointsOf(cards.map((entry) => entry.card))),
        explanation: typeof review?.explanation === "string" ? review.explanation.slice(0, 260) : "",
        userReview: sanitizeStoredUserReview(review?.userReview),
      };
    })
    .filter((review) => review.cards.length > 0)
    .slice(0, 80);
}

function sanitizeStoredFlags(flags, playerCount) {
  return Array.from({ length: playerCount }, (_, index) => Boolean(Array.isArray(flags) && flags[index]));
}

function sanitizeStoredBidding(bidding, playerCount, dealer) {
  const defaults = createBiddingState(playerCount, dealer);
  const highestContractId =
    typeof bidding?.highestContractId === "string" && CONTRACTS[bidding.highestContractId]
      ? bidding.highestContractId
      : null;
  const highestBidder = highestContractId === null ? null : boundedPlayerIndex(bidding?.highestBidder, playerCount, 0);
  const history = Array.isArray(bidding?.history)
    ? bidding.history
        .map((entry) => ({
          player: boundedPlayerIndex(entry?.player, playerCount, 0),
          bid: entry?.bid === PASS_BID || CONTRACTS[entry?.bid] ? entry.bid : PASS_BID,
        }))
        .slice(-24)
    : [];
  const spoken = sanitizeStoredFlags(bidding?.spoken, playerCount);
  for (const entry of history) {
    spoken[entry.player] = true;
  }

  return {
    currentPlayer: boundedPlayerIndex(bidding?.currentPlayer, playerCount, defaults.currentPlayer),
    firstPlayer: boundedPlayerIndex(bidding?.firstPlayer, playerCount, defaults.firstPlayer),
    passed: sanitizeStoredFlags(bidding?.passed, playerCount),
    spoken,
    highestBidder,
    highestContractId,
    history,
    turnsSinceBid: nonNegativeInteger(bidding?.turnsSinceBid, 0),
  };
}

function sanitizeStoredSeat(value, playerCount) {
  const seat = Number(value);
  return value !== null && Number.isInteger(seat) && seat >= 0 && seat < playerCount ? seat : null;
}

function sanitizeStoredHandfuls(handfuls, playerCount) {
  if (!Array.isArray(handfuls)) {
    return [];
  }
  return handfuls
    .map((handful) => {
      const tier = HANDFUL_TIERS.find((item) => item.bonus === handful?.bonus);
      const player = sanitizeStoredSeat(handful?.player, playerCount);
      if (!tier || player === null) {
        return null;
      }
      return {
        player,
        level: tier.name,
        bonus: tier.bonus,
        cards: reviveStoredCards(handful.cards).map((card) => card.id),
      };
    })
    .filter(Boolean)
    .slice(0, playerCount);
}

function sanitizeStoredInitialDeal(deal, playerCount) {
  const dealer = sanitizeStoredSeat(deal?.dealer, playerCount);
  if (dealer === null || !Array.isArray(deal.hands) || deal.hands.length !== playerCount) {
    return null;
  }

  const dogSize = dogSizeForCount(playerCount);
  const handSize = (CARD_LIBRARY.length - dogSize) / playerCount;
  const ids = (cards) => reviveStoredCards(cards).map((card) => card.id);
  const hands = deal.hands.map(ids);
  const dog = ids(deal.dog);
  const complete = dog.length === dogSize && hands.every((hand) => hand.length === handSize);
  return complete && new Set([...dog, ...hands.flat()]).size === CARD_LIBRARY.length ? { dealer, hands, dog } : null;
}

function sanitizeStoredFinalScore(score, game) {
  if (!score || typeof score !== "object") {
    return null;
  }
  if (game?.contract) {
    return calculateFinalScore(game);
  }

  const winnerTeam = score.winnerTeam === "taker" ? "taker" : "defense";
  return {
    taker: boundedPlayerIndex(score.taker, game.playerCount, game.taker ?? 0),
    contract: typeof score.contract === "string" ? score.contract.slice(0, 40) : game.contract?.name || "",
    multiplier: finiteNumber(score.multiplier, game.contract?.multiplier || 1),
    takerPoints: finiteNumber(score.takerPoints, teamPoints(game, "taker")),
    defensePoints: finiteNumber(score.defensePoints, teamPoints(game, "defense")),
    scoredTakerPoints: finiteNumber(score.scoredTakerPoints, score.takerPoints ?? teamPoints(game, "taker")),
    scoredDefensePoints: finiteNumber(score.scoredDefensePoints, score.defensePoints ?? teamPoints(game, "defense")),
    bouts: nonNegativeInteger(score.bouts, countBouts(teamCards(game, "taker"))),
    target: finiteNumber(score.target, 0),
    delta: finiteNumber(score.delta, 0),
    contractScore: finiteNumber(score.contractScore, 0),
    petitBonus: finiteNumber(score.petitBonus, 0),
    handfulBonus: finiteNumber(score.handfulBonus, 0),
    signedScore: finiteNumber(score.signedScore, 0),
    slam: null,
    slamBonus: 0,
    success: Boolean(score.success),
    winnerTeam,
  };
}

// Every card exactly once (the discard lives in the piles), and hands of the size the phase calls for.
function hasCoherentCards(game) {
  const cards = [
    ...game.dog,
    ...game.trick.map((entry) => entry.card),
    ...game.players.flatMap((player) => [...player.hand, ...player.won]),
  ];
  const ids = new Set(cards.map((card) => card.id));
  if (cards.length !== CARD_LIBRARY.length || ids.size !== CARD_LIBRARY.length) {
    return false;
  }
  const piled = new Set(game.players.flatMap((player) => player.won.map((card) => card.id)));
  if (!game.discard.every((card) => piled.has(card.id))) {
    return false;
  }

  const handSize = (CARD_LIBRARY.length - game.dogSize) / game.playerCount;
  const playing = game.phase === "playing";
  return game.players.every((player, seat) => {
    let expected = handSize;
    if (game.phase === "ended") {
      expected = 0;
    } else if (playing) {
      const inTrick = game.trick.some((entry) => entry.player === seat) ? 1 : 0;
      expected = handSize - (game.trickNumber - 1) - inTrick;
    } else if (game.phase === "discard" && seat === game.taker) {
      expected = handSize + game.dogSize;
    }
    return player.hand.length === expected;
  });
}

// For saves without the initial deal: only when every original card can still be placed.
function rebuildInitialDeal(game) {
  const hands = game.players.map((player) => player.hand.map((card) => card.id));
  const played = [...game.trickReviews.flatMap((review) => review.cards), ...game.trick];
  for (const entry of played) {
    hands[entry.player].push(entry.card.id);
  }

  let dog = game.dog.map((card) => card.id);
  if (dog.length === 0 && game.contract?.dogMode === "take") {
    // The taker's cards mix with the dog he took: the dog must have been recorded.
    dog = game.revealedDog.map((card) => card.id);
    const owned = new Set([...hands[game.taker], ...game.discard.map((card) => card.id)]);
    dog.forEach((id) => owned.delete(id));
    hands[game.taker] = [...owned];
  } else if (dog.length === 0) {
    const inHands = new Set(hands.flat());
    dog = CARD_LIBRARY.filter((card) => !inHands.has(card.id)).map((card) => card.id);
  }

  return sanitizeStoredInitialDeal({ dealer: game.dealer, hands, dog }, game.playerCount);
}

function sanitizeStoredGame(rawGame, kind) {
  if (!rawGame || typeof rawGame !== "object" || rawGame.kind !== kind) {
    return null;
  }

  const playerCount = Number(rawGame.playerCount);
  if (!PLAYER_PRESETS[playerCount] || !Array.isArray(rawGame.players) || rawGame.players.length !== playerCount) {
    return null;
  }

  const validPhases = ["bidding", "call", "dog", "reveal", "discard", "playing", ...FINISHED_PHASES];
  const phase = validPhases.includes(rawGame.phase) ? rawGame.phase : "bidding";
  const taker = sanitizeStoredSeat(rawGame.taker, playerCount);
  const dealer = sanitizeStoredSeat(rawGame.dealer, playerCount) ?? playerCount - 1;
  const cancelledSeat = sanitizeStoredSeat(rawGame.cancelled?.player, playerCount);
  const contract =
    typeof rawGame.contract?.id === "string" && CONTRACTS[rawGame.contract.id]
      ? CONTRACTS[rawGame.contract.id]
      : null;
  const dogSize = dogSizeForCount(playerCount);
  const game = {
    id: nonNegativeInteger(rawGame.id, 1),
    kind,
    playerCount,
    dogSize,
    totalTricks: nonNegativeInteger(rawGame.totalTricks, (CARD_LIBRARY.length - dogSize) / playerCount),
    players: rawGame.players.map((player, index) => sanitizeStoredPlayer(player, index, playerCount, taker)),
    dog: reviveStoredCards(rawGame.dog),
    discard: reviveStoredCards(rawGame.discard),
    selectedDiscard: Array.isArray(rawGame.selectedDiscard)
      ? rawGame.selectedDiscard.filter((id) => typeof id === "string").slice(0, dogSize)
      : [],
    taker,
    contract,
    dealer,
    bidding: sanitizeStoredBidding(rawGame.bidding, playerCount, dealer),
    cancelled: phase === "cancelled" && cancelledSeat !== null ? { reason: "petitSec", player: cancelledSeat } : null,
    revealedDog: reviveStoredCards(rawGame.revealedDog).slice(0, dogSize),
    shownDiscard: reviveStoredCards(rawGame.shownDiscard)
      .filter((card) => card.type === "trump")
      .slice(0, dogSize),
    partnerRevealed: rawGame.partnerRevealed === true,
    slam: ["taker", "defense"].includes(rawGame.slam) ? rawGame.slam : null,
    initialDeal: sanitizeStoredInitialDeal(rawGame.initialDeal, playerCount),
    replay: rawGame.replay === true,
    simulation: false,
    matchRecorded: rawGame.matchRecorded === true,
    dealNumber: nonNegativeInteger(rawGame.dealNumber, 1),
    testDeal: rawGame.testDeal === "dog-easter-egg" ? rawGame.testDeal : undefined,
    pendingExcuseCompensations: Array.isArray(rawGame.pendingExcuseCompensations)
      ? rawGame.pendingExcuseCompensations
          .map((compensation) => ({
            from: boundedPlayerIndex(compensation?.from, playerCount, 0),
            to: boundedPlayerIndex(compensation?.to, playerCount, 0),
          }))
          .slice(0, 8)
      : [],
    handfuls: sanitizeStoredHandfuls(rawGame.handfuls, playerCount),
    potentialHandfuls: Array.isArray(rawGame.potentialHandfuls) ? rawGame.potentialHandfuls.slice(0, playerCount) : [],
    petitAuBout:
      rawGame.petitAuBout && typeof rawGame.petitAuBout === "object"
        ? {
            player: boundedPlayerIndex(rawGame.petitAuBout.player, playerCount, 0),
            team: sanitizeStoredTeam(rawGame.petitAuBout.team, "defense"),
          }
        : null,
    leader: boundedPlayerIndex(rawGame.leader, playerCount, 0),
    currentPlayer: boundedPlayerIndex(rawGame.currentPlayer, playerCount, 0),
    trick: sanitizeStoredTrickEntries(rawGame.trick, playerCount),
    trickComplete: false,
    playedCards: sanitizeStoredPlayedEntries(rawGame.playedCards, playerCount).slice(-78),
    trickReviews: sanitizeStoredTrickReviews(rawGame.trickReviews, playerCount),
    replayReviewIndex: nonNegativeInteger(rawGame.replayReviewIndex, 0),
    replayStep: rawGame.replayStep === null ? null : nonNegativeInteger(rawGame.replayStep, 0),
    pendingUserReview: sanitizeStoredPendingUserReview(rawGame.pendingUserReview),
    trickNumber: Math.max(1, nonNegativeInteger(rawGame.trickNumber, 1)),
    phase,
    log: Array.isArray(rawGame.log)
      ? rawGame.log.filter((entry) => typeof entry === "string").slice(0, 80)
      : [t("game.deal.resumed", { count: playerCount })],
    hint: Array.isArray(rawGame.hint) ? rawGame.hint.map(sanitizeStoredAnalysis).filter(Boolean).slice(0, 8) : null,
    hintSelectedId: typeof rawGame.hintSelectedId === "string" ? rawGame.hintSelectedId : null,
    hintTitle: typeof rawGame.hintTitle === "string" ? rawGame.hintTitle.slice(0, 80) : null,
    feedback: typeof rawGame.feedback === "string" ? rawGame.feedback.slice(0, 220) : "",
    lastUserFeedback:
      rawGame.lastUserFeedback && typeof rawGame.lastUserFeedback === "object"
        ? {
            tone: ["success", "warning", "danger", "info"].includes(rawGame.lastUserFeedback.tone)
              ? rawGame.lastUserFeedback.tone
              : "info",
            title:
              typeof rawGame.lastUserFeedback.title === "string"
                ? rawGame.lastUserFeedback.title.slice(0, 80)
                : t("game.stored.feedbackTitle"),
            detail:
              typeof rawGame.lastUserFeedback.detail === "string"
                ? rawGame.lastUserFeedback.detail.slice(0, 220)
                : "",
            playedId:
              typeof rawGame.lastUserFeedback.playedId === "string" ? rawGame.lastUserFeedback.playedId : null,
            bestId: typeof rawGame.lastUserFeedback.bestId === "string" ? rawGame.lastUserFeedback.bestId : null,
            score: Math.max(0, Math.min(100, Math.round(finiteNumber(rawGame.lastUserFeedback.score, 0)))),
            trickNumber: Math.max(1, nonNegativeInteger(rawGame.lastUserFeedback.trickNumber, 1)),
          }
        : null,
    inspectedIllegalCard:
      rawGame.inspectedIllegalCard && typeof rawGame.inspectedIllegalCard === "object"
        ? {
            cardId: typeof rawGame.inspectedIllegalCard.cardId === "string" ? rawGame.inspectedIllegalCard.cardId : null,
            title:
              typeof rawGame.inspectedIllegalCard.title === "string"
                ? rawGame.inspectedIllegalCard.title.slice(0, 80)
                : t("game.stored.illegalTitle"),
            reason:
              typeof rawGame.inspectedIllegalCard.reason === "string"
                ? rawGame.inspectedIllegalCard.reason.slice(0, 220)
                : "",
          }
        : null,
    beginnerDeal: Boolean(rawGame.beginnerDeal),
    finalScore: null,
    calledCard: reviveStoredCard(rawGame.calledCard),
    calledPlayer: sanitizeStoredSeat(rawGame.calledPlayer, playerCount),
    lastPlay:
      rawGame.lastPlay && reviveStoredCard(rawGame.lastPlay.card)
        ? {
            player: boundedPlayerIndex(rawGame.lastPlay.player, playerCount, 0),
            card: reviveStoredCard(rawGame.lastPlay.card),
            trickNumber: nonNegativeInteger(rawGame.lastPlay.trickNumber, 1),
          }
        : null,
    statsRecorded: Boolean(rawGame.statsRecorded),
  };

  if (!["bidding", "passedOut", "cancelled"].includes(game.phase) && (!game.contract || game.taker === null)) {
    return null;
  }
  if (game.phase === "cancelled" && !game.cancelled) {
    return null;
  }
  game.trickComplete = game.trick.length === playerCount;
  if (!hasCoherentCards(game)) {
    return null;
  }
  game.initialDeal = game.initialDeal || rebuildInitialDeal(game);

  if (game.phase === "ended") {
    game.finalScore = sanitizeStoredFinalScore(rawGame.finalScore, game) || calculateFinalScore(game);
  }

  return game;
}

// Saves written before the official rules: keep what can be finished, redeal an auction already started.
function migrateLegacyGame(rawGame, kind) {
  const game = sanitizeStoredGame(rawGame, kind);
  if (!game) {
    return { game: null, redeal: null };
  }

  const auctionUntouched = game.phase === "bidding" && game.bidding.history.length === 0;
  if (!auctionUntouched && !["dog", "discard", "playing", "ended"].includes(game.phase)) {
    return { game: null, redeal: game.playerCount };
  }

  if (auctionUntouched) {
    game.leader = nextPlayer(game.dealer, game.playerCount);
    game.currentPlayer = game.leader;
    return { game, redeal: null };
  }

  game.bidding.spoken = Array(game.playerCount).fill(true);
  if (game.phase === "dog" && !rawGame.revealedDog) {
    game.revealedDog = game.dog.map(cloneCard);
  }
  if (game.calledCard) {
    game.partnerRevealed = game.playedCards.some((entry) => entry.card.id === game.calledCard.id);
  }
  // Already counted in the statistics, and no score sheet existed.
  game.matchRecorded = game.phase === "ended";
  return { game, redeal: null };
}

function sanitizeStoredMatch(match, game) {
  const playerCount = Number(match?.playerCount);
  if (!PLAYER_PRESETS[playerCount]) {
    return game
      ? { ...createMatch(game.playerCount), dealNumber: game.dealNumber || 1, dealer: game.dealer }
      : null;
  }

  const scores = (values) => Array.from({ length: playerCount }, (_, seat) => finiteNumber(values?.[seat], 0));
  return {
    playerCount,
    dealNumber: nonNegativeInteger(match.dealNumber, 0),
    dealer: sanitizeStoredSeat(match.dealer, playerCount),
    totals: scores(match.totals),
    deals: (Array.isArray(match.deals) ? match.deals : [])
      .map((deal) => {
        const taker = sanitizeStoredSeat(deal?.taker, playerCount);
        if (taker === null || !CONTRACTS[deal.contractId]) {
          return null;
        }
        return {
          dealNumber: nonNegativeInteger(deal.dealNumber, 1),
          taker,
          partner: sanitizeStoredSeat(deal.partner, playerCount),
          contractId: deal.contractId,
          success: Boolean(deal.success),
          delta: finiteNumber(deal.delta, 0),
          scores: scores(deal.scores),
        };
      })
      .filter(Boolean)
      .slice(-MATCH_DEAL_LIMIT),
  };
}

function loadSavedGames() {
  const current = readStoredKey(GAMES_STORAGE_KEY);
  const isCurrent = current?.version === GAMES_STORAGE_VERSION;
  const source = isCurrent || current?.games ? current : readStoredData();
  const games = {};
  const matches = {};
  const redeals = {};

  for (const kind of ["guided", "versus"]) {
    const rawGame = source?.games?.[kind];
    if (isCurrent) {
      games[kind] = sanitizeStoredGame(rawGame, kind);
    } else {
      const migrated = migrateLegacyGame(rawGame, kind);
      games[kind] = migrated.game;
      if (migrated.redeal) {
        redeals[kind] = migrated.redeal;
      }
    }
    matches[kind] = sanitizeStoredMatch(source?.matches?.[kind], games[kind]);
  }

  const maxId = Math.max(0, ...Object.values(games).map((game) => game?.id || 0));
  return { games, matches, redeals, maxId };
}

function serializeSavedGames(games) {
  const serialize = (game) => (game && !game.simulation ? cloneGame(game) : null);
  return {
    guided: serialize(games.guided),
    versus: serialize(games.versus),
  };
}

function saveProgress() {
  try {
    if (typeof localStorage !== "undefined") {
      state.stats = sanitizeProgress(state.stats);
      state.settings = sanitizeSettings(state.settings);
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ stats: state.stats, settings: state.settings }));
      localStorage.setItem(
        GAMES_STORAGE_KEY,
        JSON.stringify({
          version: GAMES_STORAGE_VERSION,
          games: serializeSavedGames(state.games),
          matches: state.matches,
        })
      );
    }
  } catch (error) {
    // Local storage can be unavailable in private or embedded contexts.
  }
}

// Only the first answer of an attempt counts, and none once the answer has been shown.
function recordLearningAttempt(analyses, selectedCardId) {
  const scenario = SCENARIOS[state.learning.scenarioIndex];
  const shown = state.learning.revealedIndex === state.learning.scenarioIndex;
  if (state.learning.answered || shown || !scenario || !analyses.some((analysis) => analysis.card.id === selectedCardId)) {
    return;
  }

  state.learning.answered = true;
  state.stats.learningAttempts += 1;
  if (scenario.answers.includes(selectedCardId)) {
    state.stats.goodLearningChoices += 1;
  }
  saveProgress();
}

function recordLessonReveal() {
  state.learning.revealedIndex = state.learning.scenarioIndex;
}

// A defensible answer counts as an attempt and leaves the streak as it is.
function recordDrillResult(type, verdict) {
  const stats = state.stats.drills[type];
  if (!stats) {
    return;
  }
  stats.attempts += 1;
  if (verdict === "right") {
    stats.successes += 1;
    stats.streak += 1;
    stats.best = Math.max(stats.best, stats.streak);
  } else if (verdict === "wrong") {
    stats.streak = 0;
  }
  saveProgress();
}

function recordGameFinished(game) {
  if (game.statsRecorded || game.replay || game.simulation || game.testDeal || !game.finalScore) {
    return;
  }

  game.statsRecorded = true;
  state.stats.gamesFinished += 1;
  if (game.finalScore.success) {
    state.stats.takerWins += 1;
  } else {
    state.stats.defenseWins += 1;
  }
  if (game.players[0]?.team === game.finalScore.winnerTeam) {
    state.stats.userWins += 1;
  }

  state.stats.cumulativeTakerScore += playerFinalScore(game, game.taker);
  state.stats.cumulativeDefenseScore += campFinalScore(game, "defense");
  state.stats.cumulativeUserScore += playerFinalScore(game, 0);

  const reviews = userChoiceReviews(game);
  state.stats.analyzedGameChoices += reviews.length;
  state.stats.cumulativeCoachGap += reviews.reduce((sum, review) => sum + Math.max(0, review.userReview.gap), 0);
  saveProgress();
}
