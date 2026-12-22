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

const GAME_TABS = ["coach", "score", "history", "settings"];
const PERCENT = 100;
const PLAYED_CARDS_SHOWN = 24;
const LOG_ENTRIES_SHOWN = 12;

// ---- shared blocks ----

function renderDetailsPanel(key, title, body, open = false) {
  return `
    <details class="panel details-panel" data-details-key="${escapeHtml(key)}" ${open ? "open" : ""}>
      <summary class="panel-summary"><h3>${escapeHtml(title)}</h3></summary>
      <div class="panel-body">${body}</div>
    </details>
  `;
}

function renderPanelSection(title, body) {
  return `<section class="panel-section"><h3>${escapeHtml(title)}</h3>${body}</section>`;
}

function renderParagraph(text, className = "panel-copy") {
  return `<p class="${className}">${escapeHtml(text)}</p>`;
}

function renderReasons(reasons) {
  return `<ul class="reason-list">${reasons.map((reason) => `<li>${escapeHtml(reason)}</li>`).join("")}</ul>`;
}

// ---- coach tab ----

function renderThinking() {
  return renderParagraph(t("table.coach.thinking"), "panel-copy thinking");
}

function renderEstimateBars(advice) {
  return `<ul class="estimate-list">${CONTRACT_ORDER.map((contractId) => {
    const rate = Math.round(advice.estimates[contractId].success * PERCENT);
    const recommended = advice.recommended === contractId;
    return `
      <li class="${recommended ? "recommended" : ""}">
        <span class="estimate-name">${escapeHtml(CONTRACTS[contractId].name)}${
          recommended ? ` <span class="pill gold">${escapeHtml(t("table.coach.advised"))}</span>` : ""
        }</span>
        <span class="estimate-bar" aria-hidden="true"><span style="width: ${rate}%"></span></span>
        <span class="estimate-value">${escapeHtml(t("table.coach.success", { rate }))}</span>
      </li>`;
  }).join("")}</ul>`;
}

function renderBiddingCoach(game) {
  if (game.bidding.currentPlayer !== 0) {
    return renderPanelSection(t("table.coach.bidTitle"), renderParagraph(t("table.coach.bidLater")));
  }
  const advice = computedAdvice(game);
  if (!advice) {
    return renderPanelSection(t("table.coach.bidTitle"), renderThinking());
  }
  return renderPanelSection(
    t("table.coach.bidTitle"),
    `<p class="verdict">${escapeHtml(t("table.coach.recommendation", { bid: bidFullLabel(advice.recommended) }))}</p>
    ${renderEstimateBars(advice)}
    ${renderReasons(advice.reasons)}`
  );
}

function renderCallCoach(game) {
  if (game.taker !== 0) {
    return renderPanelSection(t("game.ui.callTitle"), renderParagraph(t("game.ui.callWaiting")));
  }
  const call = suggestedCall(game);
  return renderPanelSection(
    t("game.ui.callTitle"),
    `<p class="verdict">${escapeHtml(t("table.coach.recommendation", { bid: cardName(cardById(call.cardId)) }))}</p>${renderReasons(call.reasons)}`
  );
}

// What the suggested discard changes, computed from the hand itself.
function discardReasons(game, cards) {
  const ids = new Set(cards.map((card) => card.id));
  const kept = game.players[0].hand.filter((card) => !ids.has(card.id));
  const emptied = SUITS.filter(
    (suit) => cards.some((card) => card.suit === suit.id) && !kept.some((card) => card.suit === suit.id)
  ).map((suit) => suit.name);
  const reasons = [t("table.coach.discardPoints", { points: pointsText(pointsOf(cards)) })];
  if (emptied.length > 0) {
    reasons.push(t("table.coach.discardVoid", { suits: emptied.join(", ") }));
  }
  reasons.push(t("table.coach.discardRule"));
  return reasons;
}

function renderDiscardCoach(game) {
  const ids = computedDiscard(game);
  if (!ids) {
    return renderPanelSection(t("table.coach.discardTitle"), renderThinking());
  }
  const cards = ids.map((id) => game.players[0].hand.find((card) => card.id === id)).filter(Boolean);
  return renderPanelSection(
    t("table.coach.discardTitle"),
    `<div class="card-strip">${cards.map((card) => renderMiniCard(card)).join("")}</div>${renderReasons(discardReasons(game, cards))}`
  );
}

function renderEquivalentBadge(analysis, index) {
  return analysis.equivalent && index > 0
    ? ` <span class="pill">${escapeHtml(t("table.coach.equivalent"))}</span>`
    : "";
}

function rateText(analysis) {
  return Number.isFinite(analysis.contractRate)
    ? t("table.coach.rate", { rate: Math.round(analysis.contractRate * PERCENT) })
    : "";
}

function renderRankedCards(game) {
  const selectedId = game.hintSelectedId || game.hint[0].card.id;
  const caption = game.hint.some((analysis) => Number.isFinite(analysis.contractRate))
    ? `<p class="ranked-caption">${escapeHtml(t("table.coach.rateCaption"))}</p>`
    : "";
  return `${caption}<ol class="ranked-list">${game.hint
    .map((analysis, index) => {
      const selected = analysis.card.id === selectedId;
      const [first, ...others] = analysis.reasons || [];
      return `
        <li>
          <button type="button" class="ranked-card${selected ? " active" : ""}" data-action="select-game-hint" data-card-id="${escapeHtml(
            analysis.card.id
          )}" aria-expanded="${selected}">
            <span class="ranked-name">${escapeHtml(cardName(analysis.card))}${renderEquivalentBadge(analysis, index)}</span>
            <span class="ranked-rate">${escapeHtml(rateText(analysis))}</span>
          </button>
          ${
            selected && first
              ? `<p class="reason-main">${escapeHtml(first)}</p>${others.length ? renderReasons(others) : ""}`
              : ""
          }
        </li>`;
    })
    .join("")}</ol>`;
}

// The card just played against the advised one.
function renderComparisonOfCards(review) {
  const gap = review.bestScore - review.playedScore;
  const same = review.played.id === review.best.id;
  const reason = reviewReason(review, (same ? review.playedReasons : review.bestReasons)?.[0]);
  return `
    <p class="verdict">${escapeHtml(choiceQuality(gap).label)}</p>
    <dl class="compare-pair">
      <div><dt>${escapeHtml(t("table.coach.played"))}</dt><dd>${renderMiniCard(review.played)}</dd></div>
      <div><dt>${escapeHtml(t("table.coach.best"))}</dt><dd>${renderMiniCard(review.best)}</dd></div>
    </dl>
    ${reason ? renderParagraph(reason, "reason-main") : ""}
  `;
}

function latestCardReview(game) {
  const pending = game.pendingUserReview;
  if (pending && pending.trickNumber === game.trickNumber) {
    return {
      played: pending.played.card,
      playedScore: pending.played.score,
      playedReasons: pending.played.reasons,
      best: pending.best.card,
      bestScore: pending.best.score,
      bestReasons: pending.best.reasons,
      comparison: pending.comparison,
    };
  }
  return (game.trickReviews || []).find((review) => review.userReview)?.userReview || null;
}

function renderPlayCoach(game) {
  if (tableState.thinking === "hint") {
    return renderPanelSection(t("game.play.hintTitle"), renderThinking());
  }
  if (isUserPlaying(game) && game.hint?.length) {
    return renderPanelSection(game.hintTitle || t("game.play.hintTitle"), renderRankedCards(game));
  }
  const review = coachAllowsReview() ? latestCardReview(game) : null;
  if (review) {
    return renderPanelSection(t("table.coach.reviewTitle"), renderComparisonOfCards(review));
  }
  return renderPanelSection(
    t("table.tab.coach"),
    renderParagraph(t(coachAllowsHint() ? "table.coach.askBefore" : "table.coach.reviewAfter"))
  );
}

function renderEndCoach(game) {
  if (matches(NARROW_QUERY)) {
    return renderPanelSection(t("table.tab.coach"), renderParagraph(t("table.coach.ended")));
  }
  const toReview = choicesToReview(game);
  return renderPanelSection(
    t("table.coach.toReview"),
    toReview.length ? toReview.map(renderReviewedChoice).join("") : renderParagraph(t("table.coach.nothingToReview"))
  );
}

function renderCoachTab(game) {
  if (coachMode() === "none") {
    return renderPanelSection(t("table.tab.coach"), renderParagraph(t("table.coach.off")));
  }
  const decides =
    (game.phase === "bidding" && game.bidding.currentPlayer === 0) ||
    (game.phase === "call" && game.taker === 0) ||
    isDiscarding(game);
  if (decides && coachAllowsHint() && !adviceWanted(game)) {
    return renderPanelSection(t("table.tab.coach"), renderParagraph(t("table.coach.onRequest")));
  }
  if (game.phase === "bidding") {
    return coachAllowsHint()
      ? renderBiddingCoach(game)
      : renderPanelSection(t("table.tab.coach"), renderParagraph(t("table.coach.reviewAfter")));
  }
  if (game.phase === "call" && coachAllowsHint()) {
    return renderCallCoach(game);
  }
  if (isDiscarding(game) && coachAllowsHint()) {
    return renderDiscardCoach(game);
  }
  if (game.phase === "playing") {
    return renderPlayCoach(game);
  }
  if (game.phase === "ended") {
    return renderEndCoach(game);
  }
  const key = ["dog", "reveal"].includes(game.phase) ? game.phase : "idle";
  return renderPanelSection(t("table.tab.coach"), renderParagraph(t(`table.coach.${key}`)));
}

// ---- score tab ----

function renderPointsNow(game) {
  const score = publicScore(game, 0);
  const rows = [
    [t("table.score.takerPoints"), formatPoints(score.takerPoints)],
    [t("table.score.defensePoints"), formatPoints(score.defensePoints)],
    [t("table.score.bouts"), score.bouts],
    [t("table.score.target"), formatPoints(score.target)],
  ];
  const notes = [];
  if (score.hiddenCards > 0) {
    notes.push(t("table.score.hidden", { count: score.hiddenCards }));
  }
  if (score.partnerUnknown) {
    notes.push(t("table.score.partnerUnknown"));
  }
  return renderPanelSection(
    t("table.score.now"),
    `<dl class="score-facts">${rows
      .map(([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`)
      .join("")}</dl>
    <ul class="target-list">${BOUT_TARGETS.map(
      (target, bouts) =>
        `<li class="${game.taker !== null && bouts === score.bouts ? "current" : ""}">${escapeHtml(
          t("table.score.targetFor", { count: bouts, target })
        )}</li>`
    ).join("")}</ul>
    ${notes.map((note) => renderParagraph(note)).join("")}`
  );
}

// Short column head with the full name for assistive technology.
function renderSeatHead(layout, names, seat) {
  const short = t(`table.score.seatShort.${seatPosition(layout, seat)}`);
  return `<th scope="col" class="num" title="${escapeHtml(names[seat])}"><span aria-hidden="true">${escapeHtml(
    short
  )}</span><span class="sr-only">${escapeHtml(names[seat])}</span></th>`;
}

function renderScoreSheet(game) {
  const match = currentMatch();
  if (match.deals.length === 0) {
    return renderPanelSection(t("table.score.sheet"), renderParagraph(t("table.score.sheetEmpty")));
  }
  const seats = Array.from({ length: match.playerCount }, (_, seat) => seat);
  const names = playerNamesForCount(match.playerCount);
  const layout = { playerCount: match.playerCount };
  const taker = (deal) =>
    deal.partner === null || deal.partner === undefined
      ? names[deal.taker]
      : t("table.score.takerAndPartner", { taker: names[deal.taker], partner: names[deal.partner] });
  return renderPanelSection(
    t("table.score.sheet"),
    `<div class="sheet-scroll" data-scroll-key="sheet">
      <table class="score-sheet">
        <thead><tr>
          <th scope="col">${escapeHtml(t("table.score.deal"))}</th>
          <th scope="col">${escapeHtml(t("table.score.contract"))}</th>
          ${seats.map((seat) => renderSeatHead(layout, names, seat)).join("")}
        </tr></thead>
        <tbody>${match.deals
          .map(
            (deal) => `<tr>
              <th scope="row">${escapeHtml(deal.dealNumber)}</th>
              <td class="sheet-contract"><span>${escapeHtml(bidLabel(deal.contractId))} ${escapeHtml(
                formatSignedPoints(deal.delta)
              )}</span><span class="sheet-taker">${escapeHtml(taker(deal))}</span></td>
              ${seats.map((seat) => `<td class="num">${escapeHtml(formatSignedPoints(deal.scores[seat]))}</td>`).join("")}
            </tr>`
          )
          .join("")}</tbody>
        <tfoot><tr>
          <th scope="row" colspan="2">${escapeHtml(t("table.score.total"))}</th>
          ${seats.map((seat) => `<td class="num">${escapeHtml(formatSignedPoints(match.totals[seat]))}</td>`).join("")}
        </tr></tfoot>
      </table>
    </div>`
  );
}

function renderProgressPanel() {
  const stats = sanitizeProgress(state.stats);
  const averageGap = stats.analyzedGameChoices > 0 ? stats.cumulativeCoachGap / stats.analyzedGameChoices : 0;
  const rows = [
    ["learningAttempts", stats.learningAttempts],
    ["goodLearningChoices", stats.goodLearningChoices],
    ["gamesFinished", stats.gamesFinished],
    ["userWins", stats.userWins],
    ["userScore", formatSignedPoints(stats.cumulativeUserScore)],
    ["takerScore", formatSignedPoints(stats.cumulativeTakerScore)],
    ["defenseScore", formatSignedPoints(stats.cumulativeDefenseScore)],
    ["coachGap", formatPoints(averageGap)],
  ];
  return renderDetailsPanel(
    "progress",
    t("table.progress.title"),
    `<dl class="score-facts">${rows
      .map(([key, value]) => `<div><dt>${escapeHtml(t(`table.progress.${key}`))}</dt><dd>${escapeHtml(value)}</dd></div>`)
      .join("")}</dl>`
  );
}

function renderScoreTab(game) {
  return `${renderPointsNow(game)}${renderScoreSheet(game)}${renderProgressPanel()}`;
}

// ---- tricks tab ----

function replayStepExplanation(game, review, step) {
  const visibleCards = review.cards.slice(0, step);
  const lastEntry = visibleCards[visibleCards.length - 1];
  const currentWinner = getWinningEntry(visibleCards);
  if (!lastEntry || !currentWinner) {
    return t("table.tricks.nothingShown");
  }
  if (step < review.cards.length) {
    const holder = currentWinner.player;
    return `${playedSentence(game, lastEntry)} ${tSeat("table.tricks.holds", holder, {
      player: playerName(game, holder),
      best: cardName(currentWinner.card),
    })}`;
  }
  return review.explanation || explainTrickWinner(review.cards, review.winner, game);
}

function renderReplay(game) {
  const reviews = game.trickReviews || [];
  const { review, index } = activeReplayReview(game);
  if (!review) {
    return renderPanelSection(t("table.tricks.replay"), renderParagraph(t("table.tricks.none")));
  }
  const step = activeReplayStep(game, review);
  const button = (action, key, disabled) => actionButton(action, t(`table.tricks.${key}`), { disabled });
  return renderPanelSection(
    t("table.tricks.replay"),
    `<div class="replay-toolbar">
      ${button("replay-older", "older", index >= reviews.length - 1)}
      <span>${escapeHtml(t("table.tricks.position", { trick: review.trickNumber, step, total: review.cards.length }))}</span>
      ${button("replay-newer", "newer", index <= 0)}
    </div>
    <div class="card-strip replay-cards">${review.cards
      .map(
        (entry, cardIndex) => `
          <div class="replay-card${entry.player === review.winner ? " winner" : ""}">
            <span>${escapeHtml(playerName(game, entry.player))}</span>
            ${cardIndex < step ? renderMiniCard(entry.card) : renderCardBack()}
          </div>`
      )
      .join("")}</div>
    <div class="replay-toolbar">
      ${button("replay-prev-card", "previousCard", step <= 1)}
      ${button("replay-next-card", "nextCard", step >= review.cards.length)}
    </div>
    ${renderParagraph(replayStepExplanation(game, review, step))}
    ${review.userReview ? renderChoiceReviewItem(review) : ""}`
  );
}

function renderTrickHistory(game) {
  const reviews = game.trickReviews || [];
  if (reviews.length === 0) {
    return "";
  }
  return renderDetailsPanel(
    "history",
    t("table.tricks.history"),
    `<ul class="log-list">${reviews
      .map(
        (review) => `<li class="log-entry"><strong>${escapeHtml(
          t("table.tricks.historyLine", { trick: review.trickNumber, player: playerName(game, review.winner) })
        )}</strong> ${escapeHtml(review.explanation || "")}</li>`
      )
      .join("")}</ul>`
  );
}

function renderCardMemory(game) {
  const memory = cardMemorySummary(game);
  const facts = [
    ["seen", memory.totalSeen],
    ["trumps", `${memory.trumpCount}/21`],
    ["highestTrump", memory.highestTrump ? cardShort(memory.highestTrump) : "-"],
    ["bouts", `${memory.bouts.filter((bout) => bout.seen).length}/${BOUT_IDS.length}`],
  ];
  const bouts = memory.bouts.map((bout) =>
    bout.seen
      ? t("table.tricks.boutSeen", { card: cardName(bout.card), player: playerName(game, bout.player), trick: bout.trickNumber })
      : t("table.tricks.boutUnseen", { card: cardName(bout.card) })
  );
  const suits = memory.bySuit.map((suit) =>
    t("table.tricks.suitLine", {
      suit: `${suit.symbol} ${suit.name}`,
      seen: suit.seen,
      total: suit.total,
      heads: suit.heads.length ? suit.heads.map(cardShort).join(", ") : t("table.tricks.noHeads"),
    })
  );
  const voids = memory.voids.map((entry) =>
    t("table.tricks.voidLine", {
      player: playerName(game, entry.player),
      suits: entry.suits.map((suit) => suit.name).join(", "),
    })
  );
  return renderDetailsPanel(
    "memory",
    t("table.tricks.memory"),
    `<dl class="score-facts">${facts
      .map(([key, value]) => `<div><dt>${escapeHtml(t(`table.tricks.${key}`))}</dt><dd>${escapeHtml(value)}</dd></div>`)
      .join("")}</dl>
    ${renderReasons(bouts)}
    ${renderReasons(suits)}
    <h4>${escapeHtml(t("table.tricks.voids"))}</h4>
    ${voids.length ? renderReasons(voids) : renderParagraph(t("table.tricks.noVoid"))}`,
    true
  );
}

function renderHandfulList(game) {
  const handfuls = game.handfuls || [];
  if (handfuls.length === 0) {
    return "";
  }
  return renderDetailsPanel(
    "handfuls",
    t("table.tricks.handfuls"),
    handfuls
      .map(
        (handful) =>
          `${renderParagraph(tSeat("table.tricks.handfulLine", handful.player, { player: playerName(game, handful.player), level: handful.level }))}
          <p class="token-list">${handful.cards.map((id) => `<span class="token">${escapeHtml(cardShort(cardById(id)))}</span>`).join("")}</p>`
      )
      .join(""),
    true
  );
}

function renderPlayedCards(game) {
  const cards = (game.playedCards || []).slice(-PLAYED_CARDS_SHOWN).reverse();
  const body = cards.length
    ? `<p class="token-list">${cards
        .map(
          (entry) =>
            `<span class="token" title="${escapeHtml(
              t("table.tricks.playedBy", { player: playerName(game, entry.player), trick: entry.trickNumber })
            )}">${escapeHtml(cardShort(entry.card))}</span>`
        )
        .join("")}</p>`
    : renderParagraph(t("table.tricks.noCard"));
  return renderDetailsPanel("played", t("table.tricks.played"), body);
}

function renderTricksTab(game) {
  const log = renderDetailsPanel(
    "log",
    t("table.tricks.log"),
    `<ul class="log-list">${game.log
      .slice(0, LOG_ENTRIES_SHOWN)
      .map((entry) => `<li class="log-entry">${escapeHtml(entry)}</li>`)
      .join("")}</ul>`
  );
  return `${renderReplay(game)}${renderTrickHistory(game)}${renderCardMemory(game)}${renderHandfulList(game)}${renderPlayedCards(game)}${log}`;
}

// ---- panel ----

function activeGameTab() {
  return GAME_TABS.includes(state.settings.sidePanel) ? state.settings.sidePanel : GAME_TABS[0];
}

function renderGameTab(game, tab) {
  if (tab === "score") {
    return renderScoreTab(game);
  }
  if (tab === "history") {
    return renderTricksTab(game);
  }
  if (tab === "settings") {
    return `<div class="side-settings-controls">${renderSettingsControls()}</div>`;
  }
  return renderCoachTab(game);
}

function renderSidePanelHeader(collapsed) {
  const label = t(collapsed ? "table.panel.expand" : "table.panel.collapse");
  return `
    <div class="side-panel-header">
      <button type="button" class="icon-button side-panel-toggle" data-action="toggle-side-panel" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}" aria-expanded="${collapsed ? "false" : "true"}">${collapsed ? "&lt;" : "&gt;"}</button>
    </div>
  `;
}

function renderGamePanel(game) {
  const active = activeGameTab();
  return `
    <div class="panel-tabs" role="tablist" aria-label="${escapeHtml(t("table.panel.label"))}">
      ${GAME_TABS.map(
        (tab) => `
          <button type="button" role="tab" id="tab-${tab}" class="panel-tab${tab === active ? " active" : ""}" data-action="set-side-panel" data-panel="${tab}" aria-selected="${tab === active}" aria-controls="panel-content">${escapeHtml(t(`table.tab.${tab}`))}</button>`
      ).join("")}
    </div>
    ${renderSidePanelHeader(state.settings.sidePanelCollapsed)}
    <div class="panel-sheet" id="panel-content" role="tabpanel" aria-labelledby="tab-${active}" data-scroll-key="panel" tabindex="-1">
      <button type="button" class="ghost-button sheet-close" data-action="close-sheet">${escapeHtml(t("table.panel.close"))}</button>
      ${renderGameTab(game, active)}
    </div>
  `;
}

registerActions({
  "toggle-side-panel": () => toggleSidePanelCollapsed(),
  "set-side-panel": (element) => openSidePanel(element.dataset.panel),
  "close-sheet": () => closeSheet(),
  "select-game-hint": (element) => selectGameHint(element.dataset.cardId),
  "replay-older": () => moveReplayReview(1),
  "replay-newer": () => moveReplayReview(-1),
  "replay-prev-card": () => moveReplayStep(-1),
  "replay-next-card": () => moveReplayStep(1),
});
