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
    state.games[mode] = createNewGame(mode);
  }
  return state.games[mode];
}

function startNewGameMode(mode) {
  if (mode !== "guided" && mode !== "versus") {
    return;
  }
  cancelOpponentTimer();
  state.games[mode] = createNewGame(mode);
  setMode(mode);
}

function placeBid(contractId) {
  const game = getCurrentGame();
  if (!game || game.phase !== "bidding") {
    return;
  }

  const playerIndex = game.bidding.currentPlayer;
  if (playerIndex === 0 && state.animating) {
    return;
  }

  const isPass = contractId === PASS_BID;
  if (!isPass && !nextContractOptions(game.bidding.highestContractId).includes(contractId)) {
    game.feedback = "Cette enchere ne monte pas assez haut.";
    render();
    return;
  }

  if (isPass) {
    game.bidding.passed[playerIndex] = true;
    game.bidding.turnsSinceBid += 1;
    game.bidding.history.push({ player: playerIndex, bid: PASS_BID });
    game.log.unshift(`${playerName(game, playerIndex)} passe.`);
  } else {
    game.bidding.highestBidder = playerIndex;
    game.bidding.highestContractId = contractId;
    game.bidding.turnsSinceBid = 0;
    game.bidding.history.push({ player: playerIndex, bid: contractId });
    game.log.unshift(`${playerName(game, playerIndex)} annonce ${CONTRACTS[contractId].name}.`);
  }

  if (shouldFinishBidding(game)) {
    finishBidding(game);
  } else {
    game.bidding.currentPlayer = nextBidder(game, playerIndex);
  }

  saveProgress();
  render();
  scheduleOpponents();
}

function applyDiscardSuggestion() {
  const game = getCurrentGame();
  const suggestion = suggestedDiscardCards(game);
  if (!suggestion.length) {
    return;
  }

  game.selectedDiscard = suggestion.map((card) => card.id);
  game.feedback = `Suggestion du coach appliquée: ${suggestion.map(cardShort).join(", ")}.`;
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

function startFirstGame() {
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
  const game = createNewGame("guided", 4);
  game.beginnerDeal = true;
  game.feedback = "Première partie: laissez-vous guider étape par étape, sans chercher à tout mémoriser.";
  game.log.unshift("Parcours première partie lancé.");
  state.games.guided = game;
  saveProgress();
  render();
  resetScrollPosition();
  scheduleOpponents();
}

function restartCurrent() {
  cancelOpponentTimer();
  if (state.mode === "learn") {
    state.learning.selectedCardId = null;
    state.learning.inspectedIllegalCard = null;
    state.learning.analyses = [];
  }
  if (state.mode === "guided" || state.mode === "versus") {
    state.games[state.mode] = createNewGame(state.mode);
  }
  saveProgress();
  render();
  scheduleOpponents();
}

function activateDogTestDeal() {
  const mode = isGameMode(state.mode) ? state.mode : isGameMode(state.stats.lastMode) ? state.stats.lastMode : "versus";
  cancelOpponentTimer();
  state.mode = mode;
  state.settings.navCollapsed = true;
  state.settings.coachMode = "full";
  state.settings.sidePanel = "actions";
  state.stats.lastMode = mode;
  state.message = "Donne de test chien activée.";
  state.games[mode] = createDogTestGame(mode, state.settings.playerCount);
  saveProgress();
  render();
  resetScrollPosition();
  scheduleOpponents();
}

function setPlayerCount(playerCount) {
  if (!PLAYER_PRESETS[playerCount]) {
    return;
  }
  cancelOpponentTimer();
  state.settings.playerCount = playerCount;
  saveProgress();
  if (state.mode === "guided" || state.mode === "versus") {
    state.games[state.mode] = createNewGame(state.mode, playerCount);
  }
  saveProgress();
  render();
  scheduleOpponents();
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
  game.log.unshift(`${playerName(game, game.taker)} prend le chien et prépare son écart.`);
  game.dog = [];
  game.selectedDiscard = [];
  game.phase = "discard";
  game.feedback = `Sélectionnez ${game.dogSize || 6} cartes autorisées pour l'écart.`;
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
      title: card ? `${cardName(card)} est protégée` : "Carte protégée",
      reason: "Cette carte ne peut pas aller à l'écart tant qu'une carte plus faible est disponible.",
    };
    game.feedback = "Carte protégée pour l'écart.";
    render();
    return;
  }

  game.inspectedIllegalCard = null;
  if (game.selectedDiscard.includes(cardId)) {
    game.selectedDiscard = game.selectedDiscard.filter((id) => id !== cardId);
  } else if (game.selectedDiscard.length < requiredDiscard) {
    game.selectedDiscard = [...game.selectedDiscard, cardId];
  }

  game.feedback = `${game.selectedDiscard.length} / ${requiredDiscard} cartes sélectionnées pour l'écart.`;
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
    game.feedback = `L'écart doit contenir exactement ${requiredDiscard} cartes.`;
    render();
    return;
  }

  const player = game.players[game.taker];
  const discard = [];
  for (const cardId of game.selectedDiscard) {
    const card = removeCardFromHand(player.hand, cardId);
    if (card) {
      discard.push(card);
      addCardToPile(player, card);
    }
  }

  game.discard = discard;
  game.selectedDiscard = [];
  player.hand = sortHand(player.hand);
  game.phase = "playing";
  autoAnnounceOpponentHandfuls(game);
  game.feedback = "Ecart valide. La partie commence.";
  game.log.unshift(`${playerName(game, game.taker)} écarte ${requiredDiscard} cartes.`);
  saveProgress();
  render();
  scheduleOpponents();
}

function playUserCard(cardId) {
  const game = getCurrentGame();
  if (!game || game.phase !== "playing") {
    return;
  }
  if (game.trickComplete) {
    game.feedback = "Le pli est complet, les cartes vont être ramassées.";
    render();
    return;
  }
  if (game.currentPlayer !== 0) {
    game.feedback = "Attendez votre tour.";
    render();
    return;
  }

  const card = game.players[0].hand.find((item) => item.id === cardId);
  if (!card) {
    return;
  }

  if (!isLegalCard(card, game.players[0].hand, game.trick)) {
    const reason = illegalReason(card, game.players[0].hand, game.trick);
    game.inspectedIllegalCard = {
      cardId: card.id,
      title: `${cardName(card)} est bloquée`,
      reason,
    };
    game.feedback = "Carte bloquée.";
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
      game.hintTitle = "Analyse de votre coup";
    }
  }
  playCard(game, 0, cardId);

  if ((state.mode === "guided" || state.mode === "versus") && playedAnalysis && coachAllowsReview()) {
    const best = before[0];
    game.lastUserFeedback = feedbackFromAnalysis(playedAnalysis, best);
    game.lastUserFeedback.trickNumber = game.trickNumber;
    game.feedback =
      game.lastUserFeedback.tone === "success"
        ? `Bon choix: ${playedAnalysis.headline}.`
        : `Coach: ${cardName(best.card)} était mieux évaluée (${best.score} contre ${playedAnalysis.score}).`;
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
  game.hintTitle = "Aide avant de jouer";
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
          title: `${cardName(card)} est bloquée`,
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
  state.settings.navCollapsed = true;
  saveProgress();
  switchScenario(index);
  resetScrollPosition();
}
