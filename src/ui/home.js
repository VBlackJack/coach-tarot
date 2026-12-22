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

const GAME_MODE_IDS = ["guided", "versus"];
// Choices of the start card, kept until the page is reloaded.
const homeChoice = { mode: "guided" };

function isResumableGame(game) {
  return Boolean(game && !FINISHED_PHASES.includes(game.phase));
}

function gamePhaseLabel(game) {
  if (!game) {
    return t("pages.phase.none");
  }
  if (game.phase === "call") {
    return t("game.ui.callTitle");
  }
  if (game.phase === "playing") {
    const total = game.totalTricks || 18;
    return t("pages.phase.playing", { trick: Math.min(game.trickNumber, total), total });
  }
  const key = game.phase === "reveal" ? "dog" : game.phase === "cancelled" ? "passedOut" : game.phase;
  return t(`pages.phase.${key}`);
}

function gameResumeText(game) {
  if (!game) {
    return "";
  }

  const parts = [t("pages.resumeText.players", { count: game.playerCount }), gamePhaseLabel(game)];
  if (game.phase === "bidding") {
    parts.push(
      game.bidding.currentPlayer === 0
        ? t("pages.resumeText.yourTurn")
        : t("pages.resumeText.otherTurn", { player: playerName(game, game.bidding.currentPlayer) })
    );
  } else {
    parts.push(game.contract?.name || t("pages.resumeText.noContract"));
  }
  return parts.join(" · ");
}

function successRate(successes, attempts) {
  return attempts > 0 ? Math.round((successes / attempts) * 100) : 0;
}

function renderModeName(mode) {
  return escapeHtml(t(`pages.home.mode.${mode}.name`));
}

function renderChoice(action, value, selected, content, focus) {
  return `
    <button type="button" class="pg-choice ${selected ? "active" : ""}" data-action="${escapeHtml(action)}" data-value="${escapeHtml(value)}" data-focus-key="${escapeHtml(focus)}" aria-pressed="${selected ? "true" : "false"}">${content}</button>
  `;
}

function renderStartForm(primary) {
  return `
    <fieldset class="pg-field">
      <legend>${escapeHtml(t("pages.home.start.players"))}</legend>
      <div class="pg-choices pg-choices-inline">
        ${Object.keys(PLAYER_PRESETS)
          .map((count) =>
            renderChoice(
              "home-players",
              count,
              Number(count) === state.settings.playerCount,
              escapeHtml(t("pages.home.start.playersOption", { count })),
              `players-${count}`
            )
          )
          .join("")}
      </div>
    </fieldset>
    <fieldset class="pg-field">
      <legend>${escapeHtml(t("pages.home.start.mode"))}</legend>
      <div class="pg-choices">
        ${GAME_MODE_IDS.map((mode) =>
          renderChoice(
            "home-mode",
            mode,
            homeChoice.mode === mode,
            `<strong>${renderModeName(mode)}</strong> <span>${escapeHtml(t(`pages.home.mode.${mode}.text`))}</span>`,
            `mode-${mode}`
          )
        ).join("")}
      </div>
    </fieldset>
    <button type="button" class="${primary ? "primary-button pg-main-action" : "ghost-button pg-main-action"}" data-action="home-start">${escapeHtml(t("pages.home.start.button"))}</button>
  `;
}

function renderPlayCard() {
  const resumable = GAME_MODE_IDS.map((mode) => ({ mode, game: state.games[mode] })).filter((entry) =>
    isResumableGame(entry.game)
  );
  if (resumable.length === 0) {
    return `
      <section class="pg-card pg-play" aria-label="${escapeHtml(t("pages.home.start.title"))}">
        <h3>${escapeHtml(t("pages.home.start.title"))}</h3>
        ${renderStartForm(true)}
      </section>
    `;
  }

  // The mode played last comes first and carries the only primary button.
  resumable.sort((a, b) => Number(b.mode === state.stats.lastMode) - Number(a.mode === state.stats.lastMode));
  return `
    <section class="pg-card pg-play" aria-label="${escapeHtml(t("pages.home.resume.title"))}">
      <h3>${escapeHtml(t("pages.home.resume.title"))}</h3>
      ${resumable
        .map(
          ({ mode, game }, position) => `
            <div class="pg-resume">
              <div>
                <strong>${renderModeName(mode)}</strong>
                <span>${escapeHtml(gameResumeText(game))}</span>
              </div>
              <div class="pg-buttons">
                <button type="button" class="${position === 0 ? "primary-button" : "ghost-button"}" data-action="set-mode" data-mode="${escapeHtml(mode)}">${escapeHtml(t("pages.home.resume.button"))}</button>
                <button type="button" class="ghost-button" data-action="new-game" data-mode="${escapeHtml(mode)}">${escapeHtml(t("pages.home.resume.other"))}</button>
              </div>
            </div>
          `
        )
        .join("")}
      <details class="pg-more" data-details-key="home-start">
        <summary>${escapeHtml(t("pages.home.start.title"))}</summary>
        ${renderStartForm(false)}
      </details>
    </section>
  `;
}

function renderTrainingCard(stats) {
  const items = [
    ...DRILL_TYPES.map((type) => {
      const record = stats.drills[type];
      return {
        view: type,
        title: t(`pages.learn.tabs.${type}`),
        text: record.attempts
          ? t("pages.home.training.record", { best: record.best, rate: successRate(record.successes, record.attempts) })
          : t("pages.home.training.fresh"),
      };
    }),
    { view: "lessons", title: t("pages.home.training.lessons"), text: t("pages.home.training.lessonsText") },
  ];
  const row = (action, view, title, text) => `
    <button type="button" class="pg-row" data-action="${escapeHtml(action)}" data-view="${escapeHtml(view)}">
      <strong>${escapeHtml(title)}</strong>
      <span>${escapeHtml(text)}</span>
    </button>
  `;

  return `
    <section class="pg-card pg-training">
      <h3>${escapeHtml(t("pages.home.training.title"))}</h3>
      <p>${escapeHtml(t("pages.home.training.text"))}</p>
      <div class="pg-rows">
        ${items.map((item) => row("open-training", item.view, item.title, item.text)).join("")}
        ${row("open-strategy", "strategy", t("pages.home.training.strategy"), t("pages.home.training.strategyText"))}
      </div>
    </section>
  `;
}

// Only what has something to show.
function renderHomeProgress(stats) {
  const drills = Object.values(stats.drills);
  const attempts = drills.reduce((sum, record) => sum + record.attempts, 0);
  const successes = drills.reduce((sum, record) => sum + record.successes, 0);
  const figures = [
    ...(stats.gamesFinished
      ? [
          ["games", stats.gamesFinished],
          ["wins", stats.userWins],
        ]
      : []),
    ...(attempts
      ? [
          ["drills", attempts],
          ["rate", successRate(successes, attempts)],
          ["best", Math.max(...drills.map((record) => record.best))],
        ]
      : []),
    ...(stats.learningAttempts
      ? [
          ["lessons", stats.learningAttempts],
          ["goodLessons", stats.goodLearningChoices],
        ]
      : []),
  ];
  if (figures.length === 0) {
    return "";
  }

  return `
    <section class="pg-card pg-progress">
      <h3>${escapeHtml(t("pages.home.progress.title"))}</h3>
      <dl class="pg-figures">
        ${figures
          .map(
            ([key, value]) => `
              <div>
                <dt>${escapeHtml(t(`pages.home.progress.${key}`))}</dt>
                <dd>${escapeHtml(value)}</dd>
              </div>
            `
          )
          .join("")}
      </dl>
    </section>
  `;
}

function renderHomeMode() {
  const stats = sanitizeProgress(state.stats);
  return `
    <div class="pg-page pg-home">
      <header class="pg-hero">
        <h2>${escapeHtml(t("pages.home.title"))}</h2>
        <p>${escapeHtml(t("pages.home.intro"))}</p>
      </header>
      ${renderPlayCard()}
      ${renderTrainingCard(stats)}
      ${renderHomeProgress(stats)}
      <details class="pg-card pg-settings" data-details-key="home-settings">
        <summary>${escapeHtml(t("pages.home.settings.title"))}</summary>
        <div class="pg-settings-grid">${renderSettingsControls({ includeRestart: false, includePlayerCount: false })}</div>
      </details>
    </div>
  `;
}

// The very first game gets the beginner setup; it is a four player table.
function startHomeGame() {
  const mode = homeChoice.mode;
  if (mode === "guided" && state.settings.playerCount === 4 && state.stats.gamesFinished === 0) {
    startFirstGame();
    return;
  }
  const coachWanted = mode === "guided" && !coachAllowsHint() && !coachAllowsReview();
  startNewGameMode(mode);
  if (!coachWanted) {
    return;
  }
  // The setting changes with the new game: a cancelled confirmation leaves it alone.
  if (state.pendingConfirmation) {
    state.pendingConfirmation.params.enableCoach = true;
  } else {
    enableCoach();
  }
}

function enableCoach() {
  state.settings.coachMode = "full";
  saveProgress();
  render();
}

registerActions({
  "home-players": (element) => {
    setPlayerCount(Number(element.dataset.value));
    focusPageElement(`players-${element.dataset.value}`);
  },
  "home-mode": (element) => {
    if (!GAME_MODE_IDS.includes(element.dataset.value)) {
      return;
    }
    homeChoice.mode = element.dataset.value;
    render();
    focusPageElement(`mode-${homeChoice.mode}`);
  },
  "home-start": () => startHomeGame(),
  "new-game": (element) => startNewGameMode(element.dataset.mode),
});
