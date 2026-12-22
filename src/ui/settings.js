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

const CARD_SIZES = ["normal", "large"];

// In a game the selector shows the table being played, which can differ from the choice made on the home page.
function shownPlayerCount() {
  return (isGameMode() && state.matches[state.mode]?.playerCount) || state.settings.playerCount;
}

function renderSelect(action, labelKey, options, current) {
  return `
    <label class="control-select">
      <span>${escapeHtml(t(labelKey))}</span>
      <select data-action="${escapeHtml(action)}">
        ${options
          .map(
            ([value, label]) =>
              `<option value="${escapeHtml(value)}" ${String(value) === String(current) ? "selected" : ""}>${escapeHtml(label)}</option>`
          )
          .join("")}
      </select>
    </label>
  `;
}

function renderSettingsControls(options = {}) {
  const { includeRestart = true, includePlayerCount = true } = options;
  const labelled = (config) => Object.entries(config).map(([value, item]) => [value, item.label]);
  return `
    ${includePlayerCount ? renderSelect("set-player-count", "table.settings.players", Object.keys(PLAYER_PRESETS).map((count) => [count, count]), shownPlayerCount()) : ""}
    ${renderSelect("set-opponent-speed", "table.settings.speed", labelled(OPPONENT_SPEEDS), state.settings.opponentSpeed)}
    ${renderSelect("set-opponent-level", "table.settings.level", labelled(OPPONENT_LEVELS), state.settings.opponentLevel)}
    ${renderSelect("set-coach-mode", "table.settings.coach", labelled(COACH_MODES), state.settings.coachMode)}
    ${renderSelect("set-card-size", "table.settings.cards", CARD_SIZES.map((size) => [size, t(`table.settings.size.${size}`)]), state.settings.cardSize)}
    ${
      includeRestart
        ? `<button type="button" class="ghost-button" data-action="restart">${escapeHtml(t("table.settings.redeal"))}</button>
          <button type="button" class="ghost-button" data-action="new-match">${escapeHtml(t("table.settings.newMatch"))}</button>`
        : ""
    }
  `;
}

registerActions({
  "restart": () => restartCurrent(),
  "new-match": () => startNewMatch(),
});
