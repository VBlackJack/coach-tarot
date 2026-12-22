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
    lastMode: "home",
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

  if (typeof source.lastMode === "string" && MODES.some((mode) => mode.id === source.lastMode)) {
    stats.lastMode = source.lastMode;
  }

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

function readStoredData() {
  try {
    if (typeof localStorage === "undefined") {
      return {};
    }

    const keys = [STORAGE_KEY, ...LEGACY_STORAGE_KEYS];
    for (const key of keys) {
      const raw = localStorage.getItem(key);
      if (raw) {
        return JSON.parse(raw);
      }
    }
    return {};
  } catch (error) {
    return {};
  }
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
    points: pointsOf(won),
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
    headline: typeof analysis?.headline === "string" ? analysis.headline.slice(0, 160) : "Carte jouable",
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
  };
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

function sanitizeStoredBidding(bidding, playerCount) {
  const passed = Array.isArray(bidding?.passed)
    ? Array.from({ length: playerCount }, (_, index) => Boolean(bidding.passed[index]))
    : Array(playerCount).fill(false);
  const highestContractId =
    typeof bidding?.highestContractId === "string" && CONTRACTS[bidding.highestContractId]
      ? bidding.highestContractId
      : null;
  const highestBidder = highestContractId === null ? null : boundedPlayerIndex(bidding?.highestBidder, playerCount, 0);

  return {
    currentPlayer: boundedPlayerIndex(bidding?.currentPlayer, playerCount, 0),
    passed,
    highestBidder,
    highestContractId,
    history: Array.isArray(bidding?.history)
      ? bidding.history
          .map((entry) => ({
            player: boundedPlayerIndex(entry?.player, playerCount, 0),
            bid:
              entry?.bid === PASS_BID || CONTRACTS[entry?.bid]
                ? entry.bid
                : PASS_BID,
          }))
          .slice(-24)
      : [],
    turnsSinceBid: nonNegativeInteger(bidding?.turnsSinceBid, 0),
  };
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
    success: Boolean(score.success),
    winnerTeam,
  };
}

function sanitizeStoredGame(rawGame, kind) {
  if (!rawGame || typeof rawGame !== "object" || rawGame.kind !== kind) {
    return null;
  }

  const playerCount = Number(rawGame.playerCount);
  if (!PLAYER_PRESETS[playerCount] || !Array.isArray(rawGame.players) || rawGame.players.length !== playerCount) {
    return null;
  }

  const validPhases = ["bidding", "dog", "discard", "playing", "passedOut", "ended"];
  const phase = validPhases.includes(rawGame.phase) ? rawGame.phase : "bidding";
  const taker =
    rawGame.taker === null || rawGame.taker === undefined
      ? null
      : boundedPlayerIndex(rawGame.taker, playerCount, 0);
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
    bidding: sanitizeStoredBidding(rawGame.bidding, playerCount),
    pendingExcuseCompensations: Array.isArray(rawGame.pendingExcuseCompensations)
      ? rawGame.pendingExcuseCompensations
          .map((compensation) => ({
            from: boundedPlayerIndex(compensation?.from, playerCount, 0),
            to: boundedPlayerIndex(compensation?.to, playerCount, 0),
          }))
          .slice(0, 8)
      : [],
    handfuls: Array.isArray(rawGame.handfuls)
      ? rawGame.handfuls
          .map((handful) => ({
            player: boundedPlayerIndex(handful?.player, playerCount, 0),
            level: typeof handful?.level === "string" ? handful.level.slice(0, 40) : "poignée",
            bonus: finiteNumber(handful?.bonus, 0),
          }))
          .slice(0, playerCount)
      : [],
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
    trickComplete: Boolean(rawGame.trickComplete),
    playedCards: sanitizeStoredPlayedEntries(rawGame.playedCards, playerCount).slice(-78),
    trickReviews: sanitizeStoredTrickReviews(rawGame.trickReviews, playerCount),
    replayReviewIndex: nonNegativeInteger(rawGame.replayReviewIndex, 0),
    replayStep: rawGame.replayStep === null ? null : nonNegativeInteger(rawGame.replayStep, 0),
    pendingUserReview: sanitizeStoredPendingUserReview(rawGame.pendingUserReview),
    trickNumber: Math.max(1, nonNegativeInteger(rawGame.trickNumber, 1)),
    phase,
    log: Array.isArray(rawGame.log)
      ? rawGame.log.filter((entry) => typeof entry === "string").slice(0, 80)
      : [`Donne reprise à ${playerCount} joueurs.`],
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
                : "Retour du coach",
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
                : "Carte non jouable",
            reason:
              typeof rawGame.inspectedIllegalCard.reason === "string"
                ? rawGame.inspectedIllegalCard.reason.slice(0, 220)
                : "",
          }
        : null,
    beginnerDeal: Boolean(rawGame.beginnerDeal),
    finalScore: null,
    calledCard: reviveStoredCard(rawGame.calledCard),
    calledPlayer:
      rawGame.calledPlayer === null || rawGame.calledPlayer === undefined
        ? null
        : boundedPlayerIndex(rawGame.calledPlayer, playerCount, 0),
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

  if (game.phase !== "bidding" && !game.contract) {
    return null;
  }

  if (game.phase === "ended") {
    game.finalScore = sanitizeStoredFinalScore(rawGame.finalScore, game) || calculateFinalScore(game);
  }

  return game;
}

function loadSavedGames() {
  const stored = readStoredData();
  const saved = stored?.games && typeof stored.games === "object" ? stored.games : {};
  const games = {
    guided: sanitizeStoredGame(saved.guided, "guided"),
    versus: sanitizeStoredGame(saved.versus, "versus"),
  };
  const maxId = Math.max(0, ...Object.values(games).map((game) => game?.id || 0));
  return { games, maxId };
}

function serializeSavedGames(games) {
  return {
    guided: games.guided ? cloneGame(games.guided) : null,
    versus: games.versus ? cloneGame(games.versus) : null,
  };
}

function saveProgress() {
  try {
    if (typeof localStorage !== "undefined") {
      state.stats = sanitizeProgress(state.stats);
      state.settings = sanitizeSettings(state.settings);
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ stats: state.stats, settings: state.settings, games: serializeSavedGames(state.games) })
      );
    }
  } catch (error) {
    // Local storage can be unavailable in private or embedded contexts.
  }
}

function recordLearningAttempt(analyses, selectedCardId) {
  const selected = analyses.find((analysis) => analysis.card.id === selectedCardId);
  const best = analyses[0];
  if (!selected || !best) {
    return;
  }

  state.stats.learningAttempts += 1;
  if (best.score - selected.score <= 6) {
    state.stats.goodLearningChoices += 1;
  }
  saveProgress();
}

function recordGameFinished(game) {
  if (game.statsRecorded || !game.finalScore) {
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
