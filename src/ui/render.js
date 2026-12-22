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

function render() {
  const app = document.querySelector("#app");
  const content =
    state.mode === "home"
      ? renderHomeMode()
      : state.mode === "learn"
      ? renderLearningMode()
      : state.mode === "strategy"
        ? renderStrategyMode()
        : renderGameMode(state.mode);
  const phaseClass =
    state.mode === "guided" || state.mode === "versus"
      ? ` mode-${state.mode} phase-${state.games[state.mode]?.phase || "setup"}`
      : ` mode-${state.mode}`;

  app.innerHTML = `
    <div class="app-shell ${state.settings.navCollapsed ? "sidebar-collapsed" : ""} card-size-${escapeHtml(state.settings.cardSize)}${phaseClass}">
      ${renderAppSidebar()}
      <main class="main${phaseClass}">${renderPendingConfirmation()}${content}</main>
    </div>
  `;
  app.onclick = handleAppClick;
  app.onchange = handleAppChange;
  app.onkeydown = handleAppKeydown;
  bindHandWheelScroll(app);
  restorePendingHandScroll(app);
  bindDogTestSequence();
}

function renderPendingConfirmation() {
  if (!state.pendingConfirmation) {
    return "";
  }
  return `
    <section class="panel phase-panel" role="alertdialog">
      <div class="panel-header">
        <div>
          <h2>${escapeHtml(t("game.ui.confirmTitle"))}</h2>
          <p>${escapeHtml(t("game.ui.confirmDetail"))}</p>
        </div>
        <div class="top-actions">
          <button class="ghost-button" data-action="cancel-pending">${escapeHtml(t("game.ui.cancel"))}</button>
          <button class="primary-button" data-action="confirm-pending">${escapeHtml(t("game.ui.confirm"))}</button>
        </div>
      </div>
    </section>
  `;
}

registerActions({
  "confirm-pending": () => confirmPendingAction(),
  "cancel-pending": () => cancelPendingAction(),
});

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
