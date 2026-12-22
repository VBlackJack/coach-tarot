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

function createMatch(playerCount) {
  return {
    playerCount,
    dealNumber: 0,
    dealer: null,
    totals: Array(playerCount).fill(0),
    deals: [],
  };
}

function matchMode() {
  if (isGameMode(state.mode)) {
    return state.mode;
  }
  return isGameMode(state.stats.lastMode) ? state.stats.lastMode : "versus";
}

function currentMatch() {
  const mode = matchMode();
  if (!state.matches[mode]) {
    state.matches[mode] = createMatch(state.games[mode]?.playerCount || state.settings.playerCount);
  }
  return state.matches[mode];
}

// Deals the next hand of a mode: the dealer moves on, and a new table size starts a new score sheet.
function dealMatchGame(mode, playerCount = state.settings.playerCount) {
  let match = state.matches[mode];
  if (!match || match.playerCount !== playerCount) {
    match = createMatch(playerCount);
    state.matches[mode] = match;
  }

  // On a fresh table the last seat deals, so the user speaks first.
  const dealer = match.dealer === null ? playerCount - 1 : nextPlayer(match.dealer, playerCount);
  const game = createNewGame(mode, playerCount, { dealer });
  match.dealer = dealer;
  match.dealNumber += 1;
  game.dealNumber = match.dealNumber;
  return game;
}

// One line per finished deal; replays, simulations and test deals never count.
function recordMatchDeal(game) {
  if (game.matchRecorded || game.replay || game.simulation || game.testDeal || !isGameMode(game.kind)) {
    return;
  }
  const match = state.matches[game.kind];
  if (!game.finalScore || !match || match.playerCount !== game.playerCount) {
    return;
  }

  const scores = game.players.map((_, seat) => playerFinalScore(game, seat));
  const partner = game.players.length === CALLING_PLAYER_COUNT && game.calledPlayer !== game.taker;
  match.deals.push({
    dealNumber: game.dealNumber || match.dealNumber,
    taker: game.taker,
    partner: partner ? game.calledPlayer : null,
    contractId: game.contract.id,
    success: game.finalScore.success,
    delta: game.finalScore.delta,
    scores,
  });
  match.deals = match.deals.slice(-MATCH_DEAL_LIMIT);
  match.totals = match.totals.map((total, seat) => total + scores[seat]);
  game.matchRecorded = true;
}
