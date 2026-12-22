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

function renderStrategyMode() {
  const groups = [
    { camp: "taker", title: t("pages.strategy.attack") },
    { camp: "defense", title: t("pages.strategy.defense") },
  ];
  return `
    <div class="pg-page pg-strategy">
      <header class="pg-hero">
        <h2>${escapeHtml(t("pages.strategy.title"))}</h2>
        <p>${escapeHtml(t("pages.strategy.text"))}</p>
      </header>
      ${groups
        .map(
          (group) => `
            <section class="pg-group">
              <h3>${escapeHtml(group.title)}</h3>
              <div class="pg-grid">
                ${STRATEGY_LESSONS.filter((lesson) => lesson.camp === group.camp)
                  .map(
                    (lesson) => `
                      <article class="pg-card">
                        <h4>${escapeHtml(lesson.title)}</h4>
                        <p>${escapeHtml(lesson.text)}</p>
                        <button type="button" class="ghost-button" data-action="lesson-scenario" data-index="${escapeHtml(lesson.scenario)}">${escapeHtml(t("pages.strategy.open"))}</button>
                      </article>
                    `
                  )
                  .join("")}
              </div>
            </section>
          `
        )
        .join("")}
      <section class="pg-card">
        <h3>${escapeHtml(t("pages.strategy.habits.title"))}</h3>
        <ul class="pg-list">
          ${["bid", "discard", "defend", "review"]
            .map((key) => `<li>${escapeHtml(t(`pages.strategy.habits.${key}`))}</li>`)
            .join("")}
        </ul>
      </section>
    </div>
  `;
}

registerActions({
  "lesson-scenario": (element) => {
    showTraining("lessons");
    useLessonScenario(Number(element.dataset.index));
  },
  "open-strategy": () => setMode("strategy"),
});
