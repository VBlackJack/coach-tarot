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
  return `
    <div class="side-stack">
      <section class="panel">
        <div class="panel-header">
          <div>
            <h2>Stratégies à travailler</h2>
            <p>Choisissez une situation typique, jouez l'exercice lié, puis revenez ici pour consolider le raisonnement.</p>
          </div>
        </div>
      </section>
      <section class="lesson-grid">
        ${STRATEGY_LESSONS.map(
          (lesson) => `
            <article class="lesson-card">
              <h3>${escapeHtml(lesson.title)}</h3>
              <p>${escapeHtml(lesson.text)}</p>
              <button class="ghost-button" data-action="lesson-scenario" data-index="${lesson.scenario}">Ouvrir un exercice</button>
            </article>
          `
        ).join("")}
      </section>
      <section class="panel">
        <div class="panel-header">
          <div>
            <h2>Axes d'entraînement</h2>
            <p>Travaillez une habitude à la fois pendant vos prochaines donnes guidées.</p>
          </div>
        </div>
        <div class="panel-body">
          <ul class="reason-list">
            <li>Avant d'enchérir: compter les bouts, les atouts et les longues utiles.</li>
            <li>Pendant l'écart: retirer les pertes évidentes sans exposer les rois ni les bouts.</li>
            <li>En défense: protéger les points quand un partenaire tient déjà le pli.</li>
            <li>Après la donne: relire les plis où le coach détecte le plus gros écart.</li>
          </ul>
        </div>
      </section>
    </div>
  `;
}

registerActions({
  "lesson-scenario": (element) => useLessonScenario(Number(element.dataset.index)),
});
