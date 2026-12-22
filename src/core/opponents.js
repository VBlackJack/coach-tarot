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

function scheduleOpponents() {
  if (state.pendingConfirmation) {
    return;
  }
  const game = getCurrentGame();
  const userBids = game?.phase === "bidding" && game.bidding.currentPlayer === 0;
  const userCalls = game?.phase === "call" && game.taker === 0;
  if (userBids || userCalls) {
    tableState.decisionShownAt = clockNow();
  }
  if (game?.phase === "bidding") {
    scheduleBiddingOpponents();
    return;
  }
  if (game?.phase === "playing" && game.trickComplete) {
    scheduleTrickResolution(game);
    return;
  }
  if (!game || game.phase !== "playing" || game.currentPlayer === 0 || state.animating) {
    return;
  }

  const mode = state.mode;
  const gameId = game.id;
  state.animating = true;
  state.opponentTimer = window.setTimeout(() => {
    const liveGame = getCurrentGame();
    if (
      state.mode !== mode ||
      !liveGame ||
      liveGame.id !== gameId ||
      liveGame.phase !== "playing" ||
      liveGame.currentPlayer === 0
    ) {
      state.animating = false;
      state.opponentTimer = null;
      render();
      return;
    }

    const playerIndex = liveGame.currentPlayer;
    const choice = chooseOpponentCard(liveGame, playerIndex, { perfectKnowledge: false });
    if (!playCard(liveGame, playerIndex, choice.id)) {
      // Never let a rejected choice freeze the table.
      playCard(liveGame, playerIndex, legalCardsFor(liveGame, playerIndex)[0].id);
    }
    state.animating = false;
    state.opponentTimer = null;
    saveProgress();
    render();
    scheduleOpponents();
  }, opponentSpeed().cardDelay);
}

function scheduleTrickResolution(game) {
  if (!game || state.animating || state.opponentTimer) {
    return;
  }

  const mode = state.mode;
  const gameId = game.id;
  state.animating = true;
  state.opponentTimer = window.setTimeout(() => {
    const liveGame = getCurrentGame();
    if (
      state.mode !== mode ||
      !liveGame ||
      liveGame.id !== gameId ||
      liveGame.phase !== "playing" ||
      !liveGame.trickComplete ||
      liveGame.trick.length !== liveGame.players.length
    ) {
      state.animating = false;
      state.opponentTimer = null;
      render();
      return;
    }

    flushPendingReview();
    resolveTrick(liveGame);
    state.animating = false;
    state.opponentTimer = null;
    saveProgress();
    render();
    scheduleOpponents();
  }, opponentSpeed().trickDelay);
}

function scheduleBiddingOpponents() {
  const game = getCurrentGame();
  if (!game || game.phase !== "bidding" || game.bidding.currentPlayer === 0 || state.animating) {
    return;
  }

  const mode = state.mode;
  const gameId = game.id;
  state.animating = true;
  state.opponentTimer = window.setTimeout(() => {
    const liveGame = getCurrentGame();
    if (
      state.mode !== mode ||
      !liveGame ||
      liveGame.id !== gameId ||
      liveGame.phase !== "bidding" ||
      liveGame.bidding.currentPlayer === 0
    ) {
      state.animating = false;
      state.opponentTimer = null;
      render();
      return;
    }

    const playerIndex = liveGame.bidding.currentPlayer;
    const bid = chooseOpponentBid(liveGame, playerIndex);
    state.animating = false;
    state.opponentTimer = null;
    placeBid(bid);
  }, opponentSpeed().bidDelay);
}

function cancelOpponentTimer() {
  if (state.opponentTimer) {
    window.clearTimeout(state.opponentTimer);
    state.opponentTimer = null;
  }
  state.animating = false;
}
