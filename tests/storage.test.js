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
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { loadApp, ROOT } = require("./helpers/load-app");

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
  };
}

function start(storage = memoryStorage(), seed) {
  const app = loadApp({ localStorage: storage, seed });
  const run = (code) => vm.runInContext(code, app);
  return { app, run, state: run("state"), storage };
}

const plain = (value) => JSON.parse(JSON.stringify(value));

// Seat `taker` takes `contractId`, everybody else passes.
function takeContract(app, game, taker, contractId) {
  while (game.phase === "bidding") {
    assert(app.applyBid(game, game.bidding.currentPlayer === taker ? contractId : "pass"));
  }
}

function playOut(app, game) {
  while (game.phase === "playing") {
    if (game.trickComplete) {
      app.resolveTrick(game);
    } else {
      assert(app.playCard(game, game.currentPlayer, app.legalCardsFor(game, game.currentPlayer)[0].id));
    }
  }
}

const GAMES_KEY = "coach-tarot-games-v3";
const PROGRESS_KEY = "coach-tarot-progress-v2";
const FIELDS = [
  "dealer", "phase", "cancelled", "bidding", "revealedDog", "shownDiscard", "calledCard", "calledPlayer",
  "partnerRevealed", "handfuls", "slam", "initialDeal", "replay", "taker", "leader", "currentPlayer",
];

function roundTrip(app, game, label) {
  const storage = memoryStorage();
  const writer = start(storage);
  writer.state.games.versus = game;
  writer.app.saveProgress();
  const restored = start(storage).state.games.versus;
  assert(restored, `${label}: the deal should be restored`);
  for (const field of FIELDS) {
    assert.deepStrictEqual(plain(restored[field] ?? null), plain(game[field] ?? null), `${label}: ${field}`);
  }
  assert.deepStrictEqual(
    plain(restored.players.map((player) => [player.hand.length, player.points])),
    plain(game.players.map((player) => [player.hand.length, player.points])),
    `${label}: piles`
  );
}

const { app, state } = start();
const fresh = (playerCount) => {
  state.settings.playerCount = playerCount;
  state.matches.versus = null;
  return app.dealMatchGame("versus", playerCount);
};

let game = fresh(5);
roundTrip(app, game, "bidding");
takeContract(app, game, 0, "petite");
assert.strictEqual(game.phase, "call");
roundTrip(app, game, "call");
app.applyCall(game, app.callableCards(game, 0)[0]);
assert.strictEqual(game.phase, "dog");
roundTrip(app, game, "dog");
game.players[0].hand.push(...game.dog.splice(0));
game.phase = "discard";
roundTrip(app, game, "discard");
app.autoDiscardForTaker(game);
game.phase = "playing";
for (let index = 0; index < 7; index += 1) {
  if (game.trickComplete) {
    app.resolveTrick(game);
  }
  app.playCard(game, game.currentPlayer, app.legalCardsFor(game, game.currentPlayer)[0].id);
}
roundTrip(app, game, "playing");
playOut(app, game);
roundTrip(app, game, "ended");

game = fresh(4);
takeContract(app, game, 2, "garde");
assert.strictEqual(game.phase, "reveal");
roundTrip(app, game, "reveal");
game = fresh(4);
takeContract(app, game, -1, "pass");
roundTrip(app, game, "passedOut");
game = fresh(4);
game.phase = "cancelled";
game.cancelled = { reason: "petitSec", player: 2 };
roundTrip(app, game, "cancelled");

// Hostile values are dropped or bounded.
const hostile = JSON.parse(JSON.stringify(app.cloneGame(fresh(4))));
Object.assign(hostile, {
  dealer: 99,
  phase: "playing",
  taker: 1,
  contract: { id: "garde" },
  calledPlayer: -3,
  slam: "<script>",
  revealedDog: ["nope", { id: "trump-2" }],
  shownDiscard: ["hearts-1", "trump-3"],
  handfuls: [{ player: 9, bonus: 20 }, { player: 1, bonus: 12345 }, { player: 1, bonus: 30, level: "<img>", cards: ["x"] }],
  initialDeal: { dealer: 0, hands: [["trump-1"]], dog: [] },
});
const loaded = start(
  memoryStorage({
    [GAMES_KEY]: JSON.stringify({
      version: 3,
      games: { versus: hostile },
      matches: { versus: { playerCount: 4, dealer: 12, totals: ["x"], deals: [{ taker: 40 }, null] } },
    }),
  })
).state;
const cleaned = loaded.games.versus;
assert.strictEqual(cleaned.dealer, 3);
assert.strictEqual(cleaned.calledPlayer, null);
assert.strictEqual(cleaned.slam, null);
assert.deepStrictEqual(plain(cleaned.revealedDog.map((item) => item.id)), ["trump-2"]);
assert.deepStrictEqual(plain(cleaned.shownDiscard.map((item) => item.id)), ["trump-3"]);
assert.deepStrictEqual(plain(cleaned.handfuls), [{ player: 1, level: "double poignée", bonus: 30, cards: [] }]);
assert(cleaned.initialDeal.hands.every((hand) => hand.length === 18), "the hostile initial deal is not kept");
assert.deepStrictEqual(plain(loaded.matches.versus.totals), [0, 0, 0, 0]);
assert.strictEqual(loaded.matches.versus.dealer, null);
assert.strictEqual(loaded.matches.versus.deals.length, 0);

// Cards that do not add up: the save disappears.
const loadCurrent = (changed) =>
  start(memoryStorage({ [GAMES_KEY]: JSON.stringify({ version: 3, games: { versus: changed }, matches: {} }) })).state
    .games.versus;
const saved = () => JSON.parse(JSON.stringify(app.cloneGame(fresh(4))));
const missing = saved();
missing.players[1].hand.pop();
assert.strictEqual(loadCurrent(missing), null, "a missing card");
const twice = saved();
twice.players[1].hand[0] = twice.players[2].hand[0];
assert.strictEqual(loadCurrent(twice), null, "a card held twice");
const uneven = saved();
uneven.players[1].hand.push(uneven.players[2].hand.pop());
assert.strictEqual(loadCurrent(uneven), null, "hand sizes that do not match the phase");
const unfinished = saved();
unfinished.trickComplete = true;
assert.strictEqual(loadCurrent(unfinished).trickComplete, false, "computed from the trick");

// Legacy saves: kept when playable, dealt again when the auction had started.
const legacy = (changes) => {
  const old = JSON.parse(JSON.stringify(app.cloneGame(fresh(4))));
  for (const field of ["dealer", "revealedDog", "shownDiscard", "initialDeal", "partnerRevealed"]) {
    delete old[field];
  }
  delete old.bidding.spoken;
  return { ...old, kind: "guided", ...changes(old) };
};
const loadLegacy = (guided) =>
  start(memoryStorage({ [PROGRESS_KEY]: JSON.stringify({ games: { guided } }) })).state.games.guided;

const started = legacy((old) => ({
  id: 70,
  bidding: { ...old.bidding, currentPlayer: 1, history: [{ player: 0, bid: "petite" }] },
}));
const redealt = loadLegacy(started);
assert.strictEqual(redealt.phase === "bidding" || redealt.phase === "cancelled", true);
assert.strictEqual(redealt.bidding.history.length, 0, "an auction already started is dealt again");

const untouched = legacy((old) => ({ id: 71, leader: 2, bidding: { ...old.bidding, currentPlayer: 0 } }));
const kept = loadLegacy(untouched);
assert.strictEqual(kept.id, 71);
assert.strictEqual(kept.dealer, 3);
assert.strictEqual(kept.leader, 0);
assert.strictEqual(kept.initialDeal.dog.length, 6, "the initial deal is rebuilt when every card is known");

// A deal in play: rebuilt for a hidden dog, unknown once an unrecorded dog was taken.
const inPlay = (contractId) => {
  const game = fresh(4);
  takeContract(app, game, 1, contractId);
  app.completeReveal(game);
  for (let index = 0; index < 9; index += 1) {
    if (game.trickComplete) {
      app.resolveTrick(game);
    }
    app.playCard(game, game.currentPlayer, app.legalCardsFor(game, game.currentPlayer)[0].id);
  }
  const old = JSON.parse(JSON.stringify(app.cloneGame(game)));
  delete old.initialDeal;
  delete old.revealedDog;
  return { original: game.initialDeal, loaded: loadLegacy({ ...old, kind: "guided" }) };
};
const sorted = (deal) => plain({ hands: deal.hands.map((hand) => [...hand].sort()), dog: [...deal.dog].sort() });
const hiddenDog = inPlay("gardeSans");
assert.deepStrictEqual(sorted(hiddenDog.loaded.initialDeal), sorted(hiddenDog.original));
assert.strictEqual(inPlay("garde").loaded.initialDeal, null);

const inDog = legacy(() => ({ id: 72, phase: "dog", taker: 0, contract: { id: "garde" } }));
const keptDog = loadLegacy(inDog);
assert.strictEqual(keptDog.id, 72);
assert.strictEqual(keptDog.revealedDog.length, 6);
assert.strictEqual(keptDog.replay, false);

// The coach gap is reset once, when its scale changes.
const oldStats = { cumulativeCoachGap: 120, analyzedGameChoices: 9, gamesFinished: 3 };
const statsStorage = memoryStorage({ [PROGRESS_KEY]: JSON.stringify({ stats: oldStats }) });
const upgraded = start(statsStorage);
assert.strictEqual(upgraded.state.stats.cumulativeCoachGap, 0);
assert.strictEqual(upgraded.state.stats.analyzedGameChoices, 0);
assert.strictEqual(upgraded.state.stats.gamesFinished, 3);
upgraded.state.stats.cumulativeCoachGap = 15;
upgraded.app.saveProgress();
assert.strictEqual(start(statsStorage).state.stats.cumulativeCoachGap, 15);

// Lesson statistics: the listed answers are right, once per attempt and never after a reveal.
const lessons = start(memoryStorage());
const lessonRun = (code) => vm.runInContext(code, lessons.app);
const answer = lessonRun("SCENARIOS[0].answers[0]");
const analyses = [{ card: { id: "other" }, score: 90 }, { card: { id: answer }, score: 10 }];
const counts = () => [lessons.state.stats.learningAttempts, lessons.state.stats.goodLearningChoices];
lessons.app.switchScenario(0);
lessons.app.recordLearningAttempt(analyses, answer);
lessons.app.recordLearningAttempt(analyses, answer);
assert.deepStrictEqual(counts(), [1, 1]);
lessons.app.switchScenario(0);
lessons.app.recordLearningAttempt(analyses, "other");
assert.deepStrictEqual(counts(), [2, 1], "the best score is not enough");
lessons.app.switchScenario(0);
lessons.app.recordLessonReveal();
lessons.app.recordLearningAttempt(analyses, answer);
assert.deepStrictEqual(counts(), [2, 1]);

lessons.app.switchScenario(0);
lessons.app.recordLearningAttempt(analyses, answer);
assert.deepStrictEqual(counts(), [2, 1], "a shown answer does not count after starting again");
lessons.app.switchScenario(1);
lessons.app.switchScenario(0);
lessons.app.recordLearningAttempt(analyses, answer);
assert.deepStrictEqual(counts(), [3, 2]);

// The offline cache is filled from the network, never from the HTTP cache.
const worker = { handlers: {}, added: null };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, "service-worker.js"), "utf8"), {
  self: { addEventListener: (type, handler) => (worker.handlers[type] = handler), skipWaiting: () => {} },
  caches: { open: () => ({ then: (use) => use({ addAll: (list) => (worker.added = list) }) }) },
  Request: class {
    constructor(url, options) {
      Object.assign(this, { url, cache: options.cache });
    }
  },
});
worker.handlers.install({ waitUntil: () => {} });
assert(worker.added.length > 0 && worker.added.every((request) => request.url && request.cache === "reload"));

// When the reloads are used up, the page says so.
function bootWith(retries) {
  const message = { hidden: true };
  const listeners = {};
  let reloads = 0;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, "src/boot.js"), "utf8"), {
    window: {
      addEventListener: (type, handler) => (listeners[type] = handler),
      sessionStorage: { getItem: () => String(retries), setItem: () => {}, removeItem: () => {} },
      location: { reload: () => (reloads += 1) },
      document: { getElementById: (id) => (id === "load-failure" ? message : null) },
    },
  });
  listeners.error({ target: { tagName: "SCRIPT" } });
  return { reloads, hidden: message.hidden };
}
assert.deepStrictEqual(bootWith(0), { reloads: 1, hidden: true });
assert.deepStrictEqual(bootWith(2), { reloads: 0, hidden: false });
assert(/<p id="load-failure"[^>]* hidden>/.test(fs.readFileSync(path.join(ROOT, "index.html"), "utf8")));

console.log("storage.test.js: OK");
