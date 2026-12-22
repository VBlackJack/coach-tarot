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

function renderSettingsControls(options = {}) {
  const { includeRestart = true } = options;
  return `
    <label class="control-select">
      <span>Joueurs</span>
      <select data-action="set-player-count">
        ${Object.keys(PLAYER_PRESETS)
          .map(
            (count) => `
              <option value="${count}" ${Number(count) === state.settings.playerCount ? "selected" : ""}>${count}</option>
            `
          )
          .join("")}
      </select>
    </label>
    <label class="control-select">
      <span>Vitesse</span>
      <select data-action="set-opponent-speed">
        ${Object.entries(OPPONENT_SPEEDS)
          .map(
            ([speed, config]) => `
              <option value="${speed}" ${speed === state.settings.opponentSpeed ? "selected" : ""}>${config.label}</option>
            `
          )
          .join("")}
      </select>
    </label>
    <label class="control-select">
      <span>Niveau</span>
      <select data-action="set-opponent-level">
        ${Object.entries(OPPONENT_LEVELS)
          .map(
            ([level, config]) => `
              <option value="${level}" ${level === state.settings.opponentLevel ? "selected" : ""}>${config.label}</option>
            `
          )
          .join("")}
      </select>
    </label>
    <label class="control-select">
      <span>Coach</span>
      <select data-action="set-coach-mode">
        ${Object.entries(COACH_MODES)
          .map(
            ([mode, config]) => `
              <option value="${mode}" ${mode === state.settings.coachMode ? "selected" : ""}>${config.label}</option>
            `
          )
          .join("")}
      </select>
    </label>
    <label class="control-select">
      <span>Cartes</span>
      <select data-action="set-card-size">
        <option value="normal" ${state.settings.cardSize === "normal" ? "selected" : ""}>Standard</option>
        <option value="large" ${state.settings.cardSize === "large" ? "selected" : ""}>Grandes</option>
      </select>
    </label>
    ${includeRestart ? `<button class="ghost-button" data-action="restart" title="Réinitialiser le mode courant">Recommencer</button>` : ""}
  `;
}

registerActions({
  "restart": () => restartCurrent(),
});
