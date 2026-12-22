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

// Highest gaps between the score of the advised card and of the card played.
const GOOD_CHOICE_GAP = 6;
const FAIR_CHOICE_GAP = 14;
const REVIEWED_CHOICES = 3;

// Camps are public once the deal is over, which is when these functions run.
function userWonDeal(game) {
  return publicTeam(game, 0, 0) === game.finalScore?.winnerTeam;
}

function teamLabel(team) {
  return t(team === "taker" ? "game.role.taker" : "game.role.defense");
}

function formatSignedPoints(points) {
  const sign = points >= 0 ? "+" : "-";
  return `${sign}${formatPoints(Math.abs(points))}`;
}

function pointsText(points) {
  return t("table.units.points", { count: points, value: formatPoints(points) });
}

function userChoiceReviews(game) {
  return [...(game.trickReviews || [])].filter((review) => review.userReview).reverse();
}

function choiceQuality(gap) {
  if (gap <= GOOD_CHOICE_GAP) {
    return { label: t("table.choice.good"), className: "good", text: t("table.choice.goodText") };
  }
  if (gap <= FAIR_CHOICE_GAP) {
    return { label: t("table.choice.fair"), className: "ok", text: t("table.choice.fairText") };
  }
  return { label: t("table.choice.risk"), className: "risk", text: t("table.choice.riskText") };
}

function renderChoiceReviewItem(review) {
  const quality = choiceQuality(review.userReview.gap);
  const reason = reviewReason(review.userReview, review.userReview.bestReasons?.[0] || review.userReview.bestHeadline);
  return `
    <div class="choice-review ${quality.className}">
      <div class="choice-review-top">
        <strong>${escapeHtml(t("table.choice.trick", { trick: review.trickNumber }))}</strong>
        <span>${escapeHtml(quality.label)}</span>
      </div>
      <p>${escapeHtml(quality.text)}</p>
      <p class="choice-line">${escapeHtml(
        t("table.choice.line", { played: cardName(review.userReview.played), best: cardName(review.userReview.best) })
      )}</p>
      ${reason ? `<p class="choice-reason">${escapeHtml(reason)}</p>` : ""}
    </div>
  `;
}

function finalLearningInsights(game) {
  const reviews = userChoiceReviews(game);
  const camp = publicTeam(game, 0, 0);
  const riskyChoices = reviews.filter((review) => review.userReview.gap > FAIR_CHOICE_GAP);
  const closeChoices = reviews.filter((review) => review.userReview.gap <= GOOD_CHOICE_GAP);
  const heaviest = (own) =>
    [...(game.trickReviews || [])]
      .filter((review) => (publicTeam(game, 0, review.winner) === camp) === own)
      .sort((a, b) => (b.trickPoints || 0) - (a.trickPoints || 0))[0];
  const heavyLost = heaviest(false);
  const heavyWon = heaviest(true);
  const items = [t(userWonDeal(game) ? "table.insight.won" : "table.insight.lost")];

  items.push(
    reviews.length > 0
      ? t("table.insight.choices", { close: closeChoices.length, total: reviews.length, risky: riskyChoices.length })
      : t("table.insight.noChoice")
  );
  if (heavyLost) {
    items.push(t("table.insight.heavyLost", { trick: heavyLost.trickNumber, points: formatPoints(heavyLost.trickPoints || 0) }));
  }
  if (heavyWon) {
    items.push(t("table.insight.heavyWon", { trick: heavyWon.trickNumber, points: formatPoints(heavyWon.trickPoints || 0) }));
  }
  if (riskyChoices.length > 0) {
    const worst = [...riskyChoices].sort((a, b) => b.userReview.gap - a.userReview.gap)[0];
    items.push(
      t("table.insight.priority", {
        trick: worst.trickNumber,
        best: cardPhrase(worst.userReview.best),
        played: cardPhrase(worst.userReview.played),
      })
    );
  } else if (reviews.length > 0) {
    items.push(t("table.insight.stable"));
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

// Why the advised card was better: the comparison written by the coach, else its first reason.
function reviewReason(review, fallback) {
  const comparison = [].concat(review?.comparison || []).filter(Boolean).slice(0, 2);
  return comparison.length ? comparison.join(" ") : fallback || "";
}

// The choices worth another look, the costliest first.
function choicesToReview(game) {
  return userChoiceReviews(game)
    .filter((review) => review.userReview.gap > GOOD_CHOICE_GAP)
    .sort((a, b) => b.userReview.gap - a.userReview.gap)
    .slice(0, REVIEWED_CHOICES);
}

// The side panel holds the details when it is on screen; otherwise the summary does.
function choicesInPanel() {
  return (
    !matches(NARROW_QUERY) && !state.settings.sidePanelCollapsed && coachMode() !== "none" && activeGameTab() === "coach"
  );
}

function renderReviewedChoice(review) {
  const { played, best, bestReasons, bestHeadline, gap } = review.userReview;
  const reason = reviewReason(review.userReview, bestReasons?.[0] || bestHeadline);
  const quality = choiceQuality(gap);
  return `
    <div class="choice-review ${quality.className}">
      <div class="choice-review-top">
        <strong>${escapeHtml(t("table.choice.trick", { trick: review.trickNumber }))}</strong>
        <span>${escapeHtml(quality.label)}</span>
      </div>
      <dl class="compare-pair">
        <div><dt>${escapeHtml(t("table.coach.played"))}</dt><dd>${renderMiniCard(played)}</dd></div>
        <div><dt>${escapeHtml(t("table.coach.best"))}</dt><dd>${renderMiniCard(best)}</dd></div>
      </dl>
      ${reason ? `<p class="choice-reason">${escapeHtml(reason)}</p>` : ""}
    </div>
  `;
}

function renderFinalChoices(game) {
  const report = finalLearningInsights(game);
  const toReview = choicesToReview(game);
  let details = "";
  // With the panel on screen the choices are listed there, once.
  if (toReview.length && !choicesInPanel()) {
    details = `<div class="choice-review-list">${toReview.map(renderReviewedChoice).join("")}</div>`;
  }
  return `
    <section class="final-section">
      <h3>${escapeHtml(t("table.final.choices"))}</h3>
      ${renderReasons(report.items)}
      ${details}
    </section>
  `;
}

// How the score of one defender is built, seen from the taker.
function scoreLines(game) {
  const final = game.finalScore;
  const sign = final.success ? 1 : -1;
  const lines = [
    {
      label: t("table.final.contractLine", {
        base: CONTRACT_BASE_SCORE,
        margin: formatPoints(Math.abs(final.delta)),
        multiplier: final.multiplier ?? game.contract.multiplier,
      }),
      value: sign * final.contractScore,
    },
  ];
  if (final.petitBonus) {
    lines.push({ label: t("table.final.petit"), value: final.petitBonus });
  }
  if (final.handfulBonus) {
    lines.push({ label: t("table.final.handful"), value: final.handfulBonus });
  }
  if (final.slamBonus) {
    lines.push({ label: t("table.final.slam"), value: final.slamBonus });
  }
  return lines;
}

function renderFinalSummary(game) {
  const final = game.finalScore;
  if (!final) {
    return "";
  }
  const pointText =
    final.takerPoints === (final.scoredTakerPoints ?? final.takerPoints)
      ? formatPoints(final.takerPoints)
      : t("table.final.counted", {
          points: formatPoints(final.takerPoints),
          scored: formatPoints(final.scoredTakerPoints),
        });
  const rows = (items) =>
    items.map(([label, value]) => `<tr><th scope="row">${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>`).join("");
  return `
    <div class="final-summary" data-scroll-key="summary" tabindex="0" role="region" aria-label="${escapeHtml(t("table.final.title"))}">
      <h2>${escapeHtml(t("table.final.title"))}</h2>
      <p class="final-result ${userWonDeal(game) ? "won" : "lost"}">${escapeHtml(
        t("table.final.result", { score: formatSignedPoints(playerFinalScore(game, 0)) })
      )}</p>
      <p>${escapeHtml(
        tSeat(final.success ? "table.final.made" : "table.final.failed", game.taker, {
          player: playerName(game, game.taker),
          contract: final.contract,
          points: pointsText(Math.abs(final.delta)),
        })
      )}</p>
      <dl class="final-facts">
        <div><dt>${escapeHtml(t("table.final.winner"))}</dt><dd>${escapeHtml(teamLabel(final.winnerTeam))}</dd></div>
        <div><dt>${escapeHtml(t("table.final.points"))}</dt><dd>${escapeHtml(pointText)}</dd></div>
        <div><dt>${escapeHtml(t("table.score.target"))}</dt><dd>${escapeHtml(
          t("table.score.targetFor", { count: final.bouts, target: final.target })
        )}</dd></div>
      </dl>
      <section class="final-section">
        <h3>${escapeHtml(t("table.final.breakdown"))}</h3>
        <table class="final-table"><tbody>${rows(
          scoreLines(game)
            .map((line) => [line.label, formatSignedPoints(line.value)])
            .concat([[t("table.final.perDefender"), formatSignedPoints(final.signedScore)]])
        )}</tbody></table>
      </section>
      <section class="final-section">
        <h3>${escapeHtml(t("table.final.seats"))}</h3>
        <table class="final-table"><tbody>${rows(
          game.players.map((_, seat) => [
            t("table.final.seatLine", { player: playerName(game, seat), role: roleLabel(game, seat) }),
            formatSignedPoints(playerFinalScore(game, seat)),
          ])
        )}</tbody></table>
      </section>
      ${renderComparison(game)}
      ${renderFinalChoices(game)}
    </div>
  `;
}
