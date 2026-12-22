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

// The same deal replayed by the program with the hand of the user.
const COMPARISON_PLAYS = 12;
// Pause between two plays, so that the page stays usable.
const COMPARISON_SLICE_MS = 30;

function renderComparison(game) {
  const comparison = tableState.comparison;
  if (!comparison || comparison.gameId !== game.id) {
    return "";
  }
  const result = comparison.runner.result();
  if (comparison.running) {
    return `
      <section class="final-section comparison">
        <h3>${escapeHtml(t("table.compare.title"))}</h3>
        <p>${escapeHtml(t("table.compare.progress", { done: result?.runs ?? 0, total: COMPARISON_PLAYS }))}</p>
        <progress max="${COMPARISON_PLAYS}" value="${result?.runs ?? 0}" aria-label="${escapeHtml(t("table.compare.title"))}"></progress>
        ${actionButton("cancel-comparison", t("table.compare.cancel"))}
      </section>
    `;
  }
  if (!result) {
    return "";
  }
  return `
    <section class="final-section comparison">
      <h3>${escapeHtml(t("table.compare.title"))}</h3>
      <p class="comparison-result">${escapeHtml(
        t("table.compare.result", {
          runs: result.runs,
          min: formatSignedPoints(result.min),
          max: formatSignedPoints(result.max),
          mean: formatSignedPoints(Math.round(result.mean)),
          user: formatSignedPoints(result.userScore),
        })
      )}</p>
      <p class="panel-copy">${escapeHtml(t("table.compare.caveat"))}</p>
    </section>
  `;
}

function stepComparison(comparison) {
  if (tableState.comparison !== comparison) {
    return;
  }
  comparison.running = comparison.runner.step();
  render();
  if (comparison.running) {
    window.setTimeout(() => stepComparison(comparison), COMPARISON_SLICE_MS);
  }
}

function startComparison() {
  const game = getCurrentGame();
  if (!game || game.phase !== "ended" || !game.initialDeal || tableState.comparison) {
    return;
  }
  const comparison = {
    gameId: game.id,
    running: true,
    runner: createCoachComparison(game, { runs: COMPARISON_PLAYS }),
  };
  tableState.comparison = comparison;
  render();
  window.setTimeout(() => stepComparison(comparison), COMPARISON_SLICE_MS);
}

function cancelComparison() {
  tableState.comparison = null;
  render();
}

registerActions({
  "start-comparison": () => startComparison(),
  "cancel-comparison": () => cancelComparison(),
});
