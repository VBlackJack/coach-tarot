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

function isResumableGame(game) {
  return Boolean(game && !FINISHED_PHASES.includes(game.phase));
}

function gamePhaseLabel(game) {
  if (!game) {
    return "Aucune donne";
  }
  if (game.phase === "bidding") {
    return "Enchères";
  }
  if (game.phase === "call") {
    return t("game.ui.callTitle");
  }
  if (game.phase === "dog" || game.phase === "reveal") {
    return "Chien";
  }
  if (game.phase === "discard") {
    return "Écart";
  }
  if (game.phase === "playing") {
    return `Pli ${Math.min(game.trickNumber, game.totalTricks || 18)} / ${game.totalTricks || 18}`;
  }
  if (game.phase === "ended") {
    return "Terminée";
  }
  return "Donne passée";
}

function gameResumeText(game) {
  if (!game) {
    return "";
  }

  const contract = game.contract?.name || "contrat à déterminer";
  const playerCount = `${game.playerCount} joueurs`;
  if (game.phase === "bidding") {
    const bidderText = game.bidding.currentPlayer === 0 ? "à vous de parler" : `${playerName(game, game.bidding.currentPlayer)} doit parler`;
    return `${playerCount} · ${gamePhaseLabel(game)} · ${bidderText}`;
  }
  if (game.phase === "playing") {
    return `${playerCount} · ${gamePhaseLabel(game)} · ${contract}`;
  }
  return `${playerCount} · ${gamePhaseLabel(game)} · ${contract}`;
}

function homeRecommendation(stats) {
  if (stats.learningAttempts < 3) {
    return {
      title: "Prochaine étape: apprendre les cartes jouables",
      text: "Commencez par quelques scénarios courts avant une donne complète.",
      action: "Faire un exercice",
      actionType: "set-mode",
      mode: "learn",
    };
  }
  if (stats.gamesFinished === 0) {
    return {
      title: "Prochaine étape: première partie guidée",
      text: "Le coach vous accompagne sur les enchères, le chien, l'écart et les premiers plis.",
      action: "Première partie",
      actionType: "first-game",
      mode: "guided",
    };
  }
  if (stats.cumulativeCoachGap > 80) {
    return {
      title: "Prochaine étape: revoir les choix coûteux",
      text: "Vos derniers écarts avec le coach indiquent que le replay et les analyses seront utiles.",
      action: "Continuer guidé",
      actionType: "set-mode",
      mode: "guided",
    };
  }
  return {
    title: "Prochaine étape: consolider en partie libre",
    text: "Vous avez les bases. Jouez une donne contre l'ordinateur et gardez l'analyse après coup.",
    action: "Jouer libre",
    actionType: "set-mode",
    mode: "versus",
  };
}

function renderHomeMode() {
  const stats = sanitizeProgress(state.stats);
  const recommendation = homeRecommendation(stats);
  const resumableGames = ["guided", "versus"]
    .map((mode) => ({ mode, game: state.games[mode] }))
    .filter((entry) => isResumableGame(entry.game));
  const quickModes = [
    {
      id: "learn",
      title: "Apprendre une règle",
      text: "Scénarios courts, cartes jouables et comparaison immédiate avec le coach.",
      action: "Commencer",
      actionType: "set-mode",
    },
    {
      id: "guided",
      title: "Jouer une donne guidée",
      text: "Enchères, chien, écart et conseils pendant une partie complète.",
      action: isResumableGame(state.games.guided) ? "Continuer" : "Nouvelle donne",
      actionType: isResumableGame(state.games.guided) ? "set-mode" : "new-game",
    },
    {
      id: "versus",
      title: "Affronter l'ordinateur",
      text: "Partie libre contre des adversaires paramétrés, analyse après coup et score local.",
      action: isResumableGame(state.games.versus) ? "Continuer" : "Nouvelle donne",
      actionType: isResumableGame(state.games.versus) ? "set-mode" : "new-game",
    },
    {
      id: "strategy",
      title: "Réviser la stratégie",
      text: "Feuille de route pour enchérir, défendre, attaquer et protéger les bouts.",
      action: "Explorer",
      actionType: "set-mode",
    },
  ];
  const settingsPanel = `
    <section class="panel home-settings-panel">
      <div class="panel-header">
        <div>
          <h2>Préférences de table</h2>
          <p>Ces réglages s'appliqueront aux prochaines donnes.</p>
        </div>
      </div>
      <div class="panel-body">
        <div class="top-actions side-settings-controls home-settings-grid">${renderSettingsControls({ includeRestart: false })}</div>
      </div>
    </section>
  `;

  return `
    <div class="home-workspace">
      <section class="home-hero panel">
        <div class="home-copy">
          <span class="pill gold">Tableau de bord</span>
          <h2>Choisissez votre prochaine donne</h2>
          <p>Accédez vite aux exercices, aux parties guidées et aux analyses sans traverser l'interface de jeu.</p>
        </div>
        <div class="home-stats">
          <div class="stat"><strong>${stats.learningAttempts}</strong><span>Choix analysés</span></div>
          <div class="stat"><strong>${stats.gamesFinished}</strong><span>Parties finies</span></div>
          <div class="stat"><strong>${stats.userWins}</strong><span>Victoires joueur</span></div>
        </div>
      </section>
      <section class="home-next-step panel">
        <div>
          <span class="pill gold">Recommandé</span>
          <h2>${escapeHtml(recommendation.title)}</h2>
          <p>${escapeHtml(recommendation.text)}</p>
        </div>
        <button class="primary-button" data-action="${escapeHtml(recommendation.actionType)}" data-mode="${escapeHtml(recommendation.mode)}">${escapeHtml(recommendation.action)}</button>
      </section>
      ${settingsPanel}
      ${
        resumableGames.length > 0
          ? `<section class="resume-panel panel" aria-label="Donnes en cours">
              <div class="panel-header">
                <div>
                  <h2>Continuer la donne</h2>
                  <p>Reprenez exactement là où la table s'est arrêtée.</p>
                </div>
              </div>
              <div class="panel-body resume-grid">
                ${resumableGames
                  .map(
                    ({ mode, game }) => `
                      <article class="resume-card">
                        <div>
                          <strong>${escapeHtml(mode === "guided" ? "Partie guidée" : "Contre ordinateur")}</strong>
                          <span>${escapeHtml(gameResumeText(game))}</span>
                        </div>
                        <div class="resume-actions">
                          <button class="primary-button" data-action="set-mode" data-mode="${escapeHtml(mode)}">Continuer</button>
                          <button class="ghost-button" data-action="new-game" data-mode="${escapeHtml(mode)}">Nouvelle donne</button>
                        </div>
                      </article>
                    `
                  )
                  .join("")}
              </div>
            </section>`
          : ""
      }
      <section class="home-actions" aria-label="Entrées principales">
        ${quickModes
          .map(
            (mode) => `
              <article class="lesson-card home-card">
                <h3>${escapeHtml(mode.title)}</h3>
                <p>${escapeHtml(mode.text)}</p>
                <div class="home-card-actions">
                  <button class="primary-button" data-action="${escapeHtml(mode.actionType)}" data-mode="${escapeHtml(mode.id)}">${escapeHtml(mode.action)}</button>
                  ${
                    mode.actionType !== "first-game" &&
                    (mode.id === "guided" || mode.id === "versus") &&
                    isResumableGame(state.games[mode.id])
                      ? `<button class="ghost-button" data-action="new-game" data-mode="${escapeHtml(mode.id)}">Nouvelle donne</button>`
                      : ""
                  }
                </div>
              </article>
            `
          )
          .join("")}
      </section>
    </div>
  `;
}

registerActions({
  "first-game": () => startFirstGame(),
  "new-game": (element) => startNewGameMode(element.dataset.mode),
});
