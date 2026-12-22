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

function renderLearningMode() {
  const scenario = SCENARIOS[state.learning.scenarioIndex];
  const game = createScenarioGame(state.learning.scenarioIndex);
  const selectedId = state.learning.selectedCardId;
  const analyses = state.learning.analyses;
  const selectedAnalysis = analyses.find((analysis) => analysis.card.id === selectedId) || analyses[0];
  const bestId = analyses[0]?.card.id;
  const legalCards = new Set(getLegalCards(game.players[0].hand, game.trick).map((card) => card.id));
  const inspectedLearningCardId = state.learning.inspectedIllegalCard?.cardId || null;

  return `
    <div class="workspace learn ${state.settings.sidePanelCollapsed ? "side-panel-collapsed" : ""}">
      <aside class="panel scenario-panel">
        <div class="panel-header">
          <div>
            <h2>Scénarios</h2>
            <p>Chaque situation isole une décision typique.</p>
          </div>
        </div>
        <div class="panel-body">
          <div class="scenario-list">
            ${SCENARIOS.map(
              (item, index) => `
                <button class="scenario-button ${index === state.learning.scenarioIndex ? "active" : ""}" data-action="switch-scenario" data-index="${index}">
                  <strong>${escapeHtml(item.title)}</strong>
                  <span>${escapeHtml(item.focus)} · ${escapeHtml(item.difficulty)}</span>
                </button>
              `
            ).join("")}
          </div>
        </div>
      </aside>

      <main class="table-zone learning-table">
        <section class="panel learning-brief">
          <div class="panel-header">
            <div>
              <h2>${escapeHtml(scenario.title)}</h2>
              <p>${escapeHtml(scenario.lesson)}</p>
              <div class="scenario-meta">
                <span class="pill gold">${escapeHtml(scenario.focus)}</span>
                <span class="pill">${escapeHtml(scenario.difficulty)}</span>
              </div>
            </div>
            <button class="primary-button" data-action="reveal-best">Voir le meilleur choix</button>
          </div>
        </section>
        <section class="hand-panel panel action-panel">
          <div class="panel-body">
            <div class="hand-header">
              <div>
                <h2>Vos options</h2>
                <p>Cliquez une carte pour comparer sa pertinence avec les simulations.</p>
              </div>
            </div>
            ${renderIllegalInspection({ inspectedIllegalCard: state.learning.inspectedIllegalCard })}
            <div class="hand">
              ${game.players[0].hand
                .map((card) =>
                  renderCardButton(card, {
                    selected: selectedId === card.id,
                    legal: legalCards.has(card.id),
                    disabled: false,
                    best: state.learning.analyses.length > 0 && bestId === card.id,
                    inspected: inspectedLearningCardId === card.id,
                    action: "select-learning-card",
                    title: legalCards.has(card.id) ? cardName(card) : illegalReason(card, game.players[0].hand, game.trick),
                  })
                )
                .join("")}
            </div>
          </div>
        </section>
        ${
          analyses.length > 0
            ? `<div class="learning-result-panel">${renderAnalysisPanel(
                analyses,
                selectedAnalysis?.card.id,
                "Simulation du choix",
                "learn"
              )}</div>`
            : ""
        }
        ${renderFelt(game, scenario.goal)}
      </main>

      <aside class="side-stack learning-side-panel ${state.settings.sidePanelCollapsed ? "collapsed" : ""}" aria-label="Panneau d'apprentissage">
        ${renderSidePanelHeader(state.settings.sidePanelCollapsed)}
        ${
          state.settings.sidePanelCollapsed
            ? ""
            : `<section class="side-panel-content">
                ${
                  analyses.length > 0
                    ? ""
                    : renderLearningPromptPanel(scenario)
                }
                <section class="panel">
                  <div class="panel-header">
                    <div>
                      <h3>Objectif tactique</h3>
                      <p>${escapeHtml(scenario.goal)}</p>
                    </div>
                  </div>
                  <div class="panel-body">
                    <ul class="reason-list">
                      <li>Le score combine légalité, probabilité de prendre le pli et valeur des points sauvés.</li>
                      <li>Les simulations rejouent la fin du pli avec des adversaires légèrement variables.</li>
                      <li>Le but n'est pas de mémoriser une carte, mais d'apprendre le raisonnement.</li>
                    </ul>
                  </div>
                </section>
              </section>`
        }
      </aside>
    </div>
  `;
}

function renderLearningPromptPanel(scenario) {
  return `
    <section class="panel">
      <div class="panel-header">
        <div>
          <h3>À vous d'abord</h3>
          <p>Choisissez une carte ou révélez le meilleur choix pour lancer l'analyse.</p>
        </div>
      </div>
      <div class="panel-body">
        <div class="hint-card">
          <h4>${escapeHtml(scenario.focus)}</h4>
          <p>${escapeHtml(scenario.goal)}</p>
        </div>
        <ul class="reason-list">
          <li>Les cartes grisées sont interdites par la règle de fourniture ou de surcoupe.</li>
          <li>Après votre choix, le coach compare les cartes légalement jouables.</li>
          <li>Les scénarios gardent les mains adverses fixes pour expliquer une position précise.</li>
        </ul>
      </div>
    </section>
  `;
}

function coachAdvice(selected, best) {
  const gap = best.score - selected.score;
  const selectedTeamWinRate = selected.teamWinRate ?? selected.winRate;
  const bestTeamSwing = best.averageTeamSwing ?? best.averageSwing;
  const selectedTeamSwing = selected.averageTeamSwing ?? selected.averageSwing;
  if (gap <= 6) {
    if (selected.card.bout) {
      return "Votre choix engage un bout, mais la simulation estime que la situation le justifie. Gardez ce réflexe: un bout se joue surtout quand il est protégé ou quand le pli vaut vraiment le risque.";
    }
    if (selectedTeamWinRate >= 0.65 && selected.winRate < 0.45) {
      return "Votre carte ne prend pas forcément elle-même, mais elle aide votre camp à garder le pli. C'est souvent le bon réflexe en défense quand un allié tient déjà.";
    }
    if (selected.winRate >= 0.65) {
      return "Votre carte prend souvent le pli. Le bon point est que vous gardez l'initiative sans donner trop de points.";
    }
    return "Votre choix est proche du meilleur coup. Il respecte la contrainte du pli et ne crée pas de grosse perte immédiate.";
  }

  if (selected.card.points >= 3.5 && selectedTeamWinRate < 0.45) {
    return `Le risque principal est de donner une tête sans contrôle du pli. ${cardName(best.card)} était préféré car il protégeait mieux les points ou reprenait plus souvent la main.`;
  }

  if (selected.card.bout && selectedTeamWinRate < 0.65) {
    return `Le risque principal est d'exposer un bout. ${cardName(best.card)} permettait de garder cette ressource pour un pli plus sûr.`;
  }

  if (bestTeamSwing > selectedTeamSwing + 2) {
    return `${cardName(best.card)} simulait un meilleur gain de points sur le pli. Votre carte est jouable, mais elle laisse plus souvent l'adversaire ramasser la valeur déjà posée.`;
  }

  return `${cardName(best.card)} était mieux noté surtout pour le contrôle du pli. Essayez de penser à deux choses: qui prend la main maintenant, et quelle ressource vous gardez pour le pli suivant.`;
}

function renderAnalysisPanel(analyses, selectedId, title, context) {
  if (!analyses || analyses.length === 0) {
    return "";
  }

  const selected = analyses.find((analysis) => analysis.card.id === selectedId) || analyses[0];
  const best = analyses[0];
  const selectedIsBest = selected.card.id === best.card.id;
  const comparisonText = selectedIsBest
    ? "C'est le meilleur choix simulé dans cette position."
    : `${cardName(best.card)} est mieux évaluée (${best.score} contre ${selected.score}).`;
  const candidateAction = context === "game" ? "select-game-hint" : "inspect-learning-card";
  const advice = coachAdvice(selected, best);
  const selectedTeamWinRate = selected.teamWinRate ?? selected.winRate;
  const selectedTeamSwing = selected.averageTeamSwing ?? selected.averageSwing;

  return `
    <section class="panel">
      <div class="panel-header">
        <div>
          <h3>${escapeHtml(title)}</h3>
          <p>${escapeHtml(selected.headline)}</p>
        </div>
      </div>
      <div class="panel-body">
        <div class="analysis-summary">
          <div class="analysis-card primary-analysis">
            <span>${context === "learn" ? "Votre choix" : "Carte inspectée"}</span>
            <strong>${escapeHtml(cardName(selected.card))}</strong>
            <p>${escapeHtml(selected.headline)}</p>
          </div>
          <div class="analysis-card ${selectedIsBest ? "success-analysis" : ""}">
            <span>${selectedIsBest ? "Verdict" : "Meilleur choix"}</span>
            <strong>${escapeHtml(selectedIsBest ? "Optimal" : cardName(best.card))}</strong>
            <p>${escapeHtml(comparisonText)}</p>
          </div>
        </div>

        <div class="hint-card best-hint analysis-verdict">
          <div class="verdict-line">
            <strong>Pertinence ${selected.score}/100</strong>
            <span>${formatPoints(selectedTeamSwing)} pts camp · ${Math.round(selectedTeamWinRate * 100)}% camp · ${Math.round(selected.winRate * 100)}% carte</span>
          </div>
          <div class="meter" aria-label="Pertinence ${selected.score}">
            <span style="--value: ${selected.score}%"></span>
          </div>
        </div>

        <div class="reason-block">
          <h4>Pourquoi</h4>
          <ul class="reason-list">
            ${selected.reasons.map((reason) => `<li>${escapeHtml(reason)}</li>`).join("")}
          </ul>
        </div>

        <div class="hint-card coach-advice">
          <h4>Conseil du coach</h4>
          <p>${escapeHtml(advice)}</p>
        </div>

        <details class="candidate-details">
          <summary>Comparer les coups simulés</summary>
          <div class="analysis-list">
            ${analyses
              .slice(0, 7)
              .map(
                (analysis) => `
                <button class="candidate-row ${analysis.card.id === selected.card.id ? "active" : ""}" data-action="${candidateAction}" data-card-id="${analysis.card.id}">
                  <span class="candidate-rank">${escapeHtml(cardShort(analysis.card))}</span>
                  <span>
                    ${escapeHtml(analysis.headline)}
                    <small>${Math.round((analysis.teamWinRate ?? analysis.winRate) * 100)}% camp · ${Math.round(analysis.winRate * 100)}% carte · ${formatPoints(analysis.averageTeamSwing ?? analysis.averageSwing)} pts</small>
                  </span>
                  <span class="score-badge">${analysis.score}</span>
                </button>
              `
              )
              .join("")}
          </div>
        </details>
      </div>
    </section>
  `;
}

registerActions({
  "select-learning-card": (element) => selectLearningCard(element.dataset.cardId),
  "inspect-learning-card": (element) => selectLearningCard(element.dataset.cardId, false),
  "reveal-best": () => revealBestLearningCard(),
  "switch-scenario": (element) => switchScenario(Number(element.dataset.index)),
});
