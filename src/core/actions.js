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

function ensureGame(mode) {
  if (!state.games[mode]) {
    state.games[mode] = dealMatchGame(mode);
  }
  return state.games[mode];
}

// True when leaving the deal would lose something.
function gameInProgress(game) {
  return Boolean(game && !FINISHED_PHASES.includes(game.phase) && game.bidding?.history.length > 0);
}

// Holds a destructive action until the user confirms it.
function needsConfirmation(game, options, action, params = {}) {
  if (options.confirmed || !gameInProgress(game)) {
    return false;
  }
  cancelOpponentTimer();
  state.pendingConfirmation = { action, params };
  render();
  return true;
}

function confirmPendingAction() {
  const pending = state.pendingConfirmation;
  if (!pending) {
    return;
  }
  state.pendingConfirmation = null;
  const options = { confirmed: true };
  const actions = {
    startNewGameMode: () => startNewGameMode(pending.params.mode, options),
    startFirstGame: () => startFirstGame(options),
    restartCurrent: () => restartCurrent(options),
    activateDogTestDeal: () => activateDogTestDeal(options),
    setPlayerCount: () => setPlayerCount(pending.params.playerCount, options),
    startNewMatch: () => startNewMatch(options),
  };
  actions[pending.action]?.();
}

function cancelPendingAction() {
  state.pendingConfirmation = null;
  render();
  scheduleOpponents();
}

function startNewGameMode(mode, options = {}) {
  if (!isGameMode(mode) || needsConfirmation(state.games[mode], options, "startNewGameMode", { mode })) {
    return;
  }
  cancelOpponentTimer();
  state.games[mode] = dealMatchGame(mode);
  setMode(mode);
}

function commitDeal() {
  saveProgress();
  render();
  scheduleOpponents();
}

function startNextDeal() {
  const game = getCurrentGame();
  if (!isGameMode() || !game || !FINISHED_PHASES.includes(game.phase)) {
    return;
  }
  cancelOpponentTimer();
  state.games[state.mode] = dealMatchGame(state.mode);
  commitDeal();
  resetScrollPosition();
}

// Same cards, same dealer; a replay never counts.
function replayDeal() {
  const game = getCurrentGame();
  if (!isGameMode() || !game?.initialDeal || !FINISHED_PHASES.includes(game.phase)) {
    return;
  }
  cancelOpponentTimer();
  const replay = createNewGame(state.mode, game.playerCount, {
    initialDeal: game.initialDeal,
    dealer: game.initialDeal.dealer,
  });
  replay.replay = true;
  replay.dealNumber = game.dealNumber;
  state.games[state.mode] = replay;
  commitDeal();
  resetScrollPosition();
}

function startNewMatch(options = {}) {
  if (!isGameMode() || needsConfirmation(getCurrentGame(), options, "startNewMatch")) {
    return;
  }
  cancelOpponentTimer();
  state.matches[state.mode] = createMatch(state.settings.playerCount);
  state.games[state.mode] = dealMatchGame(state.mode);
  commitDeal();
  resetScrollPosition();
}

function placeBid(contractId) {
  const game = getCurrentGame();
  if (!game || game.phase !== "bidding" || (game.bidding.currentPlayer === 0 && state.animating)) {
    return;
  }

  if (!applyBid(game, contractId)) {
    game.feedback = t("game.bidding.tooLow");
    render();
    return;
  }

  saveProgress();
  render();
  scheduleOpponents();
}

function callCard(cardId) {
  const game = getCurrentGame();
  if (!game || game.phase !== "call" || game.taker !== 0 || !applyCall(game, cardId)) {
    return;
  }
  commitDeal();
}

function continueAfterReveal() {
  const game = getCurrentGame();
  if (!game || !completeReveal(game)) {
    return;
  }
  commitDeal();
}

function applyDiscardSuggestion() {
  const game = getCurrentGame();
  const suggestion = suggestedDiscardCards(game);
  if (!suggestion.length) {
    return;
  }

  game.selectedDiscard = suggestion.map((card) => card.id);
  game.feedback = t("game.discard.suggestion", { cards: suggestion.map(cardShort).join(", ") });
  state.settings.sidePanel = "coach";
  saveProgress();
  render();
}

function resetScrollPosition() {
  if (typeof window !== "undefined" && typeof window.scrollTo === "function") {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }
}

function setMode(mode) {
  cancelOpponentTimer();
  state.pendingConfirmation = null;
  state.mode = mode;
  state.settings.navCollapsed = mode !== "home";
  state.stats.lastMode = mode;
  state.message = "";
  if (mode === "guided" || mode === "versus") {
    ensureGame(mode);
  }
  saveProgress();
  render();
  resetScrollPosition();
  scheduleOpponents();
}

function startFirstGame(options = {}) {
  if (needsConfirmation(state.games.guided, options, "startFirstGame")) {
    return;
  }
  cancelOpponentTimer();
  state.mode = "guided";
  state.settings.playerCount = 4;
  state.settings.opponentSpeed = "slow";
  state.settings.coachMode = "full";
  state.settings.cardSize = "large";
  state.settings.sidePanel = "actions";
  state.settings.navCollapsed = true;
  state.stats.lastMode = "guided";
  state.message = "";
  state.matches.guided = createMatch(4);
  const game = dealMatchGame("guided", 4);
  game.beginnerDeal = true;
  game.feedback = t("game.first.feedback");
  game.log.unshift(t("game.first.log"));
  state.games.guided = game;
  commitDeal();
  resetScrollPosition();
}

function restartCurrent(options = {}) {
  if (isGameMode() && needsConfirmation(getCurrentGame(), options, "restartCurrent")) {
    return;
  }
  cancelOpponentTimer();
  if (state.mode === "learn") {
    state.learning.selectedCardId = null;
    state.learning.inspectedIllegalCard = null;
    state.learning.analyses = [];
  }
  if (isGameMode()) {
    state.games[state.mode] = dealMatchGame(state.mode);
  }
  commitDeal();
}

function activateDogTestDeal(options = {}) {
  const mode = matchMode();
  if (needsConfirmation(state.games[mode], options, "activateDogTestDeal")) {
    return;
  }
  cancelOpponentTimer();
  state.mode = mode;
  state.settings.navCollapsed = true;
  state.settings.coachMode = "full";
  state.settings.sidePanel = "actions";
  state.stats.lastMode = mode;
  state.message = t("game.first.dogTest");
  state.games[mode] = createDogTestGame(mode, state.settings.playerCount);
  commitDeal();
  resetScrollPosition();
}

function setPlayerCount(playerCount, options = {}) {
  if (!PLAYER_PRESETS[playerCount]) {
    return;
  }
  const inGame = isGameMode();
  if (inGame && needsConfirmation(getCurrentGame(), options, "setPlayerCount", { playerCount })) {
    return;
  }
  cancelOpponentTimer();
  state.settings.playerCount = playerCount;
  if (inGame) {
    state.matches[state.mode] = createMatch(playerCount);
    state.games[state.mode] = dealMatchGame(state.mode, playerCount);
  }
  commitDeal();
}

function setOpponentSpeed(speed) {
  if (!OPPONENT_SPEEDS[speed]) {
    return;
  }
  cancelOpponentTimer();
  state.settings.opponentSpeed = speed;
  saveProgress();
  render();
  scheduleOpponents();
}

function setOpponentLevel(level) {
  if (!OPPONENT_LEVELS[level]) {
    return;
  }
  cancelOpponentTimer();
  state.settings.opponentLevel = level;
  saveProgress();
  render();
  scheduleOpponents();
}

function setCoachMode(mode) {
  if (!COACH_MODES[mode]) {
    return;
  }
  state.settings.coachMode = mode;
  saveProgress();
  render();
}

function setCardSize(size) {
  if (!["normal", "large"].includes(size)) {
    return;
  }
  state.settings.cardSize = size;
  saveProgress();
  render();
}

function toggleNavigation() {
  state.settings.navCollapsed = !state.settings.navCollapsed;
  saveProgress();
  render();
}

function toggleSidePanelCollapsed() {
  state.settings.sidePanelCollapsed = !state.settings.sidePanelCollapsed;
  saveProgress();
  render();
}

function setSideTab(tab) {
  if (!SIDE_TABS.some((item) => item.id === tab)) {
    return;
  }
  state.settings.sideTab = tab;
  saveProgress();
  render();
}

function setSidePanel(panel) {
  if (!SIDE_PANELS.some((item) => item.id === panel)) {
    return;
  }
  state.settings.sidePanel = panel;
  saveProgress();
  render();
}

function activeReplayReview(game) {
  const reviews = game.trickReviews || [];
  if (reviews.length === 0) {
    return { review: null, index: 0 };
  }

  const index = Math.max(0, Math.min(reviews.length - 1, game.replayReviewIndex || 0));
  if (index !== game.replayReviewIndex) {
    game.replayReviewIndex = index;
  }
  return { review: reviews[index], index };
}

function activeReplayStep(game, review) {
  const maxStep = review?.cards?.length || 0;
  if (maxStep === 0) {
    return 0;
  }
  const requested = Number.isInteger(game.replayStep) ? game.replayStep : maxStep;
  const step = Math.max(1, Math.min(maxStep, requested));
  if (step !== game.replayStep) {
    game.replayStep = step;
  }
  return step;
}

function moveReplayReview(delta) {
  const game = getCurrentGame();
  const reviews = game?.trickReviews || [];
  if (reviews.length === 0) {
    return;
  }

  game.replayReviewIndex = Math.max(0, Math.min(reviews.length - 1, (game.replayReviewIndex || 0) + delta));
  game.replayStep = reviews[game.replayReviewIndex]?.cards?.length || 0;
  render();
}

function moveReplayStep(delta) {
  const game = getCurrentGame();
  const { review } = activeReplayReview(game || {});
  if (!game || !review) {
    return;
  }

  const maxStep = review.cards.length;
  game.replayStep = Math.max(1, Math.min(maxStep, activeReplayStep(game, review) + delta));
  render();
}

function takeDog() {
  const game = getCurrentGame();
  if (!game || game.phase !== "dog" || game.contract.dogMode !== "take") {
    return;
  }

  cancelOpponentTimer();
  game.players[game.taker].hand = sortHand([...game.players[game.taker].hand, ...game.dog]);
  game.log.unshift(t("game.dog.takenByUser", { player: playerName(game, game.taker) }));
  game.dog = [];
  game.selectedDiscard = [];
  game.phase = "discard";
  game.feedback = t("game.discard.prompt", { count: game.dogSize || 6 });
  if (game.taker === 0) {
    state.settings.sidePanel = "coach";
  }
  saveProgress();
  render();
}

function toggleDiscard(cardId) {
  const game = getCurrentGame();
  if (!game || game.phase !== "discard") {
    return;
  }

  const hand = game.players[game.taker].hand;
  const requiredDiscard = game.dogSize || 6;
  const legal = new Set(discardableCards(hand, requiredDiscard).map((card) => card.id));
  if (!legal.has(cardId)) {
    const card = hand.find((item) => item.id === cardId);
    game.inspectedIllegalCard = {
      cardId,
      title: card ? t("game.discard.protectedTitle", { card: cardName(card) }) : t("game.discard.protectedCard"),
      reason: t("game.discard.protectedReason"),
    };
    game.feedback = t("game.discard.protectedFeedback");
    render();
    return;
  }

  game.inspectedIllegalCard = null;
  if (game.selectedDiscard.includes(cardId)) {
    game.selectedDiscard = game.selectedDiscard.filter((id) => id !== cardId);
  } else if (game.selectedDiscard.length < requiredDiscard) {
    game.selectedDiscard = [...game.selectedDiscard, cardId];
  }

  game.feedback = t("game.discard.selected", {
    selected: game.selectedDiscard.length,
    required: requiredDiscard,
  });
  saveProgress();
  render();
}

function confirmDiscard() {
  const game = getCurrentGame();
  if (!game || game.phase !== "discard") {
    return;
  }
  const requiredDiscard = game.dogSize || 6;
  if (game.selectedDiscard.length !== requiredDiscard) {
    game.feedback = t("game.discard.count", { count: requiredDiscard });
    render();
    return;
  }
  if (!isDiscardAllowed(game.players[game.taker].hand, game.selectedDiscard, requiredDiscard)) {
    game.feedback = t("game.discard.invalid");
    render();
    return;
  }

  applyDiscard(game, game.selectedDiscard);
  game.phase = "playing";
  game.feedback = t("game.discard.accepted");
  commitDeal();
}

function playUserCard(cardId) {
  const game = getCurrentGame();
  if (!game || game.phase !== "playing") {
    return;
  }
  if (game.trickComplete) {
    game.feedback = t("game.play.trickPending");
    render();
    return;
  }
  if (game.currentPlayer !== 0) {
    game.feedback = t("game.play.wait");
    render();
    return;
  }

  const card = game.players[0].hand.find((item) => item.id === cardId);
  if (!card) {
    return;
  }

  if (!legalCardsFor(game, 0).some((legal) => legal.id === card.id)) {
    const reason = illegalReasonFor(game, 0, card);
    game.inspectedIllegalCard = {
      cardId: card.id,
      title: t("game.play.blockedTitle", { card: cardName(card) }),
      reason,
    };
    game.feedback = t("game.play.blockedFeedback");
    render();
    return;
  }

  game.inspectedIllegalCard = null;
  const before = bestAnalysis(game, 0, 54, { perfectKnowledge: false });
  const playedAnalysis = before.find((analysis) => analysis.card.id === card.id);
  if (playedAnalysis && before[0]) {
    game.pendingUserReview = {
      trickNumber: game.trickNumber,
      played: playedAnalysis,
      best: before[0],
    };
    if (coachAllowsReview()) {
      game.hint = before;
      game.hintSelectedId = card.id;
      game.hintTitle = t("game.play.analysisTitle");
    }
  }
  playCard(game, 0, cardId);

  if ((state.mode === "guided" || state.mode === "versus") && playedAnalysis && coachAllowsReview()) {
    const best = before[0];
    game.lastUserFeedback = feedbackFromAnalysis(playedAnalysis, best);
    game.lastUserFeedback.trickNumber = game.trickNumber;
    game.feedback =
      game.lastUserFeedback.tone === "success"
        ? t("game.play.goodChoice", { headline: playedAnalysis.headline })
        : t("game.play.betterCard", { card: cardName(best.card), best: best.score, played: playedAnalysis.score });
  } else {
    game.lastUserFeedback = feedbackFromAnalysis(playedAnalysis, before[0]);
    game.lastUserFeedback.trickNumber = game.trickNumber;
  }

  saveProgress();
  render();
  scheduleOpponents();
}

function requestHint() {
  const game = getCurrentGame();
  if (!game || game.phase !== "playing" || game.currentPlayer !== 0 || game.trickComplete || !coachAllowsHint()) {
    return;
  }
  game.hint = bestAnalysis(game, 0, 90, { perfectKnowledge: false });
  game.hintSelectedId = game.hint[0]?.card.id || null;
  game.hintTitle = t("game.play.hintTitle");
  game.inspectedIllegalCard = null;
  game.feedback = "";
  state.settings.sidePanel = "coach";
  saveProgress();
  render();
}

function selectGameHint(cardId) {
  const game = getCurrentGame();
  if (!game || !game.hint) {
    return;
  }
  game.hintSelectedId = cardId;
  saveProgress();
  render();
}

function selectLearningCard(cardId, countAttempt = true) {
  const scenarioGame = createScenarioGame(state.learning.scenarioIndex);
  const card = scenarioGame.players[0].hand.find((item) => item.id === cardId);
  const legalCards = new Set(getLegalCards(scenarioGame.players[0].hand, scenarioGame.trick).map((item) => item.id));
  if (!card || !legalCards.has(cardId)) {
    state.learning.selectedCardId = null;
    state.learning.inspectedIllegalCard = card
      ? {
          cardId,
          title: t("game.play.blockedTitle", { card: cardName(card) }),
          reason: illegalReason(card, scenarioGame.players[0].hand, scenarioGame.trick),
        }
      : null;
    state.learning.analyses = [];
    render();
    return;
  }

  state.learning.selectedCardId = cardId;
  state.learning.inspectedIllegalCard = null;
  state.learning.analyses = bestAnalysis(scenarioGame, 0, 96, { perfectKnowledge: true });
  if (countAttempt) {
    recordLearningAttempt(state.learning.analyses, cardId);
  }
  render();
}

function revealBestLearningCard() {
  const scenarioGame = createScenarioGame(state.learning.scenarioIndex);
  const analyses = bestAnalysis(scenarioGame, 0, 112, { perfectKnowledge: true });
  state.learning.analyses = analyses;
  state.learning.selectedCardId = analyses[0]?.card.id || null;
  state.learning.inspectedIllegalCard = null;
  state.stats.completedLessons += 1;
  saveProgress();
  render();
}

function switchScenario(index) {
  state.learning.scenarioIndex = index;
  state.learning.selectedCardId = null;
  state.learning.inspectedIllegalCard = null;
  state.learning.analyses = [];
  render();
}

function useLessonScenario(index) {
  state.mode = "learn";
  state.pendingConfirmation = null;
  state.settings.navCollapsed = true;
  saveProgress();
  switchScenario(index);
  resetScrollPosition();
}
