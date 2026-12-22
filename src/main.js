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

window.CoachTarot = {
  createScenarioGame,
  createNewGame,
  createDogTestGame,
  nextPlayer,
  playCard,
  getLegalCards,
  getWinningEntry,
  wouldTeamWinAfter,
  knownVoidSuits,
  cardMemorySummary,
  resolveTrick,
  settlePendingExcuseCompensations,
  calculateFinalScore,
  playerFinalScore,
  teamPoints,
  countBouts,
  targetForBouts,
  scoringTakerPoints,
  cardById,
  bestAnalysis,
  evaluateHandForBid,
  chooseOpponentBid,
  chooseDiscardCards,
  suggestedDiscardCards,
  detectHandfuls,
  explainTrickWinner,
  replayStepExplanation,
  finalLearningInsights,
};

window.TarotTrainer = window.CoachTarot;

if (
  typeof navigator !== "undefined" &&
  "serviceWorker" in navigator &&
  typeof window.addEventListener === "function" &&
  /^https?:$/.test(window.location?.protocol || "")
) {
  // Added here because a manifest cannot be fetched from a file:// page.
  document.head.appendChild(Object.assign(document.createElement("link"), { rel: "manifest", href: "manifest.webmanifest" }));
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch(() => {});
  });
}

render();
