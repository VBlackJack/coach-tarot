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

const assert = require("assert");
const vm = require("vm");
const { loadApp } = require("./helpers/load-app");

const SEEDS = [11, 222, 3333];
const CHECK_WORLDS = 100;
const NO_TIME_LIMIT = 1e9;
// Coach score gap still read as close to the best card.
const CLOSE_GAP = 6;
const ORIGINAL_COUNT = 5;
const BROKEN_TEXT = /undefined|NaN|\[object|(?:pages|content|game|coach|table)\.[a-z][A-Za-z]*\./;

const app = loadApp();
const run = (code) => vm.runInContext(code, app);
const scenarios = run("SCENARIOS");
const lessons = run("STRATEGY_LESSONS");
const state = run("state");
const ids = (cards) => Array.from(cards, (card) => card.id);

assert.strictEqual(scenarios.length, 9, "five rule situations and four defence ones");
assert.deepStrictEqual(
  Array.from(scenarios.slice(0, ORIGINAL_COUNT), (item) => item.id),
  ["follow", "cut", "climb", "discard", "control"],
  "the first scenarios keep their places"
);

scenarios.forEach((scenario, index) => {
  const context = `scenario ${scenario.id}`;
  const game = app.createLessonGame(index);
  const legal = ids(app.legalCardsFor(game, 0));
  assert(scenario.answers.every((id) => legal.includes(id)), `${context}: the advised cards should be playable`);
  assert.strictEqual(scenario.camp, game.players[0].team, `${context}: camp of the user`);

  // The table order leads to the user.
  scenario.trick.forEach((entry, position) => {
    assert.strictEqual(entry.player, (scenario.leader + position) % 4, `${context}: play order`);
  });
  if (scenario.trick.length) {
    assert.strictEqual((scenario.leader + scenario.trick.length) % 4, 0, `${context}: the user plays next`);
  }

  const all = [...scenario.hands.flat(), ...scenario.trick.map((entry) => entry.card)];
  if (scenario.history) {
    all.push(...scenario.discard, ...scenario.history.flatMap(([, cards]) => cards));
    assert.strictEqual(all.length, 78, `${context}: a complete deal`);
    checkHistory(scenario, context);
  }
  assert.strictEqual(new Set(all).size, all.length, `${context}: no card twice`);
  if (scenario.history) {
    const taken = game.players.reduce((sum, player) => sum + player.points, 0);
    const played = scenario.discard.length + scenario.history.length * game.players.length;
    assert.strictEqual(game.players.flatMap((player) => Array.from(player.won)).length, played, `${context}: tricks kept`);
    assert(taken > 0, `${context}: points already taken`);
    assert(scenario.dog.every((id) => all.includes(id)), `${context}: the dog belongs to the deal`);
  }

  for (const seed of scenario.history ? SEEDS : SEEDS.slice(0, 1)) {
    const analyses = app.bestAnalysis(game, 0, CHECK_WORLDS, { seed, worlds: CHECK_WORLDS, maxMs: NO_TIME_LIMIT });
    const advised = analyses.filter((analysis) => scenario.answers.includes(analysis.card.id));
    assert(
      advised.some((analysis) => analysis.equivalent || analyses[0].score - analysis.score <= CLOSE_GAP),
      `${context}, seed ${seed}: the coach should agree with the lesson, got ${analyses[0].card.id}`
    );
    if (scenario.history) {
      assert(
        advised.some((analysis) => analysis === analyses[0] || analysis.equivalent),
        `${context}, seed ${seed}: the advised card should be the best or equivalent to it`
      );
    }
  }
});

// The King lesson is only visible if the wrong card changes the fate of the deal.
const KING_STAKE = 0.15;
const kingIndex = Array.from(scenarios, (item) => item.id).indexOf("keepKing");
for (const seed of SEEDS) {
  const analyses = app.bestAnalysis(app.createLessonGame(kingIndex), 0, CHECK_WORLDS, {
    seed,
    worlds: CHECK_WORLDS,
    maxMs: NO_TIME_LIMIT,
  });
  const rate = (id) => analyses.find((analysis) => analysis.card.id === id).contractRate;
  assert(rate("spades-4") - rate("spades-R") >= KING_STAKE, `keepKing, seed ${seed}: the stake should show`);
}

// Every past card was legal when it was played.
function checkHistory(scenario, context) {
  const taker = scenario.taker;
  const hands = scenario.hands.map((hand) => [...hand]);
  for (const [leader, cards] of scenario.history) {
    cards.forEach((id, offset) => hands[(leader + offset) % 4].push(id));
  }
  for (const entry of scenario.trick) {
    hands[entry.player].push(entry.card);
  }
  assert(hands.every((hand) => hand.length === 18), `${context}: 18 cards each`);
  assert(taker > 0 && scenario.discard.length === 6, `${context}: taker and discard`);

  const tricks = [...scenario.history, [scenario.leader, scenario.trick.map((entry) => entry.card)]];
  for (const [leader, cards] of tricks) {
    const trick = [];
    cards.forEach((id, offset) => {
      const player = (leader + offset) % 4;
      const held = hands[player].map(app.cardById);
      assert(ids(app.getLegalCards(held, trick)).includes(id), `${context}: ${id} should have been legal`);
      hands[player].splice(hands[player].indexOf(id), 1);
      trick.push({ player, card: app.cardById(id) });
    });
  }
}

for (const lesson of lessons) {
  assert(scenarios[lesson.scenario], `${lesson.id}: scenario`);
  assert.strictEqual(scenarios[lesson.scenario].camp, lesson.camp, `${lesson.id}: a situation of the same camp`);
}
assert(lessons.some((lesson) => lesson.camp === "defense"));

// Every page renders whole.
function checkPage(name, html) {
  const text = html.replace(/<[^>]*>/g, " ");
  assert(!BROKEN_TEXT.test(text), `${name}: ${BROKEN_TEXT.exec(text)?.[0]}`);
  assert(!html.includes("<main"), `${name} should not nest a main element`);
  assert.deepStrictEqual(Array.from(run("MISSING_MESSAGES")), [], `${name}: missing messages`);
  return html;
}

const first = checkPage("home, first visit", app.renderHomeMode());
assert(first.includes('data-action="home-start"'));
assert(!first.includes("Votre progression"), "nothing to show yet");
checkPage("strategy", app.renderStrategyMode());

for (const type of ["playable", "bidding", "counting"]) {
  app.showTraining(type);
  checkPage(`${type} before`, app.renderLearningMode());
  const session = run(`learnUi.drills.${type}`);
  if (type === "playable") {
    app.toggleDrillCard(session.question.hand[0].id);
    app.validatePlayableDrill();
  } else if (type === "bidding") {
    app.answerBiddingDrill("pass");
    checkPage("bidding pending", app.renderLearningMode());
    app.resolveBiddingDrill();
  } else {
    app.answerCountingDrill(session.question.options[0]);
  }
  assert(session.result, `${type} should be graded`);
  checkPage(`${type} after`, app.renderLearningMode());
  app.nextDrill();
  assert(!session.result, `${type} should move on to a new question`);
  assert.strictEqual(state.stats.drills[type].attempts, 1);
}

app.showTraining("lessons");
scenarios.forEach((scenario, index) => {
  app.openScenario(index);
  checkPage(`lesson ${scenario.id} before`, app.renderLearningMode());
  const hand = app.createLessonGame(index).players[0].hand;
  for (const card of hand) {
    app.selectLessonCard(card.id);
    app.completeLesson(index, state.learning.selectedCardId);
  }
  app.selectLessonCard(scenario.answers[0]);
  app.completeLesson(index, scenario.answers[0]);
  const after = checkPage(`lesson ${scenario.id} after`, app.renderLearningMode());
  assert(after.includes("analysis-summary"), `lesson ${scenario.id} should show the analysis`);
  app.analyzeLesson(null);
  app.completeLesson(index, null);
  checkPage(`lesson ${scenario.id} revealed`, app.renderLearningMode());
});

state.games.versus = app.createNewGame("versus", 4);
Object.assign(state.stats, { gamesFinished: 2, userWins: 1 });
const resumed = checkPage("home, deal in progress", app.renderHomeMode());
assert(resumed.includes("Continuer la donne") && resumed.includes("Votre progression"));
assert.strictEqual(resumed.split('class="primary-button').length - 1, 1, "one primary action");

const hostileApp = loadApp({
  localStorage: {
    getItem: () =>
      JSON.stringify({
        stats: {
          gamesFinished: 1,
          userWins: "<script>alert(1)</script>",
          drills: { playable: { attempts: '<img src=x onerror="alert(1)">', best: "<b>" }, bidding: null },
        },
      }),
    setItem: () => {},
  },
});
for (const html of [hostileApp.renderHomeMode(), hostileApp.renderLearningMode()]) {
  assert(!/<img src=x|<script|<b>/.test(html), "hostile statistics should be neutralised");
}

console.log("content.test.js: OK");
