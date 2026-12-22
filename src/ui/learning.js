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

const LEARN_VIEWS = ["lessons", ...DRILL_TYPES];
const LESSON_WORLDS = 200;
const LESSON_SEED = 20261222;
// Time left to the browser to paint before a simulation blocks it.
const PAINT_DELAY = 30;
const IDLE_DELAY = 200;
const RANDOM_SEEDS = 4294967296;

const learnUi = {
  view: "lessons",
  lessonPending: false,
  revealed: false,
  drills: Object.fromEntries(DRILL_TYPES.map((type) => [type, { question: null, next: null, selected: [], result: null, pending: null }])),
};
let drillRandom = null;

function showTraining(view) {
  if (LEARN_VIEWS.includes(view)) {
    learnUi.view = view;
  }
}

function openTraining(view) {
  showTraining(view);
  setMode("learn");
}

function focusPageElement(key) {
  const root = typeof document === "undefined" ? null : document.querySelector("#app");
  root?.querySelector?.(`[data-focus-key="${key}"]`)?.focus({ preventScroll: true });
}

function renderAndFocus(key) {
  render();
  focusPageElement(key);
}

// Runs a slow computation once the current screen is painted.
function deferWork(work, delay = PAINT_DELAY) {
  if (typeof window !== "undefined" && typeof window.setTimeout === "function") {
    window.setTimeout(work, delay);
  }
}

function makeDrill(type) {
  drillRandom = drillRandom || createRandom(Math.floor(Math.random() * RANDOM_SEEDS));
  const playerCount = state.settings.playerCount;
  if (type === "playable") {
    return generatePlayableDrill(drillRandom);
  }
  return type === "bidding"
    ? generateBiddingDrill(drillRandom, playerCount)
    : generateCountingDrill(drillRandom, playerCount);
}

// A question drawn for another table size is thrown away.
function matchesTable(type, question) {
  const playerCount = state.settings.playerCount;
  if (!question || type === "playable") {
    return Boolean(question);
  }
  return (type === "bidding" ? question.playerCount : question.trick.length) === playerCount;
}

function currentDrill(type) {
  const session = learnUi.drills[type];
  if (!matchesTable(type, session.question)) {
    const prepared = matchesTable(type, session.next) ? session.next : makeDrill(type);
    Object.assign(session, { question: prepared, next: null, selected: [], result: null, pending: null });
    prepareDrill(type);
  }
  return session;
}

// The simulations are kept by biddingAdvice: asking now makes the answer immediate.
function prepareDrill(type) {
  deferWork(() => {
    const session = learnUi.drills[type];
    session.next = matchesTable(type, session.next) ? session.next : makeDrill(type);
    if (type === "bidding") {
      biddingAdvice(biddingDrillGame(session.question), 0);
      biddingAdvice(biddingDrillGame(session.next), 0);
    }
  }, IDLE_DELAY);
}

function finishDrill(type, result, verdict) {
  const session = learnUi.drills[type];
  session.result = result;
  session.pending = null;
  recordDrillResult(type, verdict);
  renderAndFocus("next");
}

function toggleDrillCard(cardId) {
  const session = learnUi.drills.playable;
  if (session.result) {
    return;
  }
  session.selected = session.selected.includes(cardId)
    ? session.selected.filter((id) => id !== cardId)
    : [...session.selected, cardId];
  renderAndFocus(`card-${cardId}`);
}

function validatePlayableDrill() {
  const session = learnUi.drills.playable;
  if (session.result || session.selected.length === 0) {
    return;
  }
  const result = gradePlayableDrill(session.question, session.selected);
  finishDrill("playable", result, result.correct ? "right" : "wrong");
}

function resolveBiddingDrill() {
  const session = learnUi.drills.bidding;
  if (!session.pending) {
    return;
  }
  const advice = biddingAdvice(biddingDrillGame(session.question), 0);
  const result = { ...gradeBiddingDrill(session.question, session.pending, advice), advice };
  finishDrill("bidding", result, result.verdict);
}

function answerBiddingDrill(bid) {
  const session = learnUi.drills.bidding;
  if (session.result || session.pending) {
    return;
  }
  session.pending = bid;
  render();
  deferWork(resolveBiddingDrill);
}

function answerCountingDrill(value) {
  const session = learnUi.drills.counting;
  if (session.result) {
    return;
  }
  const result = gradeCountingDrill(session.question, value);
  finishDrill("counting", result, result.correct ? "right" : "wrong");
}

function nextDrill() {
  const type = learnUi.view;
  if (!DRILL_TYPES.includes(type)) {
    return;
  }
  learnUi.drills[type].question = null;
  currentDrill(type);
  renderAndFocus("answer");
}

/* Exercises */

function renderPageCard(card, options = {}) {
  return renderCardButton(card, options).replace("<button", `<button data-focus-key="card-${escapeHtml(card.id)}"`);
}

function renderPageTrick(entries, playerCount) {
  const names = playerNamesForCount(playerCount);
  return `
    <ol class="pg-trick">
      ${entries
        .map(
          (entry) => `
            <li>
              ${entry.player === undefined ? "" : `<span class="pg-seat">${escapeHtml(names[entry.player])}</span>`}
              ${renderMiniCard(entry.card)}
              <span class="pg-card-name">${escapeHtml(cardName(entry.card))}</span>
            </li>
          `
        )
        .join("")}
    </ol>
  `;
}

function renderDrillHeader(type, title) {
  const record = state.stats.drills[type];
  const score = record.attempts
    ? t("pages.drill.score", {
        streak: record.streak,
        best: record.best,
        rate: successRate(record.successes, record.attempts),
      })
    : t("pages.drill.scoreFresh");
  return `
    <div class="pg-drill-head">
      <h3>${escapeHtml(title)}</h3>
      <p class="pg-score">${escapeHtml(score)}</p>
    </div>
  `;
}

function renderDrillVerdict(verdict) {
  const tone = { right: "success", wrong: "danger", defensible: "warning" }[verdict];
  return `
    <div class="pg-verdict pg-${tone}">
      <strong data-announce>${escapeHtml(t(`pages.drill.${verdict}`))}</strong>
      <button type="button" class="primary-button" data-action="drill-next" data-focus-key="next">${escapeHtml(t("pages.drill.next"))}</button>
    </div>
  `;
}

function renderPlayableDrill() {
  const { question, selected, result } = currentDrill("playable");
  return `
    <section class="pg-card pg-drill">
      ${renderDrillHeader("playable", t("pages.drill.playable.title"))}
      <h4>${escapeHtml(t("pages.drill.trick"))}</h4>
      ${renderPageTrick(question.trick, DRILL_SEAT_COUNT)}
      <h4>${escapeHtml(t("pages.drill.hand"))}</h4>
      ${result ? "" : `<p>${escapeHtml(t("pages.drill.playable.help"))}</p>`}
      <div class="hand pg-hand">
        ${question.hand
          .map((card) =>
            renderPageCard(card, {
              selected: selected.includes(card.id),
              disabled: Boolean(result),
              action: "drill-card",
              pressed: selected.includes(card.id),
            })
          )
          .join("")}
      </div>
      ${
        result
          ? `${renderDrillVerdict(result.correct ? "right" : "wrong")}
            <h4>${escapeHtml(t("pages.drill.playable.summary"))}</h4>
            <ul class="pg-corrections">
              ${result.cards
                .map((entry) => {
                  const note = entry.ok ? "" : t(entry.legal ? "pages.drill.playable.missed" : "pages.drill.playable.extra");
                  return `
                    <li class="${entry.ok ? "pg-ok" : "pg-miss"}">
                      <strong>${escapeHtml(cardName(entry.card))}</strong>
                      <span class="pg-tag ${entry.legal ? "pg-success" : "pg-danger"}">${escapeHtml(t(`pages.drill.playable.${entry.legal ? "legal" : "illegal"}`))}</span>
                      ${note ? `<em>${escapeHtml(note)}</em>` : ""}
                      <span>${escapeHtml(entry.reason)}</span>
                    </li>
                  `;
                })
                .join("")}
            </ul>`
          : `<button type="button" class="primary-button" data-action="drill-validate" data-focus-key="answer" ${selected.length ? "" : 'aria-disabled="true"'}>${escapeHtml(t("pages.drill.playable.validate", { count: selected.length }))}</button>`
      }
    </section>
  `;
}

function drillBidLabel(bid) {
  return bid === PASS_BID ? t("pages.drill.bidding.pass") : CONTRACTS[bid].name;
}

// Only what the hand holds.
function handSummary(stats) {
  const parts = ["trumps", "bouts", "kings"]
    .filter((key) => stats[key] > 0)
    .map((key) => t(`pages.drill.bidding.count.${key}`, { count: stats[key] }));
  return parts.length ? t("pages.drill.bidding.stats", { parts: parts.join(", ") }) : "";
}

function bidDifferenceText(difference) {
  return t(`pages.drill.bidding.differ.${difference.reason}`, {
    ...difference,
    best: drillBidLabel(difference.best),
    recommended: drillBidLabel(difference.recommended),
  });
}

function renderBiddingCorrection(result) {
  const cell = (value) => escapeHtml(value);
  return `
    <p>${cell(t("pages.drill.bidding.advice", { contract: drillBidLabel(result.recommended) }))}
      ${cell(handSummary(result.advice.stats))}</p>
    ${result.difference ? `<p class="pg-difference">${cell(bidDifferenceText(result.difference))}</p>` : ""}
    ${result.nearGap === null ? "" : `<p class="pg-near">${cell(t("pages.drill.bidding.near", { gap: result.nearGap }))}</p>`}
    <div class="pg-table-scroll">
      <table class="pg-table">
        <thead>
          <tr>
            <th scope="col">${cell(t("pages.drill.bidding.choice"))}</th>
            <th scope="col">${cell(t("pages.drill.bidding.success"))}</th>
            <th scope="col">${cell(t("pages.drill.bidding.value"))}</th>
          </tr>
        </thead>
        <tbody>
          ${result.choices
            .map((item) => {
              const marks = [
                item.id === result.choice ? t("pages.drill.bidding.yours") : "",
                item.id === result.recommended ? t("pages.drill.bidding.coach") : "",
                item.id === result.best ? t("pages.drill.bidding.best") : "",
              ].filter(Boolean);
              return `
                <tr class="${item.id === result.choice ? "pg-chosen" : ""}">
                  <th scope="row">${cell(drillBidLabel(item.id))}${marks.length ? ` <small>${cell(marks.join(", "))}</small>` : ""}</th>
                  <td>${item.success === null ? "-" : `${cell(Math.round(item.success * 100))} %`}</td>
                  <td>${cell(Math.round(item.value))}</td>
                </tr>
              `;
            })
            .join("")}
        </tbody>
      </table>
    </div>
    <p class="pg-hint">${cell(t("pages.drill.bidding.explain"))}</p>
    <h4>${cell(t("pages.drill.bidding.reasons"))}</h4>
    <ul class="pg-list">${result.advice.reasons.map((reason) => `<li>${cell(reason)}</li>`).join("")}</ul>
  `;
}

function renderBiddingDrill() {
  const { question, result, pending } = currentDrill("bidding");
  const names = playerNamesForCount(question.playerCount);
  const context = question.previousBid
    ? t("pages.drill.bidding.previous", {
        player: names[question.bidder],
        contract: CONTRACTS[question.previousBid].name,
      })
    : t("pages.drill.bidding.opening");
  const bids = [PASS_BID, ...nextContractOptions(question.previousBid)];
  return `
    <section class="pg-card pg-drill">
      ${renderDrillHeader("bidding", t("pages.drill.bidding.title"))}
      <p>${escapeHtml(t("pages.drill.bidding.table", { count: question.playerCount }))} ${escapeHtml(context)}</p>
      <ul class="hand pg-hand pg-hand-dense pg-hand-list" aria-label="${escapeHtml(t("pages.drill.hand"))}">
        ${question.hand.map((card) => `<li>${renderMiniCard(card)}</li>`).join("")}
      </ul>
      <div class="pg-answers">
        ${bids
          .map(
            (bid, position) => `
              <button type="button" class="ghost-button ${bid === (pending || result?.choice) ? "active" : ""}" data-action="drill-bid" data-bid="${escapeHtml(bid)}" data-focus-key="${position === 0 ? "answer" : `bid-${escapeHtml(bid)}`}" ${result || pending ? 'aria-disabled="true"' : ""}>${escapeHtml(drillBidLabel(bid))}</button>
            `
          )
          .join("")}
      </div>
      ${pending ? `<p data-announce>${escapeHtml(t("pages.drill.bidding.pending"))}</p>` : ""}
      ${result ? `${renderDrillVerdict(result.verdict)}${renderBiddingCorrection(result)}` : ""}
    </section>
  `;
}

function renderCountingDrill() {
  const { question, result } = currentDrill("counting");
  return `
    <section class="pg-card pg-drill">
      ${renderDrillHeader("counting", t("pages.drill.counting.title"))}
      ${renderPageTrick(question.trick.map((card) => ({ card })), DRILL_SEAT_COUNT)}
      <div class="pg-answers">
        ${question.options
          .map((value, position) => {
            const mark = !result
              ? ""
              : value === question.answer
                ? "pg-success"
                : value === result.value
                  ? "pg-danger"
                  : "";
            return `
              <button type="button" class="ghost-button ${mark}" data-action="drill-count" data-value="${escapeHtml(value)}" data-focus-key="${position === 0 ? "answer" : `count-${position}`}" ${result ? 'aria-disabled="true"' : ""}>${escapeHtml(t("pages.drill.counting.option", { points: pointsText(value) }))}</button>
            `;
          })
          .join("")}
      </div>
      ${
        result
          ? `${renderDrillVerdict(result.correct ? "right" : "wrong")}
            <h4>${escapeHtml(t("pages.drill.counting.summary"))}</h4>
            <ul class="pg-list">
              ${question.trick
                .map(
                  (card) =>
                    `<li>${escapeHtml(t("pages.drill.counting.card", { card: cardName(card), points: pointsText(card.points) }))}</li>`
                )
                .join("")}
            </ul>
            <p><strong>${escapeHtml(t("pages.drill.counting.total", { points: pointsText(question.answer) }))}</strong></p>`
          : ""
      }
    </section>
  `;
}

/* Lessons */

function lessonAnalyses(game) {
  return bestAnalysis(game, 0, LESSON_WORLDS, { seed: LESSON_SEED, worlds: LESSON_WORLDS });
}

function resetLesson() {
  state.learning.selectedCardId = null;
  state.learning.inspectedIllegalCard = null;
  state.learning.analyses = [];
  learnUi.lessonPending = false;
  learnUi.revealed = false;
}

function openScenario(index) {
  if (!SCENARIOS[index]) {
    return;
  }
  resetLesson();
  switchScenario(index);
}

// Shows the choice at once, then compares the cards. Without a card, the best one is revealed.
function analyzeLesson(cardId) {
  const index = state.learning.scenarioIndex;
  learnUi.lessonPending = true;
  state.learning.selectedCardId = cardId;
  state.learning.inspectedIllegalCard = null;
  state.learning.analyses = [];
  render();
  deferWork(() => completeLesson(index, cardId));
}

function completeLesson(index, cardId) {
  if (!learnUi.lessonPending || state.learning.scenarioIndex !== index) {
    return;
  }
  learnUi.lessonPending = false;
  const analyses = lessonAnalyses(createLessonGame(index));
  state.learning.analyses = analyses;
  if (cardId) {
    state.learning.selectedCardId = cardId;
    recordLearningAttempt(analyses, cardId);
  } else {
    learnUi.revealed = true;
    state.learning.selectedCardId = analyses[0]?.card.id || null;
    recordLessonReveal();
    state.stats.completedLessons += 1;
    saveProgress();
  }
  renderAndFocus(`card-${state.learning.selectedCardId}`);
}

function selectLessonCard(cardId) {
  const game = createLessonGame(state.learning.scenarioIndex);
  const hand = game.players[0].hand;
  const card = hand.find((item) => item.id === cardId);
  if (!card || learnUi.lessonPending) {
    return;
  }
  if (!legalCardsFor(game, 0).some((item) => item.id === cardId)) {
    resetLesson();
    state.learning.inspectedIllegalCard = {
      cardId,
      title: t("game.play.blockedTitle", { card: cardName(card) }),
      reason: illegalReason(card, hand, game.trick),
    };
    renderAndFocus(`card-${cardId}`);
    return;
  }
  learnUi.revealed = false;
  analyzeLesson(cardId);
}

function inspectLessonCard(cardId) {
  state.learning.selectedCardId = cardId;
  renderAndFocus(`card-${cardId}`);
}

function lessonVerdict(scenario, analyses, selectedId) {
  const advised = scenario.answers.map((id) => cardName(cardById(id))).join(t("pages.lesson.or"));
  if (learnUi.revealed) {
    return { tone: "success", text: t("pages.lesson.shown", { cards: advised }) };
  }
  const selected = analyses.find((analysis) => analysis.card.id === selectedId);
  const card = cardName(selected.card);
  if (scenario.answers.includes(selectedId)) {
    return { tone: "success", text: t("pages.lesson.good", { card }) };
  }
  const gap = analyses[0].score - selected.score;
  const quality = selected.equivalent ? "tied" : gap <= CLOSE_GAP ? "close" : gap <= PLAYABLE_GAP ? "weaker" : "costly";
  return {
    tone: quality === "costly" ? "danger" : "warning",
    text: `${t(`pages.lesson.${quality}`, { card })} ${t("pages.lesson.other", { cards: advised })}`,
  };
}

function renderLessonResult(scenario) {
  if (learnUi.lessonPending) {
    return `<p data-announce>${escapeHtml(t("pages.lesson.pending"))}</p>`;
  }
  const { analyses, selectedCardId } = state.learning;
  if (!analyses.some((analysis) => analysis.card.id === selectedCardId)) {
    return "";
  }
  const verdict = lessonVerdict(scenario, analyses, selectedCardId);
  const next = state.learning.scenarioIndex + 1;
  return `
    <div class="pg-verdict pg-${verdict.tone}">
      <div data-announce>
        <strong>${escapeHtml(verdict.text)}</strong>
        <p>${escapeHtml(scenario.why)}</p>
      </div>
      ${
        next < SCENARIOS.length
          ? `<button type="button" class="primary-button" data-action="switch-scenario" data-index="${next}">${escapeHtml(t("pages.lesson.next"))}</button>`
          : ""
      }
    </div>
    ${renderAnalysisPanel(analyses, selectedCardId, t("pages.analysis.lesson"), "learn")}
  `;
}

function renderLessons() {
  const index = state.learning.scenarioIndex;
  const scenario = SCENARIOS[index];
  const game = createLessonGame(index);
  const hand = game.players[0].hand;
  const legal = new Set(legalCardsFor(game, 0).map((card) => card.id));
  const inspected = state.learning.inspectedIllegalCard;
  const contract =
    game.taker === 0
      ? t("pages.lesson.contractYou", { contract: game.contract.name })
      : t("pages.lesson.contract", { contract: game.contract.name, taker: playerName(game, game.taker) });
  const position = scenario.history
    ? ` ${t("pages.lesson.left", { trick: game.trickNumber, total: game.totalTricks, count: hand.length })}`
    : "";

  return `
    <div class="pg-lessons">
      <nav class="pg-scenarios" aria-label="${escapeHtml(t("pages.lesson.list"))}">
        ${SCENARIOS.map(
          (item, itemIndex) => `
            <button type="button" class="pg-row ${itemIndex === index ? "active" : ""}" data-action="switch-scenario" data-index="${itemIndex}" data-focus-key="scenario-${itemIndex}" ${itemIndex === index ? 'aria-current="true"' : ""}>
              <strong>${escapeHtml(item.title)}</strong>
              <span>${escapeHtml(t(`content.camp.${item.camp}`))} · ${escapeHtml(item.difficulty)}</span>
            </button>
          `
        ).join("")}
      </nav>
      <section class="pg-card pg-drill">
        <div class="pg-drill-head">
          <h3>${escapeHtml(scenario.title)}</h3>
          <p>
            <span class="pg-tag">${escapeHtml(t(`content.camp.${scenario.camp}`))}</span>
            <span class="pg-tag">${escapeHtml(scenario.focus)}</span>
          </p>
        </div>
        <p>${escapeHtml(scenario.lesson)}</p>
        <p class="pg-hint">${escapeHtml(contract + position)}</p>
        <h4>${escapeHtml(t("pages.drill.trick"))}</h4>
        ${game.trick.length ? renderPageTrick(game.trick, game.players.length) : `<p class="pg-hint">${escapeHtml(scenario.goal)}</p>`}
        <h4>${escapeHtml(t("pages.drill.hand"))}</h4>
        <p><strong>${escapeHtml(t("pages.lesson.goal"))}</strong> ${escapeHtml(scenario.goal)} ${escapeHtml(t("pages.lesson.pick"))}</p>
        <div class="hand pg-hand">
          ${hand
            .map((card) =>
              renderPageCard(card, {
                selected: state.learning.selectedCardId === card.id,
                legal: legal.has(card.id),
                best: state.learning.analyses[0]?.card.id === card.id,
                inspected: inspected?.cardId === card.id,
                action: "lesson-card",
                title: legal.has(card.id) ? cardName(card) : illegalReason(card, hand, game.trick),
              })
            )
            .join("")}
        </div>
        ${inspected ? `<div class="pg-verdict pg-danger"><div data-announce><strong>${escapeHtml(inspected.title)}</strong><p>${escapeHtml(inspected.reason)}</p></div></div>` : ""}
        <div class="pg-buttons">
          <button type="button" class="ghost-button" data-action="lesson-reveal">${escapeHtml(t("pages.lesson.reveal"))}</button>
          ${state.learning.selectedCardId ? `<button type="button" class="ghost-button" data-action="switch-scenario" data-index="${index}">${escapeHtml(t("pages.lesson.retry"))}</button>` : ""}
        </div>
        ${renderLessonResult(scenario)}
      </section>
    </div>
  `;
}

function renderLearningMode() {
  const views = { lessons: renderLessons, playable: renderPlayableDrill, bidding: renderBiddingDrill, counting: renderCountingDrill };
  return `
    <div class="pg-page pg-learn">
      <h2>${escapeHtml(t("pages.learn.title"))}</h2>
      <nav class="pg-tabs" aria-label="${escapeHtml(t("pages.learn.tabs.label"))}">
        ${LEARN_VIEWS.map(
          (view) => `
            <button type="button" class="pg-tab ${learnUi.view === view ? "active" : ""}" data-action="learn-view" data-view="${view}" data-focus-key="view-${view}" ${learnUi.view === view ? 'aria-current="page"' : ""}>${escapeHtml(t(`pages.learn.tabs.${view}`))}</button>
          `
        ).join("")}
      </nav>
      ${views[learnUi.view]()}
    </div>
  `;
}

// Also shown in the side panel of a game, with a hint in place of a lesson.
function renderAnalysisPanel(analyses, selectedId, title, context) {
  if (!analyses || analyses.length === 0) {
    return "";
  }

  const selected = analyses.find((analysis) => analysis.card.id === selectedId) || analyses[0];
  const best = analyses[0];
  const selectedIsBest = selected.card.id === best.card.id;
  const comparison = selectedIsBest
    ? t("pages.analysis.isBest")
    : selected.equivalent
      ? t("pages.analysis.equivalent", { card: cardName(best.card) })
      : t("pages.analysis.better", { card: cardName(best.card), best: best.score, score: selected.score });
  const rates = (analysis) =>
    t("pages.analysis.rates", {
      camp: Math.round((analysis.teamWinRate ?? analysis.winRate) * 100),
      card: Math.round(analysis.winRate * 100),
      points: formatPoints(analysis.averageTeamSwing ?? analysis.averageSwing),
    });
  const candidateAction = context === "game" ? "select-game-hint" : "lesson-inspect";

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
            <span>${escapeHtml(t(context === "learn" ? "pages.analysis.yours" : "pages.analysis.inspected"))}</span>
            <strong>${escapeHtml(cardName(selected.card))}</strong>
          </div>
          <div class="analysis-card ${selectedIsBest ? "success-analysis" : ""}">
            <span>${escapeHtml(t(selectedIsBest ? "pages.analysis.verdict" : "pages.analysis.best"))}</span>
            <strong>${escapeHtml(selectedIsBest ? t("pages.analysis.optimal") : cardName(best.card))}</strong>
            <p>${escapeHtml(comparison)}</p>
          </div>
        </div>

        <div class="hint-card best-hint analysis-verdict">
          <div class="verdict-line">
            <strong>${escapeHtml(t("pages.analysis.score", { score: selected.score }))}</strong>
            <span>${escapeHtml(rates(selected))}</span>
          </div>
          <div class="meter" aria-label="${escapeHtml(t("pages.analysis.meter", { score: selected.score }))}">
            <span style="--value: ${escapeHtml(selected.score)}%"></span>
          </div>
          ${
            Number.isFinite(selected.contractRate)
              ? `<p>${escapeHtml(t("pages.analysis.contract", { rate: Math.round(selected.contractRate * 100) }))}</p>`
              : ""
          }
        </div>

        <div class="reason-block">
          <h4>${escapeHtml(t("pages.analysis.why"))}</h4>
          <ul class="reason-list">
            ${selected.reasons.map((reason) => `<li>${escapeHtml(reason)}</li>`).join("")}
          </ul>
        </div>

        <details class="candidate-details">
          <summary>${escapeHtml(t("pages.analysis.compare"))}</summary>
          <div class="analysis-list">
            ${analyses
              .slice(0, 7)
              .map(
                (analysis) => `
                <button type="button" class="candidate-row ${analysis.card.id === selected.card.id ? "active" : ""}" data-action="${candidateAction}" data-card-id="${escapeHtml(analysis.card.id)}">
                  <span class="candidate-rank">${escapeHtml(cardShort(analysis.card))}</span>
                  <span>
                    ${escapeHtml(analysis.headline)}
                    <small>${escapeHtml(rates(analysis))}</small>
                  </span>
                  <span class="score-badge">${escapeHtml(analysis.score)}</span>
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
  "learn-view": (element) => {
    showTraining(element.dataset.view);
    renderAndFocus(`view-${element.dataset.view}`);
  },
  "open-training": (element) => openTraining(element.dataset.view),
  "drill-card": (element) => toggleDrillCard(element.dataset.cardId),
  "drill-validate": () => validatePlayableDrill(),
  "drill-bid": (element) => answerBiddingDrill(element.dataset.bid),
  "drill-count": (element) => answerCountingDrill(Number(element.dataset.value)),
  "drill-next": () => nextDrill(),
  "lesson-card": (element) => selectLessonCard(element.dataset.cardId),
  "lesson-inspect": (element) => inspectLessonCard(element.dataset.cardId),
  "lesson-reveal": () => analyzeLesson(null),
  "switch-scenario": (element) => openScenario(Number(element.dataset.index)),
});
