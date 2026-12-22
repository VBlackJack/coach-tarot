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

function gameNeedsActionPanel(game) {
  if (!game || game.phase === "ended" || game.phase === "passedOut") {
    return false;
  }
  if (game.phase === "bidding") {
    return game.bidding.currentPlayer === 0;
  }
  if (game.phase === "playing" && game.trickNumber === 1 && game.trick.length === 0) {
    return Boolean(detectHandfuls([game.players[0]], game.playerCount)[0] && !game.players[0].announcedHandful);
  }
  return false;
}

function renderGameStatusPanel(game, isGuided, target, contractName, bouts) {
  return `
    <section class="panel">
      <div class="panel-header">
        <div>
          <h2>${isGuided ? "Coach de partie" : "Partie contre ordinateur"}</h2>
          <p>${isGuided ? "Le coach compare votre coup avec les simulations." : "Mode libre avec aide, indice et analyse automatique de vos coups."}</p>
        </div>
        <span class="pill mode-pill">${isGuided ? "Guidé" : "Libre"}</span>
      </div>
      <div class="panel-body">
        <div class="stat-grid">
          <div class="stat"><strong>${formatPoints(teamPoints(game, "taker"))}</strong><span>Points preneur</span></div>
          <div class="stat"><strong>${formatPoints(target)}</strong><span>Objectif actuel</span></div>
          <div class="stat"><strong>${bouts}</strong><span>Bouts preneur</span></div>
          <div class="stat"><strong>${escapeHtml(contractName)}</strong><span>Contrat</span></div>
        </div>
        ${
          game.feedback
            ? `<div class="hint-card best-hint feedback-card"><h3>Retour</h3><p>${escapeHtml(game.feedback)}</p></div>`
            : ""
        }
      </div>
    </section>
  `;
}

function replayStepExplanation(game, review, step) {
  const visibleCards = review.cards.slice(0, step);
  const lastEntry = visibleCards[visibleCards.length - 1];
  const currentWinner = getWinningEntry(visibleCards);
  if (!lastEntry || !currentWinner) {
    return "Aucune carte visible dans ce replay.";
  }
  if (step < review.cards.length) {
    return `${playerName(game, lastEntry.player)} joue ${cardName(lastEntry.card)}. À ce moment, ${playerName(
      game,
      currentWinner.player
    )} tient provisoirement le pli avec ${cardName(currentWinner.card)}.`;
  }
  return review.explanation || explainTrickWinner(review.cards, review.winner, game);
}

function renderPreviousTrickPanel(game) {
  const reviews = game.trickReviews || [];
  const { review, index } = activeReplayReview(game);
  if (!review) {
    return renderDetailsPanel(
      "Replay de pli",
      "Aucun pli terminé pour le moment.",
      `<div class="hint-card"><p>Le replay carte par carte apparaîtra ici après le premier pli terminé.</p></div>`,
      true,
      "previous-trick-panel"
    );
  }

  const step = activeReplayStep(game, review);
  const stepExplanation = replayStepExplanation(game, review, step);
  const body = `
    <div class="previous-trick">
      <div class="replay-toolbar">
        <button class="ghost-button" data-action="replay-older" ${index >= reviews.length - 1 ? "disabled" : ""}>Pli précédent</button>
        <span>Pli ${review.trickNumber} · carte ${step}/${review.cards.length}</span>
        <button class="ghost-button" data-action="replay-newer" ${index <= 0 ? "disabled" : ""}>Pli suivant</button>
      </div>
      <div class="review-card-row">
        ${review.cards
          .map((entry, cardIndex) => {
            const visible = cardIndex < step;
            return `
              <div class="review-card-item ${entry.player === review.winner ? "winner" : ""} ${visible ? "" : "pending"}">
                <span>${escapeHtml(playerName(game, entry.player))}</span>
                ${visible ? renderMiniCard(entry.card) : `<div class="empty-slot"></div>`}
                <small>${cardIndex + 1}</small>
              </div>
            `;
          })
          .join("")}
      </div>
      <div class="replay-toolbar replay-stepper">
        <button class="ghost-button" data-action="replay-prev-card" ${step <= 1 ? "disabled" : ""}>Carte précédente</button>
        <button class="ghost-button" data-action="replay-next-card" ${step >= review.cards.length ? "disabled" : ""}>Carte suivante</button>
      </div>
      <div class="hint-card best-hint">
        <h3>${escapeHtml(step >= review.cards.length ? `${playerName(game, review.winner)} remporte le pli` : "Lecture provisoire")}</h3>
        <p>${escapeHtml(stepExplanation)}</p>
      </div>
      ${review.userReview ? renderChoiceReviewItem(review) : ""}
    </div>
  `;
  return renderDetailsPanel(
    "Replay de pli",
    `${reviews.length} pli(s) revu(s), ${formatPoints(review.trickPoints || 0)} point(s) sur celui-ci.`,
    body,
    true,
    "previous-trick-panel"
  );
}

function renderScoreTab(game, isGuided, target, contractName, bouts) {
  const takerTeam = game.players.filter((player) => player.team === "taker").map((player) => player.name).join(", ") || "-";
  const defenseTeam = game.players.filter((player) => player.team === "defense").map((player) => player.name).join(", ") || "-";
  const final = game.finalScore;
  const finalTakerPointText = final ? formatScoredPoints(final.takerPoints, final.scoredTakerPoints ?? final.takerPoints) : "";
  const userScore = final ? playerFinalScore(game, 0) : 0;
  const topTricks = [...(game.trickReviews || [])]
    .sort((a, b) => (b.trickPoints || 0) - (a.trickPoints || 0))
    .slice(0, 3);

  return `
    ${renderGameStatusPanel(game, isGuided, target, contractName, bouts)}
    <section class="panel">
      <div class="panel-header">
        <div>
          <h3>Lecture du score</h3>
          <p>Objectif, équipes et plis qui ont pesé dans la donne.</p>
        </div>
      </div>
      <div class="panel-body">
        <div class="team-summary">
          <span><strong>Preneur</strong>${escapeHtml(takerTeam)}</span>
          <span><strong>Défense</strong>${escapeHtml(defenseTeam)}</span>
        </div>
        <div class="player-score-list">
          ${game.players
            .map(
              (player, index) => `
                <div class="player-score-row team-${escapeHtml(player.team)} ${index === game.taker ? "taker-row" : ""}">
                  <strong>${escapeHtml(player.name)}</strong>
                  <span>${escapeHtml(roleLabel(game, index))}</span>
                  <span>${player.tricks} pli(s)</span>
                  <span>${formatPoints(player.points)} pts</span>
                </div>
              `
            )
            .join("")}
        </div>
        ${
          final
            ? `<div class="hint-card best-hint score-breakdown">
                <h3>${final.success ? "Contrat gagné" : "Contrat chuté"}</h3>
                <p>Le preneur termine à ${escapeHtml(finalTakerPointText)} / ${formatPoints(final.target)}, soit ${escapeHtml(formatSignedPoints(final.delta))} point(s) par rapport à l'objectif. Votre marque: ${escapeHtml(formatSignedPoints(userScore))}.</p>
              </div>`
            : `<div class="hint-card score-breakdown">
                <h3>Score provisoire</h3>
                <p>Le preneur vise ${formatPoints(target)} point(s). Les bouts déjà gagnés peuvent encore faire baisser ou monter cet objectif.</p>
              </div>`
        }
        <div class="final-section">
          <h3>Plis les plus lourds</h3>
          ${
            topTricks.length === 0
              ? `<p>Aucun pli terminé pour le moment.</p>`
              : `<div class="log-list">${topTricks
                  .map(
                    (review) =>
                      `<div class="log-entry"><strong>Pli ${review.trickNumber}: ${formatPoints(review.trickPoints || 0)} pts</strong><br>${escapeHtml(review.explanation || "")}</div>`
                  )
                  .join("")}</div>`
          }
        </div>
      </div>
    </section>
  `;
}

function renderDiscardCoachPanel(game) {
  const requiredDiscard = game.dogSize || 6;
  const suggestion = suggestedDiscardCards(game);
  const summary = suggestion.length
    ? suggestion.map(cardShort).join(", ")
    : "Aucune suggestion disponible pour le moment.";

  return `
    <section class="panel discard-coach-panel">
      <div class="panel-header">
        <div>
          <h3>Coach d'écart</h3>
          <p>${escapeHtml(requiredDiscard)} cartes à sortir avant de jouer.</p>
        </div>
        <span class="pill gold">${escapeHtml(game.selectedDiscard.length)} / ${escapeHtml(requiredDiscard)}</span>
      </div>
      <div class="panel-body">
        <p class="panel-copy">Suggestion: ${escapeHtml(summary)}</p>
        <div class="dog-cards discard-suggestion-cards" aria-label="Cartes conseillées pour l'écart">
          ${suggestion.map((card) => renderMiniCard(card)).join("")}
        </div>
        <button class="primary-button" data-action="apply-discard-suggestion">Appliquer la suggestion</button>
        <ul class="reason-list">
          <li>Priorité aux petites cartes et aux couleurs courtes.</li>
          <li>Les bouts et les rois restent protégés sauf absence d'autre choix.</li>
          <li>Les cartes validées iront au pli du preneur pour le comptage final.</li>
        </ul>
      </div>
    </section>
  `;
}

function renderBiddingCoachPanel(game) {
  const isUserTurn = game.bidding.currentPlayer === 0;
  const advice = biddingAdvice(game, 0);
  const recommendation = advice.recommended === PASS_BID ? "Passe" : CONTRACTS[advice.recommended].name;
  const desired = advice.desired === PASS_BID ? "Passe" : CONTRACTS[advice.desired].name;
  const highestBid = game.bidding.highestContractId
    ? `${playerName(game, game.bidding.highestBidder)} tient ${CONTRACTS[game.bidding.highestContractId].name}`
    : "Aucune enchère pour le moment";
  const availableText = advice.options.length
    ? advice.options.map((contractId) => CONTRACTS[contractId].name).join(", ")
    : "Aucune montée disponible";

  return `
    <section class="panel bidding-coach-panel">
      <div class="panel-header">
        <div>
          <h3>Avis d'enchère</h3>
          <p>${escapeHtml(isUserTurn ? "Le coach évalue votre main avant l'annonce." : "Le coach prépare votre prochaine décision.")}</p>
        </div>
        <span class="pill gold">${escapeHtml(Math.round(advice.strength))}</span>
      </div>
      <div class="panel-body">
        <div class="bidding-advice-card">
          <span>Recommandation</span>
          <strong>${escapeHtml(recommendation)}</strong>
          <p>Lecture brute: ${escapeHtml(desired)}. ${escapeHtml(highestBid)}.</p>
          ${
            isUserTurn
              ? `<button class="primary-button" data-action="place-bid" data-contract="${escapeHtml(advice.recommended)}">Choisir ${escapeHtml(recommendation)}</button>`
              : ""
          }
        </div>
        <div class="stat-grid bidding-advice-stats">
          <div class="stat"><strong>${advice.stats.trumps}</strong><span>Atouts</span></div>
          <div class="stat"><strong>${advice.stats.bouts}</strong><span>Bouts</span></div>
          <div class="stat"><strong>${advice.stats.highTrumps}</strong><span>Gros atouts</span></div>
          <div class="stat"><strong>${advice.stats.kings}</strong><span>Rois</span></div>
        </div>
        <p class="panel-copy">Enchères possibles: ${escapeHtml(availableText)}.</p>
        <ul class="reason-list">
          ${advice.reasons.map((reason) => `<li>${escapeHtml(reason)}</li>`).join("")}
        </ul>
      </div>
    </section>
  `;
}

function renderCoachTab(game, isGuided, hint) {
  if (game.phase === "bidding") {
    return `
      ${renderBiddingCoachPanel(game)}
      ${renderPreviousTrickPanel(game)}
    `;
  }

  if (game.phase === "discard" && game.taker === 0) {
    return `
      ${renderDiscardCoachPanel(game)}
      ${renderPreviousTrickPanel(game)}
    `;
  }

  return `
    ${
      hint
        ? renderAnalysisPanel(game.hint, game.hintSelectedId || hint.card.id, game.hintTitle || "Meilleur coup simulé", "game")
        : renderCoachHelpPanel(game, isGuided)
    }
    ${renderPreviousTrickPanel(game)}
  `;
}

function renderHistoryTab(game) {
  return `
    ${renderCardMemoryPanel(game)}
    ${renderTrickReviewPanel(game)}
    ${renderPlayedCardsPanel(game)}
    ${renderLogPanel(game)}
    ${renderProgressPanel()}
  `;
}

function sidePanelShortLabel(panel) {
  return {
    actions: "Act.",
    coach: "Coach",
    score: "Score",
    history: "Hist.",
    settings: "Régl.",
  }[panel.id] || panel.label;
}

function renderSidePanelHeader(collapsed) {
  return `
    <div class="side-panel-header">
      <span>${collapsed ? "Menu" : "Panneau"}</span>
      <button class="icon-button side-panel-toggle" data-action="toggle-side-panel" aria-label="${collapsed ? "Ouvrir le panneau droit" : "Réduire le panneau droit"}" aria-expanded="${collapsed ? "false" : "true"}" title="${collapsed ? "Ouvrir le panneau droit" : "Réduire le panneau droit"}">
        ${collapsed ? "<" : ">"}
      </button>
    </div>
  `;
}

function renderSidePanelTabs(panels, activePanel, collapsed = false) {
  return `
    <div class="side-panel-tabs" role="tablist" aria-label="Menu de partie">
      ${panels
        .map(
          (panel) => `
            <button class="side-panel-tab ${activePanel === panel.id ? "active" : ""}" data-action="set-side-panel" data-panel="${escapeHtml(panel.id)}" role="tab" aria-label="${escapeHtml(panel.label)}" title="${escapeHtml(panel.label)}" aria-selected="${activePanel === panel.id ? "true" : "false"}">
              ${escapeHtml(collapsed ? sidePanelShortLabel(panel) : panel.label)}
            </button>
          `
        )
        .join("")}
    </div>
  `;
}

function activeSidePanel(panels, game = null) {
  const available = new Set(panels.map((panel) => panel.id));
  if (available.has(state.settings.sidePanel)) {
    return state.settings.sidePanel;
  }
  return panels[0]?.id || "coach";
}

function renderQuickActionsPanel(game) {
  const isUserBidding = game.phase === "bidding" && game.bidding.currentPlayer === 0;
  const canAskHint =
    coachAllowsHint() &&
    game.phase === "playing" &&
    game.currentPlayer === 0 &&
    !game.trickComplete &&
    !state.animating;

  return `
    <section class="panel quick-actions-panel">
      <div class="panel-header">
        <div>
          <h2>Actions rapides</h2>
          <p>Commandes utiles pendant la donne.</p>
        </div>
      </div>
      <div class="panel-body">
        <div class="quick-action-grid">
          <button class="primary-button" data-action="restart">Redistribuer</button>
          <button class="ghost-button" data-action="set-side-panel" data-panel="coach">${isUserBidding ? "Avis d'enchère" : "Voir le coach"}</button>
          ${
            canAskHint
              ? `<button class="ghost-button" data-action="hint">Indice</button>`
              : ""
          }
        </div>
      </div>
    </section>
  `;
}

function renderGameSidebar(game, isGuided, hint, target, contractName, bouts, phasePanel = "") {
  const actionsBody = `${phasePanel || ""}${renderQuickActionsPanel(game)}`;
  const panels = [
    { id: "actions", label: "Actions", body: actionsBody },
    { id: "coach", label: "Coach", body: renderCoachTab(game, isGuided, hint) },
    { id: "score", label: "Score", body: renderScoreTab(game, isGuided, target, contractName, bouts) },
    { id: "history", label: "Historique", body: renderHistoryTab(game) },
    {
      id: "settings",
      label: "Réglages",
      body: `<div class="top-actions side-settings-controls">${renderSettingsControls()}</div>`,
    },
  ];
  const activePanel = activeSidePanel(panels, game);
  const activeBody = panels.find((panel) => panel.id === activePanel)?.body || panels[0]?.body || "";
  const collapsed = state.settings.sidePanelCollapsed;

  return `
    <aside class="side-stack game-side-panel ${collapsed ? "collapsed" : ""}" aria-label="Panneau de partie">
      ${renderSidePanelHeader(collapsed)}
      ${renderSidePanelTabs(panels, activePanel, collapsed)}
      ${
        collapsed
          ? ""
          : `<section class="side-panel-content" role="tabpanel">
              ${activeBody}
            </section>`
      }
    </aside>
  `;
}

function renderRulesPanel() {
  const body = `
    <ul class="reason-list">
      <li>Fournissez la couleur demandée si vous le pouvez.</li>
      <li>Sans la couleur, coupez avec un atout si vous en avez.</li>
      <li>À l'atout, montez si vous pouvez battre le meilleur atout déjà joué.</li>
      <li>L'Excuse reste au camp qui la joue et déclenche une compensation de 0,5 point.</li>
    </ul>
  `;
  return renderDetailsPanel(
    "Rappels rapides",
    "La donne inclut contrat, chien, écart, preneur et défense.",
    body,
    true,
    "rules-panel"
  );
}

function renderCoachHelpPanel(game, isGuided) {
  const mode = coachMode();
  const canAskHint = coachAllowsHint() && game.phase === "playing" && game.currentPlayer === 0 && !game.trickComplete;
  const latestReview = coachAllowsReview() ? (game.trickReviews || []).find((review) => review.userReview) : null;
  const modeText = {
    none: "Le coach est désactivé pour cette partie. Vous pouvez le réactiver dans la barre du haut.",
    hint: "Le coach donne une aide avant de jouer, puis vous laisse analyser seul vos coups.",
    review: "Le coach ne donne pas d'indice avant le coup, mais explique vos décisions après coup.",
    full: "Le coach peut proposer un indice avant le coup et analyse automatiquement vos cartes après coup.",
  }[mode];
  const body = `
    <div class="coach-help">
      <div class="hint-card best-hint">
        <h3>${isGuided ? "Coach actif" : "Aide contre ordinateur"}</h3>
        <p>${escapeHtml(modeText)}</p>
        ${
          canAskHint
            ? `<button class="ghost-button coach-hint-button" data-action="hint">Analyser ma main</button>`
            : ""
        }
      </div>
      ${
        latestReview
          ? `<div class="coach-latest">${renderChoiceReviewItem(latestReview)}</div>`
          : `<ul class="reason-list">
              <li>Le score 0-100 mesure la pertinence estimée dans la position.</li>
              <li>Le pourcentage indique la chance de remporter le pli avec cette carte.</li>
              <li>Les raisons expliquent fourniture, coupe, protection des bouts et points donnés.</li>
            </ul>`
      }
    </div>
  `;
  return renderDetailsPanel(
    isGuided ? "Coach de partie" : "Aide contre ordinateur",
    canAskHint ? "Demandez une analyse avant de poser une carte." : "Vos coups seront expliqués après coup.",
    body,
    true,
    "coach-help-panel"
  );
}

function renderDetailsPanel(title, subtitle, body, open = false, className = "") {
  return `
    <details class="panel details-panel ${escapeHtml(className)}" ${open ? "open" : ""}>
      <summary class="panel-summary">
        <div>
          <h3>${escapeHtml(title)}</h3>
          <p>${escapeHtml(subtitle)}</p>
        </div>
      </summary>
      <div class="panel-body">
        ${body}
      </div>
    </details>
  `;
}

function renderLogPanel(game) {
  const body = `
    <div class="log-list">
      ${game.log.slice(0, 12).map((entry) => `<div class="log-entry">${escapeHtml(entry)}</div>`).join("")}
    </div>
  `;
  return renderDetailsPanel("Journal", "Derniers coups et résultats de plis.", body, false, "log-panel");
}

function renderProgressPanel() {
  const stats = sanitizeProgress(state.stats);
  const averageCoachGap = stats.analyzedGameChoices > 0
    ? stats.cumulativeCoachGap / stats.analyzedGameChoices
    : 0;
  const body = `
    <div class="stat-grid">
      <div class="stat"><strong>${stats.learningAttempts}</strong><span>Choix analysés</span></div>
      <div class="stat"><strong>${stats.goodLearningChoices}</strong><span>Bons choix</span></div>
      <div class="stat"><strong>${stats.gamesFinished}</strong><span>Parties finies</span></div>
      <div class="stat"><strong>${stats.userWins}</strong><span>Victoires joueur</span></div>
      <div class="stat"><strong>${escapeHtml(formatSignedPoints(stats.cumulativeUserScore))}</strong><span>Score cumulé joueur</span></div>
      <div class="stat"><strong>${escapeHtml(formatSignedPoints(stats.cumulativeTakerScore))}</strong><span>Score preneur</span></div>
      <div class="stat"><strong>${escapeHtml(formatSignedPoints(stats.cumulativeDefenseScore))}</strong><span>Score défense</span></div>
      <div class="stat"><strong>${escapeHtml(formatPoints(averageCoachGap))}</strong><span>Écart coach moyen</span></div>
    </div>
  `;
  return renderDetailsPanel("Progression", "Statistiques locales de votre entraînement.", body, false, "progress-panel");
}

function renderTrickReviewPanel(game) {
  const reviews = (game.trickReviews || []).slice(0, game.phase === "ended" ? 8 : 3);
  const body =
    reviews.length === 0
      ? `<div class="hint-card"><p>Aucun pli terminé pour le moment.</p></div>`
      : `<div class="log-list">${reviews
          .map((review) => {
            if (review.userReview) {
              return `
                <div class="trick-review-block">
                  <div class="log-entry"><strong>Pli ${review.trickNumber}: ${escapeHtml(playerName(game, review.winner))}</strong><br>${escapeHtml(review.explanation || "")}</div>
                  ${renderChoiceReviewItem(review)}
                </div>
              `;
            }
            return `<div class="log-entry"><strong>Pli ${review.trickNumber}: ${escapeHtml(
              playerName(game, review.winner)
            )}</strong><br>${escapeHtml(review.explanation || "Vous n'avez pas joué dans ce pli.")}</div>`;
          })
          .join("")}</div>`;
  return renderDetailsPanel(
    "Analyse après coup",
    "Derniers plis et écart avec le coach.",
    body,
    game.phase === "ended",
    "review-panel"
  );
}

function renderPlayedCardsPanel(game) {
  const cards = (game.playedCards || []).slice(-24).reverse();
  const body =
    cards.length === 0
      ? `<div class="hint-card"><p>Aucune carte jouée.</p></div>`
      : `<div class="played-card-grid">${cards
          .map(
            (entry) =>
              `<span class="played-card-token" title="${escapeHtml(
                `${playerName(game, entry.player)} · pli ${entry.trickNumber}`
              )}">${escapeHtml(cardShort(entry.card))}</span>`
          )
          .join("")}</div>`;
  return renderDetailsPanel("Cartes tombées", "Les 24 dernières cartes vues.", body, false, "played-panel");
}

function renderCardMemoryPanel(game) {
  const memory = cardMemorySummary(game);
  const trumpText =
    memory.trumps.length === 0
      ? "Aucun atout vu."
      : memory.trumps.map((card) => card.label).join(", ");
  const body = `
    <div class="card-memory">
      <div class="memory-strip">
        <div class="stat"><strong>${memory.totalSeen}</strong><span>Cartes vues</span></div>
        <div class="stat"><strong>${memory.trumpCount}/21</strong><span>Atouts tombés</span></div>
        <div class="stat"><strong>${memory.highestTrump ? cardShort(memory.highestTrump) : "-"}</strong><span>Plus fort atout vu</span></div>
        <div class="stat"><strong>${memory.bouts.filter((bout) => bout.seen).length}/3</strong><span>Bouts vus</span></div>
      </div>
      <div class="memory-suits">
        ${memory.bySuit
          .map(
            (suit) => `
              <div class="memory-suit">
                <strong>${escapeHtml(suit.symbol)} ${escapeHtml(suit.name)}</strong>
                <span>${suit.seen}/${suit.total} vues · ${suit.remaining} restantes</span>
                <small>${suit.heads.length ? `Têtes vues: ${suit.heads.map(cardShort).join(", ")}` : "Aucune tête vue"}</small>
              </div>
            `
          )
          .join("")}
      </div>
      <div class="hint-card">
        <h4>Atouts</h4>
        <p>${escapeHtml(trumpText)}</p>
      </div>
      <div class="bout-grid">
        ${memory.bouts
          .map(
            (bout) => `
              <div class="bout-memory ${bout.seen ? "seen" : ""}">
                <strong>${escapeHtml(cardShort(bout.card))}</strong>
                <span>${escapeHtml(bout.seen ? `${playerName(game, bout.player)} · pli ${bout.trickNumber}` : "Non vu")}</span>
              </div>
            `
          )
          .join("")}
      </div>
      ${
        memory.voids.length === 0
          ? `<div class="hint-card"><p>Aucune renonce certaine détectée pour le moment.</p></div>`
          : `<div class="void-list">${memory.voids
              .map(
                (entry) =>
                  `<span><strong>${escapeHtml(playerName(game, entry.player))}</strong>${escapeHtml(
                    entry.suits.map((suit) => suit.name).join(", ")
                  )}</span>`
              )
              .join("")}</div>`
      }
    </div>
  `;
  return renderDetailsPanel(
    "Mémoire de partie",
    "Atouts, bouts, couleurs tombées et renonces certaines.",
    body,
    true,
    "memory-panel"
  );
}

registerActions({
  "toggle-side-panel": () => toggleSidePanelCollapsed(),
  "set-side-tab": (element) => setSideTab(element.dataset.tab),
  "set-side-panel": (element) => setSidePanel(element.dataset.panel),
  "select-game-hint": (element) => selectGameHint(element.dataset.cardId),
  "replay-older": () => moveReplayReview(1),
  "replay-newer": () => moveReplayReview(-1),
  "replay-prev-card": () => moveReplayStep(-1),
  "replay-next-card": () => moveReplayStep(1),
});
