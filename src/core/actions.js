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

// Simulated deals behind each kind of advice on a card, and the time each may take.
const HINT_ANALYSIS = { worlds: 400, maxMs: 150 };
const REVIEW_ANALYSIS = { worlds: 300, maxMs: 100 };
// A frame that never comes, in a hidden tab, must not block a computation.
const PAINT_TIMEOUT_MS = 100;
const NARROW_QUERY = "(max-width: 999px)";
const COARSE_POINTER_QUERY = "(pointer: coarse)";
const FEEDBACK_GOOD_GAP = 6;
const FEEDBACK_FAIR_GAP = 18;
// A click landing sooner on a bid or a call was aimed at what stood there before.
const DECISION_GUARD_MS = 400;
// The same for the later clicks of a series, which the browser keeps counting while they are close.
const REPEATED_CLICK_GUARD_MS = 900;
// A click waiting longer than this to be handled is not trusted: its time stamp has another origin.
const MAX_INPUT_DELAY_MS = 5000;
// Applied by the first game, over settings still left at their default value.
const BEGINNER_SETTINGS = { opponentSpeed: "slow", coachMode: "full", cardSize: "large", sidePanel: "coach" };

// What the table shows but the game does not save.
const tableState = {
  gameId: null,
  selectedCardId: null,
  focusCardId: null,
  sheetOpen: false,
  navOpen: false,
  thinking: null,
  comparison: null,
  pendingReview: null,
  computed: {},
  hintPosition: "",
  requested: {},
  decisionShownAt: Number.NEGATIVE_INFINITY,
};

function syncTableState(game) {
  if (tableState.gameId !== game.id) {
    resetTableState(game);
  }
  prepareGuidedAdvice(game);
}

function resetTableState(game) {
  Object.assign(tableState, {
    gameId: game.id,
    selectedCardId: null,
    focusCardId: null,
    thinking: null,
    comparison: null,
    pendingReview: null,
    computed: {},
    requested: {},
  });
}

function matches(query) {
  return typeof window.matchMedia === "function" && window.matchMedia(query).matches;
}

function hasPage() {
  return typeof document.querySelector("#app")?.querySelector === "function";
}

// Runs a long computation once the page is painted. Without a page it runs at once.
function deferCompute(compute) {
  if (!hasPage()) {
    compute();
    return;
  }
  let done = false;
  const once = () => {
    if (!done) {
      done = true;
      compute();
    }
  };
  if (typeof window.requestAnimationFrame === "function") {
    window.requestAnimationFrame(() => window.setTimeout(once, 0));
  }
  window.setTimeout(once, PAINT_TIMEOUT_MS);
}

function isPanelShown() {
  return matches(NARROW_QUERY) ? tableState.sheetOpen : !state.settings.sidePanelCollapsed;
}

// The guided game gives its advice in the action bar too, so it is computed even with the panel out of sight.
function prepareGuidedAdvice(game) {
  if (game.kind !== "guided" || !coachAllowsHint()) {
    return;
  }
  if (game.phase === "bidding" && game.bidding.currentPlayer === 0) {
    computedAdvice(game);
  } else if (game.phase === "discard" && game.taker === 0) {
    computedDiscard(game);
  }
}

// A value of the coach: returned when known, else computed after the next paint.
function coachValue(slot, key, compute) {
  const known = tableState.computed[slot];
  if (known?.key === key) {
    return known.value;
  }
  if (!hasPage()) {
    tableState.computed[slot] = { key, value: compute() };
    return tableState.computed[slot].value;
  }
  if (tableState.requested[slot] !== key && (isPanelShown() || getCurrentGame()?.kind === "guided")) {
    tableState.requested[slot] = key;
    deferCompute(() => {
      if (tableState.requested[slot] !== key) {
        return;
      }
      tableState.computed[slot] = { key, value: compute() };
      delete tableState.requested[slot];
      render();
    });
  }
  return null;
}

// Only on the turn of the user: the simulation is never run while another player bids.
function computedAdvice(game) {
  const key = `${game.id}|${game.bidding.history.length}`;
  return coachValue("advice", key, () => biddingAdvice(game, 0));
}

function discardKey(game) {
  return `${game.id}|${game.players[0].hand.map((card) => card.id).join(",")}`;
}

// Ids of the suggested discard when already computed or computable now.
function computedDiscard(game) {
  if (!coachAllowsHint()) {
    return null;
  }
  return coachValue("discard", discardKey(game), () => suggestedDiscardCards(game).map((card) => card.id));
}

function feedbackFromAnalysis(played, best) {
  const gap = best.score - played.score;
  const base = { playedId: played.card.id, bestId: best.card.id, score: played.score };
  if (gap <= FEEDBACK_GOOD_GAP || played.equivalent) {
    return { ...base, tone: "success", title: t("table.feedback.good"), detail: played.headline };
  }
  const tone = gap <= FEEDBACK_FAIR_GAP ? "warning" : "danger";
  return {
    ...base,
    tone,
    title: t(`table.feedback.${tone}`),
    detail: t("table.feedback.better", { card: cardName(best.card) }),
  };
}

// Computes the review of the card just played, if it is still waited for.
function flushPendingReview() {
  const pending = tableState.pendingReview;
  if (!pending) {
    return false;
  }
  tableState.pendingReview = null;
  const { game, before, cardId, trickNumber } = pending;
  const analyses = pending.analyses || bestAnalysis(before, 0, REVIEW_ANALYSIS.worlds, REVIEW_ANALYSIS);
  const played = analyses.find((analysis) => analysis.card.id === cardId);
  if (!played || game.trickNumber !== trickNumber) {
    return false;
  }
  const comparison = explainChoice(analyses[0], played, { game: before, seat: 0 });
  game.pendingUserReview = { trickNumber, played, best: analyses[0], comparison };
  game.lastUserFeedback = { ...feedbackFromAnalysis(played, analyses[0]), trickNumber };
  saveProgress();
  return true;
}

function ensureGame(mode) {
  if (!state.games[mode]) {
    state.games[mode] = dealMatchGame(mode, tableSize(mode));
  }
  return state.games[mode];
}

function hasScoreSheet(mode) {
  return Boolean(state.matches[mode]?.deals.length);
}

// A recorded sheet keeps its table size, whatever was chosen since.
function tableSize(mode) {
  if (hasScoreSheet(mode)) {
    return state.matches[mode].playerCount;
  }
  return state.settings.playerCount;
}

// True when leaving the deal would lose something.
function gameInProgress(game) {
  return Boolean(game && !FINISHED_PHASES.includes(game.phase) && game.bidding?.history.length > 0);
}

// Holds a destructive action until the user confirms it; the dialog names what would be lost.
function needsConfirmation(game, options, action, { params = {}, losesSheet = false } = {}) {
  const losesDeal = gameInProgress(game);
  if (options.confirmed || (!losesSheet && !losesDeal)) {
    return false;
  }
  cancelOpponentTimer();
  const texts = losesSheet
    ? {
        titleKey: "game.ui.confirmSheetTitle",
        detailKey: losesDeal ? "game.ui.confirmSheetDealDetail" : "game.ui.confirmSheetDetail",
        confirmKey: "game.ui.confirmSheet",
        cancelKey: "game.ui.cancelSheet",
      }
    : {
        titleKey: "game.ui.confirmTitle",
        detailKey: "game.ui.confirmDetail",
        confirmKey: "game.ui.confirm",
        cancelKey: "game.ui.keepDeal",
      };
  state.pendingConfirmation = { action, params, ...texts };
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
  if (!isGameMode(mode)) {
    return;
  }
  const losesSheet = hasScoreSheet(mode) && state.matches[mode].playerCount !== state.settings.playerCount;
  if (needsConfirmation(state.games[mode], options, "startNewGameMode", { params: { mode }, losesSheet })) {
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
  state.games[state.mode] = dealMatchGame(state.mode, state.matches[state.mode]?.playerCount || game.playerCount);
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
  const losesSheet = hasScoreSheet(state.mode);
  if (!isGameMode() || needsConfirmation(getCurrentGame(), options, "startNewMatch", { losesSheet })) {
    return;
  }
  cancelOpponentTimer();
  state.matches[state.mode] = createMatch(state.settings.playerCount);
  state.games[state.mode] = dealMatchGame(state.mode);
  commitDeal();
  resetScrollPosition();
}

// Monotonic where the platform offers it: a change of the system time must not lock the buttons.
function clockNow() {
  return window.performance ? window.performance.now() : Date.now();
}

// When the click was made, not when it is handled: a long computation can hold it back.
// A time stamp that cannot come from this clock is ignored, so that no button stays locked.
function clickTime(event) {
  const now = clockNow();
  const stamp = event?.timeStamp;
  return stamp > 0 && stamp <= now && now - stamp <= MAX_INPUT_DELAY_MS ? stamp : now;
}

// A click too close to the start of the turn was not aimed at what it lands on.
function isStrayClick(event) {
  const guard = event?.detail > 1 ? REPEATED_CLICK_GUARD_MS : DECISION_GUARD_MS;
  return clickTime(event) - tableState.decisionShownAt < guard;
}

function placeBid(contractId, event) {
  const game = getCurrentGame();
  if (!game || game.phase !== "bidding") {
    return;
  }
  if (game.bidding.currentPlayer === 0 && (state.animating || isStrayClick(event))) {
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

function callCard(cardId, event) {
  const game = getCurrentGame();
  if (!game || game.phase !== "call" || game.taker !== 0 || isStrayClick(event) || !applyCall(game, cardId)) {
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
  if (!game || game.phase !== "discard" || !coachAllowsHint()) {
    return;
  }
  tableState.thinking = "discard";
  render();
  const gameId = game.id;
  deferCompute(() => {
    tableState.thinking = null;
    const suggestion = getCurrentGame()?.id === gameId ? suggestedDiscardCards(game) : [];
    if (suggestion.length) {
      game.selectedDiscard = suggestion.map((card) => card.id);
      game.inspectedIllegalCard = null;
      game.feedback = discardSelectionText(game);
      tableState.computed.discard = { key: discardKey(game), value: game.selectedDiscard };
      saveProgress();
    }
    render();
  });
}

function resetScrollPosition() {
  if (typeof window !== "undefined" && typeof window.scrollTo === "function") {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }
}

function setMode(mode) {
  cancelOpponentTimer();
  state.pendingConfirmation = null;
  tableState.sheetOpen = false;
  tableState.navOpen = false;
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
  if (needsConfirmation(state.games.guided, options, "startFirstGame", { losesSheet: hasScoreSheet("guided") })) {
    return;
  }
  cancelOpponentTimer();
  state.mode = "guided";
  state.settings.playerCount = 4;
  const defaults = defaultSettings();
  for (const [name, value] of Object.entries(BEGINNER_SETTINGS)) {
    if (state.settings[name] === defaults[name]) {
      state.settings[name] = value;
    }
  }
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
    state.learning.answered = false;
  }
  if (isGameMode()) {
    state.games[state.mode] = dealMatchGame(state.mode, tableSize(state.mode));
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
  state.settings.sidePanel = "coach";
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
  const losesSheet = inGame && hasScoreSheet(state.mode);
  const request = { params: { playerCount }, losesSheet };
  if (inGame && needsConfirmation(getCurrentGame(), options, "setPlayerCount", request)) {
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

// Shows a tab: opens the sheet on a narrow screen, unfolds the panel on a wide one.
function openSidePanel(panel) {
  tableState.sheetOpen = matches(NARROW_QUERY);
  state.settings.sidePanelCollapsed = false;
  setSidePanel(panel);
}

function closeSheet() {
  tableState.sheetOpen = false;
  render();
}

function toggleMenu() {
  tableState.navOpen = !tableState.navOpen;
  tableState.sheetOpen = false;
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
    if (!card) {
      return;
    }
    game.inspectedIllegalCard = {
      cardId,
      title: t("game.discard.protectedTitle", { card: cardName(card) }),
      reason: discardProtectionReason(card),
    };
    game.feedback = discardRefusal(card);
    render();
    return;
  }

  game.inspectedIllegalCard = null;
  if (game.selectedDiscard.includes(cardId)) {
    game.selectedDiscard = game.selectedDiscard.filter((id) => id !== cardId);
  } else if (game.selectedDiscard.length < requiredDiscard) {
    game.selectedDiscard = [...game.selectedDiscard, cardId];
  } else {
    game.feedback = t("game.discard.full", { card: cardPhrase(cardById(cardId)), count: requiredDiscard });
    render();
    return;
  }

  game.feedback = discardSelectionText(game);
  saveProgress();
  render();
}

function discardSelectionText(game) {
  return t("game.discard.selected", { selected: game.selectedDiscard.length, required: game.dogSize || 6 });
}

function discardRefusal(card) {
  return t("game.discard.refused", { card: cardSubject(card), reason: discardProtectionReason(card) });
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
    const chosen = game.players[game.taker].hand.filter((card) => game.selectedDiscard.includes(card.id));
    const refused =
      chosen.find((card) => card.bout || (card.type === "suit" && card.rank === "R")) ||
      chosen.find((card) => card.type === "trump");
    game.feedback = refused ? discardRefusal(refused) : t("game.discard.invalid");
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
  tableState.selectedCardId = null;
  tableState.thinking = null;
  // The advice is computed afterwards on the position as it was, so that the card lands at once.
  const before = JSON.parse(JSON.stringify(game));
  const analyses = game.hint?.length && tableState.hintPosition === hintPosition(game) ? game.hint : null;
  game.hint = null;
  game.hintSelectedId = null;
  const trickNumber = game.trickNumber;
  playCard(game, 0, cardId);
  tableState.pendingReview = { game, before, cardId, trickNumber, analyses };
  saveProgress();
  if (analyses) {
    flushPendingReview();
    render();
  } else {
    render();
    deferCompute(() => {
      if (flushPendingReview()) {
        render();
      }
    });
  }
  scheduleOpponents();
}

// A mouse plays at once; a finger first raises the card, then plays it on the second tap.
function activateCard(cardId, event) {
  const game = getCurrentGame();
  const needsSecondTap =
    event?.detail > 0 &&
    matches(COARSE_POINTER_QUERY) &&
    game?.phase === "playing" &&
    game.currentPlayer === 0 &&
    !game.trickComplete &&
    tableState.selectedCardId !== cardId &&
    legalCardsFor(game, 0).some((card) => card.id === cardId);
  tableState.focusCardId = cardId;
  if (needsSecondTap) {
    tableState.selectedCardId = cardId;
    game.inspectedIllegalCard = null;
    render();
    return;
  }
  playUserCard(cardId);
}

function collectTrick() {
  const game = getCurrentGame();
  if (!game || game.phase !== "playing" || !game.trickComplete) {
    return;
  }
  cancelOpponentTimer();
  flushPendingReview();
  resolveTrick(game);
  saveProgress();
  render();
  scheduleOpponents();
}

// What the advice depends on: the same trick, the same cards on it, the same hand.
function hintPosition(game) {
  return `${game.id}|${game.trickNumber}|${game.trick.length}|${game.players[0].hand.map((card) => card.id).join(",")}`;
}

function requestHint() {
  const game = getCurrentGame();
  if (!game || game.phase !== "playing" || game.currentPlayer !== 0 || game.trickComplete || !coachAllowsHint()) {
    return;
  }
  tableState.thinking = "hint";
  game.inspectedIllegalCard = null;
  game.feedback = "";
  state.settings.sidePanel = "coach";
  render();
  const gameId = game.id;
  const trickNumber = game.trickNumber;
  deferCompute(() => {
    if (tableState.thinking !== "hint") {
      return;
    }
    // Cleared first: a table left in the meantime must not keep waiting for the advice.
    tableState.thinking = null;
    if (getCurrentGame()?.id !== gameId || game.trickNumber !== trickNumber) {
      return;
    }
    game.hint = bestAnalysis(game, 0, HINT_ANALYSIS.worlds, HINT_ANALYSIS);
    tableState.hintPosition = hintPosition(game);
    game.hintSelectedId = game.hint[0]?.card.id || null;
    game.hintTitle = t("game.play.hintTitle");
    saveProgress();
    render();
  });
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

function switchScenario(index) {
  state.learning.scenarioIndex = index;
  state.learning.answered = false;
  // A shown answer is forgotten only once another lesson is opened.
  if (state.learning.revealedIndex !== index) {
    state.learning.revealedIndex = null;
  }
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
