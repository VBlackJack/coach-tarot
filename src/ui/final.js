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

function teamLabel(team) {
  return team === "taker" ? "Preneur" : "Défense";
}

function formatSignedPoints(points) {
  const sign = points >= 0 ? "+" : "-";
  return `${sign}${formatPoints(Math.abs(points))}`;
}

function formatScoredPoints(rawPoints, scoredPoints) {
  if (rawPoints === scoredPoints) {
    return formatPoints(rawPoints);
  }
  return `${formatPoints(rawPoints)} (compté ${formatPoints(scoredPoints)})`;
}

function userChoiceReviews(game) {
  return [...(game.trickReviews || [])].filter((review) => review.userReview).reverse();
}

function choiceQuality(gap) {
  if (gap <= 6) {
    return { label: "Bon choix", className: "good", text: "Votre coup était proche du meilleur choix simulé." };
  }
  if (gap <= 14) {
    return { label: "Correct", className: "ok", text: "Le coup reste défendable, mais le coach voyait une option plus forte." };
  }
  return { label: "À revoir", className: "risk", text: "Le coach détecte un écart net avec le meilleur coup simulé." };
}

function renderChoiceReviewItem(review) {
  const quality = choiceQuality(review.userReview.gap);
  const bestReason = review.userReview.bestReasons?.[0] || review.userReview.bestHeadline || "Le meilleur coup simulait une meilleure suite de pli.";
  return `
    <div class="choice-review ${quality.className}">
      <div class="choice-review-top">
        <strong>Pli ${review.trickNumber}</strong>
        <span>${escapeHtml(quality.label)}</span>
      </div>
      <p>${escapeHtml(quality.text)}</p>
      <div class="choice-line">
        <span>Joué: ${escapeHtml(cardShort(review.userReview.played))} (${review.userReview.playedScore})</span>
        <span>Coach: ${escapeHtml(cardShort(review.userReview.best))} (${review.userReview.bestScore})</span>
      </div>
      <p class="choice-reason">${escapeHtml(bestReason)}</p>
    </div>
  `;
}

function renderFinalChoiceSummary(game) {
  const reviews = userChoiceReviews(game);
  if (reviews.length === 0) {
    return `
      <div class="final-section">
        <h3>Vos choix</h3>
        <p>Aucun coup du joueur n'a pu être comparé dans cette donne.</p>
      </div>
    `;
  }

  const closeChoices = reviews.filter((review) => review.userReview.gap <= 6).length;
  const riskyChoices = reviews.filter((review) => review.userReview.gap > 14).length;
  const averageGap = reviews.reduce((sum, review) => sum + Math.max(0, review.userReview.gap), 0) / reviews.length;
  const keyReviews = [...reviews]
    .sort((a, b) => b.userReview.gap - a.userReview.gap)
    .slice(0, 3);
  const bestReviews = [...reviews]
    .sort((a, b) => a.userReview.gap - b.userReview.gap)
    .slice(0, 3);

  return `
    <div class="final-section">
      <h3>Vos choix</h3>
      <div class="stat-grid final-choice-stats">
        <div class="stat"><strong>${closeChoices}/${reviews.length}</strong><span>Proches du coach</span></div>
        <div class="stat"><strong>${riskyChoices}</strong><span>Coups à revoir</span></div>
        <div class="stat"><strong>${formatPoints(averageGap)}</strong><span>Écart moyen</span></div>
        <div class="stat"><strong>${reviews.length}</strong><span>Coups analysés</span></div>
      </div>
      <div class="choice-review-columns">
        <div>
          <h4>Coups à revoir</h4>
          <div class="choice-review-list">
            ${keyReviews.map(renderChoiceReviewItem).join("")}
          </div>
        </div>
        <div>
          <h4>Vos meilleurs coups</h4>
          <div class="choice-review-list">
            ${bestReviews.map(renderChoiceReviewItem).join("")}
          </div>
        </div>
      </div>
    </div>
  `;
}

function finalLearningInsights(game) {
  const reviews = userChoiceReviews(game);
  const userTeam = game.players[0]?.team;
  const userWon = userTeam === game.finalScore?.winnerTeam;
  const riskyChoices = reviews.filter((review) => review.userReview.gap > 14);
  const closeChoices = reviews.filter((review) => review.userReview.gap <= 6);
  const heavyLost = [...(game.trickReviews || [])]
    .filter((review) => playerTeam(game, review.winner) !== userTeam)
    .sort((a, b) => (b.trickPoints || 0) - (a.trickPoints || 0))[0];
  const heavyWon = [...(game.trickReviews || [])]
    .filter((review) => playerTeam(game, review.winner) === userTeam)
    .sort((a, b) => (b.trickPoints || 0) - (a.trickPoints || 0))[0];
  const memory = cardMemorySummary(game);
  const boutsSeen = memory.bouts.filter((bout) => bout.seen);
  const items = [];

  items.push(
    userWon
      ? "Votre camp a transformé suffisamment de plis importants pour gagner la donne."
      : "Votre camp perd la donne: le bilan indique surtout les plis et décisions qui ont fait basculer l'écart."
  );

  if (reviews.length > 0) {
    items.push(
      `${closeChoices.length}/${reviews.length} coup(s) analysés étaient proches du coach; ${riskyChoices.length} demandent une vraie relecture.`
    );
  } else {
    items.push("Aucun coup joueur n'a été comparé: jouez une donne complète avec coach actif pour obtenir une analyse personnalisée.");
  }

  if (heavyLost) {
    items.push(
      `Le pli perdu le plus lourd est le pli ${heavyLost.trickNumber} (${formatPoints(
        heavyLost.trickPoints || 0
      )} pts): c'est un bon point de replay.`
    );
  }
  if (heavyWon) {
    items.push(
      `Votre camp a le mieux capitalisé au pli ${heavyWon.trickNumber} (${formatPoints(
        heavyWon.trickPoints || 0
      )} pts).`
    );
  }

  if (boutsSeen.length > 0) {
    items.push(
      `Bouts vus: ${boutsSeen
        .map((bout) => `${cardShort(bout.card)} par ${playerName(game, bout.player)}`)
        .join(", ")}.`
    );
  }

  if (riskyChoices.length > 0) {
    const worst = [...riskyChoices].sort((a, b) => b.userReview.gap - a.userReview.gap)[0];
    items.push(
      `Priorité d'entraînement: revoir le pli ${worst.trickNumber}, où ${cardShort(
        worst.userReview.best
      )} était nettement préféré à ${cardShort(worst.userReview.played)}.`
    );
  } else if (reviews.length > 0) {
    items.push("Priorité d'entraînement: continuer le comptage des atouts et des renonces, vos choix analysés sont stables.");
  }

  return {
    items,
    riskyChoices: riskyChoices.length,
    closeChoices: closeChoices.length,
    analyzedChoices: reviews.length,
    heavyLost,
    heavyWon,
  };
}

function renderFinalLearningReport(game) {
  const report = finalLearningInsights(game);
  return `
    <div class="final-section learning-report">
      <h3>Analyse du coach</h3>
      <div class="stat-grid final-choice-stats">
        <div class="stat"><strong>${report.closeChoices}/${report.analyzedChoices}</strong><span>Choix proches</span></div>
        <div class="stat"><strong>${report.riskyChoices}</strong><span>Choix à revoir</span></div>
        <div class="stat"><strong>${report.heavyWon ? formatPoints(report.heavyWon.trickPoints || 0) : "-"}</strong><span>Meilleur pli gagné</span></div>
        <div class="stat"><strong>${report.heavyLost ? formatPoints(report.heavyLost.trickPoints || 0) : "-"}</strong><span>Pli perdu lourd</span></div>
      </div>
      <ul class="reason-list">
        ${report.items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}
      </ul>
    </div>
  `;
}

function renderFinalKeyTricks(game) {
  const keyTricks = [...(game.trickReviews || [])]
    .sort((a, b) => (b.trickPoints || 0) - (a.trickPoints || 0))
    .slice(0, 3);
  return `
    <div class="final-section">
      <h3>Plis clés</h3>
      ${
        keyTricks.length === 0
          ? `<p>Aucun pli terminé.</p>`
          : `<div class="log-list">${keyTricks
              .map(
                (review) =>
                  `<div class="log-entry"><strong>Pli ${review.trickNumber}: ${formatPoints(review.trickPoints || 0)} pts</strong><br>${escapeHtml(review.explanation || "")}</div>`
              )
              .join("")}</div>`
      }
    </div>
  `;
}

function renderFinalSummary(game) {
  const final = game.finalScore;
  if (!final) {
    return "";
  }

  const winnerLabel = teamLabel(final.winnerTeam);
  const userWon = game.players[0].team === final.winnerTeam;
  const userScore = playerFinalScore(game, 0);
  const takerScore = playerFinalScore(game, game.taker);
  const defenderScore = -final.signedScore;
  const takerPointText = formatScoredPoints(final.takerPoints, final.scoredTakerPoints ?? final.takerPoints);
  const defensePointText = formatScoredPoints(final.defensePoints, final.scoredDefensePoints ?? final.defensePoints);
  const scoringPointText =
    final.takerPoints === final.scoredTakerPoints
      ? `Il termine à ${formatPoints(final.takerPoints)}`
      : `Il termine à ${formatPoints(final.takerPoints)}, compté ${formatPoints(final.scoredTakerPoints)} pour la marque`;
  const takerTeam = game.players.filter((player) => player.team === "taker").map((player) => player.name).join(", ");
  const defenseTeam = game.players.filter((player) => player.team === "defense").map((player) => player.name).join(", ");
  const petitText = game.petitAuBout
    ? `${playerName(game, game.petitAuBout.player)} marque le Petit au bout pour ${teamLabel(game.petitAuBout.team).toLowerCase()}.`
    : "Pas de Petit au bout.";

  return `
    <section class="panel phase-panel final-summary">
      <div class="panel-header">
        <div>
          <h2>Bilan de partie</h2>
          <p>${escapeHtml(userWon ? "Votre camp gagne la donne." : "Votre camp perd la donne.")}</p>
        </div>
        <div class="top-actions">
          <button class="primary-button" data-action="next-deal">${escapeHtml(t("game.ui.nextDeal"))}</button>
          <button class="ghost-button" data-action="replay-deal">${escapeHtml(t("game.ui.replayDeal"))}</button>
        </div>
      </div>
      <div class="panel-body">
        <div class="final-hero ${escapeHtml(final.winnerTeam)}">
          <div>
            <span>Camp gagnant</span>
            <strong>${escapeHtml(winnerLabel)}</strong>
          </div>
          <div>
            <span>Votre marque</span>
            <strong>${escapeHtml(formatSignedPoints(userScore))}</strong>
          </div>
        </div>
        <div class="stat-grid final-score-grid">
          <div class="stat"><strong>${escapeHtml(playerName(game, game.taker))}</strong><span>Preneur</span></div>
          <div class="stat"><strong>${escapeHtml(final.contract)}</strong><span>Contrat</span></div>
          <div class="stat"><strong>${escapeHtml(`${takerPointText} / ${formatPoints(final.target)}`)}</strong><span>Points / objectif</span></div>
          <div class="stat"><strong>${escapeHtml(formatSignedPoints(final.delta))}</strong><span>Écart au contrat</span></div>
          <div class="stat"><strong>${final.bouts}</strong><span>Bouts preneur</span></div>
          <div class="stat"><strong>${escapeHtml(formatSignedPoints(final.petitBonus))}</strong><span>Petit au bout</span></div>
          <div class="stat"><strong>${escapeHtml(formatSignedPoints(final.handfulBonus))}</strong><span>Poignées</span></div>
          <div class="stat"><strong>${escapeHtml(defensePointText)}</strong><span>Points défense</span></div>
          <div class="stat"><strong>${escapeHtml(formatSignedPoints(takerScore))}</strong><span>Marque preneur</span></div>
          <div class="stat"><strong>${escapeHtml(formatSignedPoints(defenderScore))}</strong><span>Chaque défenseur</span></div>
        </div>
        <div class="final-section">
          <h3>Lecture de la donne</h3>
          <p>Le preneur devait atteindre ${formatPoints(final.target)} points avec ${final.bouts} bout(s). ${escapeHtml(scoringPointText)}, soit ${escapeHtml(formatSignedPoints(final.delta))} point(s) par rapport au contrat. ${escapeHtml(petitText)}</p>
          <div class="team-summary">
            <span><strong>Preneur</strong>${escapeHtml(takerTeam || "-")}</span>
            <span><strong>Défense</strong>${escapeHtml(defenseTeam || "-")}</span>
          </div>
        </div>
        ${renderFinalKeyTricks(game)}
        ${renderFinalLearningReport(game)}
        ${renderFinalChoiceSummary(game)}
      </div>
    </section>
  `;
}
