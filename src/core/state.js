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

const SAVED_GAMES = loadSavedGames();

const state = {
  mode: "home",
  learning: {
    scenarioIndex: 0,
    selectedCardId: null,
    inspectedIllegalCard: null,
    analyses: [],
    attempts: [],
    answered: false,
    revealedIndex: null,
  },
  games: {
    guided: SAVED_GAMES.games.guided,
    versus: SAVED_GAMES.games.versus,
  },
  matches: {
    guided: SAVED_GAMES.matches.guided,
    versus: SAVED_GAMES.matches.versus,
  },
  pendingConfirmation: null,
  stats: loadProgress(),
  settings: { ...loadSettings(), navCollapsed: false },
  message: "",
  animating: false,
  opponentTimer: null,
  gameSequence: Math.max(1, SAVED_GAMES.maxId || 1),
};

// Legacy deals that could not be resumed are dealt again.
for (const [mode, playerCount] of Object.entries(SAVED_GAMES.redeals)) {
  state.games[mode] = dealMatchGame(mode, playerCount);
}

function getCurrentGame() {
  return state.games[state.mode];
}

function opponentSpeed() {
  return OPPONENT_SPEEDS[state.settings.opponentSpeed] || OPPONENT_SPEEDS.slow;
}

function opponentLevel() {
  return OPPONENT_LEVELS[state.settings.opponentLevel] || OPPONENT_LEVELS.normal;
}

function coachMode() {
  return state.settings.coachMode || "full";
}

function coachAllowsHint() {
  return coachMode() === "hint" || coachMode() === "full";
}

function coachAllowsReview() {
  return coachMode() === "review" || coachMode() === "full";
}

function isGameMode(mode = state.mode) {
  return mode === "guided" || mode === "versus";
}
