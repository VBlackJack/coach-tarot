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

const storage = memoryStorage();
let session = start(storage);
let { app, state } = session;

app.setMode("versus");
const first = state.games.versus;
assert.strictEqual(app.gameInProgress(first), false, "no bid yet");
assert.strictEqual(app.currentMatch().dealNumber, 1);
takeContract(app, first, 0, "gardeSans");
assert.strictEqual(app.gameInProgress(first), true);

// Destructive actions wait for a confirmation.
for (const action of [
  () => app.restartCurrent(),
  () => app.startNewGameMode("versus"),
  () => app.setPlayerCount(5),
  () => app.startNewMatch(),
  () => app.activateDogTestDeal(),
]) {
  action();
  assert(state.pendingConfirmation, "a deal in progress must be protected");
  assert.strictEqual(state.games.versus, first);
  app.cancelPendingAction();
  assert.strictEqual(state.pendingConfirmation, null);
}
assert.strictEqual(state.settings.playerCount, 4);
app.restartCurrent();
app.confirmPendingAction();
assert.notStrictEqual(state.games.versus, first);
assert.strictEqual(state.games.versus.dealer, app.nextPlayer(first.dealer, 4));
assert.strictEqual(app.currentMatch().dealNumber, 2);

// An ended deal adds one line, once, even after a reload.
const second = state.games.versus;
takeContract(app, second, 0, "gardeSans");
playOut(app, second);
assert.strictEqual(second.phase, "ended");
assert.strictEqual(app.gameInProgress(second), false);
const line = app.currentMatch().deals[0];
assert.strictEqual(app.currentMatch().deals.length, 1);
assert.strictEqual(line.dealNumber, 2);
assert.strictEqual(line.taker, 0);
assert.strictEqual(line.partner, null);
assert.strictEqual(line.contractId, "gardeSans");
assert.strictEqual(line.scores.reduce((sum, score) => sum + score, 0), 0);
assert.deepStrictEqual(plain(app.currentMatch().totals), plain(line.scores));
const totals = plain(app.currentMatch().totals);
const gamesFinished = state.stats.gamesFinished;
assert.strictEqual(gamesFinished, 1);
app.saveProgress();

session = start(storage);
({ app, state } = session);
app.setMode("versus");
app.recordMatchDeal(state.games.versus);
app.recordGameFinished(state.games.versus);
assert.strictEqual(app.currentMatch().deals.length, 1);
assert.strictEqual(state.stats.gamesFinished, gamesFinished);

// A replay uses the same cards and dealer and never counts.
const original = state.games.versus;
app.replayDeal();
const replay = state.games.versus;
assert.strictEqual(replay.replay, true);
assert.strictEqual(replay.dealer, original.dealer);
assert.deepStrictEqual(plain(replay.initialDeal), plain(original.initialDeal));
takeContract(app, replay, 1, "gardeContre");
playOut(app, replay);
assert.strictEqual(replay.phase, "ended");
assert.strictEqual(app.currentMatch().deals.length, 1);
assert.deepStrictEqual(plain(app.currentMatch().totals), totals);
assert.strictEqual(state.stats.gamesFinished, gamesFinished);

app.startNextDeal();
assert.strictEqual(state.games.versus.dealer, app.nextPlayer(original.dealer, 4), "rotation ignores the replay");
assert.strictEqual(app.currentMatch().dealNumber, 3);

// A recorded sheet keeps its table size, whatever was chosen on the home page.
playOut(app, (takeContract(app, state.games.versus, 0, "gardeSans"), state.games.versus));
const recorded = app.currentMatch().deals.length;
assert(recorded > 0);
state.settings.playerCount = 5;
app.startNextDeal();
assert.strictEqual(state.games.versus.players.length, 4);
assert.strictEqual(app.currentMatch().deals.length, recorded);

// Replacing a recorded sheet asks first, even between two deals.
playOut(app, (takeContract(app, state.games.versus, 0, "gardeSans"), state.games.versus));
for (const action of [
  () => app.startNewGameMode("versus"),
  () => app.startNewMatch(),
  () => app.setPlayerCount(3),
]) {
  action();
  assert.strictEqual(state.pendingConfirmation?.detailKey, "game.ui.confirmSheetDetail");
  app.cancelPendingAction();
  assert.strictEqual(app.currentMatch().playerCount, 4);
  assert(app.currentMatch().deals.length > 0);
}
assert.strictEqual(app.t("game.ui.confirmSheetDetail"), "La feuille de score de cette partie sera effacée.");

// Another table size starts another sheet.
app.setPlayerCount(5);
app.confirmPendingAction();
assert.strictEqual(app.currentMatch().playerCount, 5);
assert.strictEqual(app.currentMatch().deals.length, 0);
assert.strictEqual(state.games.versus.players.length, 5);
app.startNewMatch();
assert.strictEqual(app.currentMatch().dealNumber, 1);

// Nothing to lose: the dog test deal starts at once and stays off the sheet.
app.activateDogTestDeal();
assert.strictEqual(state.pendingConfirmation, null);
const testDeal = state.games.versus;
assert.strictEqual(testDeal.testDeal, "dog-easter-egg");
const counted = state.stats.gamesFinished;
takeContract(app, testDeal, 0, "gardeSans");
if (testDeal.phase === "call") {
  assert(app.applyCall(testDeal, app.callableCards(testDeal, 0)[0]));
}
playOut(app, testDeal);
assert.strictEqual(testDeal.phase, "ended");
assert.strictEqual(state.stats.gamesFinished, counted, "the test deal is not a statistic");
assert.strictEqual(app.currentMatch().deals.length, 0);

// A bid is ignored when the click was not aimed at the auction.
let clock = 1000000;
app.window.performance = { now: () => clock };
app.setPlayerCount(4);
const auction = state.games.versus;
assert.strictEqual(auction.bidding.currentPlayer, 0);
app.placeBid("gardeSans");
clock += 399;
app.placeBid("gardeSans");
assert.strictEqual(auction.bidding.history.length, 0, "too soon after the auction appeared");
clock += 1;
app.placeBid("gardeSans", { detail: 2 });
assert.strictEqual(auction.bidding.history.length, 0, "second click of a double click");
clock += 499;
app.placeBid("gardeSans", { detail: 12 });
assert.strictEqual(auction.bidding.history.length, 0, "still a series of clicks");
clock += 1;
app.placeBid("gardeSans", { detail: 13 });
assert.strictEqual(auction.bidding.history.length, 1);

// The call of a king is guarded in the same way.
app.setPlayerCount(5, { confirmed: true });
const five = state.games.versus;
takeContract(app, five, 0, "garde");
assert.strictEqual(five.phase, "call");
app.scheduleOpponents();
const king = app.callableCards(five, 0)[0];
app.callCard(king, { detail: 1 });
clock += 899;
app.callCard(king, { detail: 2 });
assert.strictEqual(five.phase, "call");
clock += 1;
app.callCard(king, { detail: 2 });
assert.notStrictEqual(five.phase, "call");

// The dialog names everything that is lost, and its buttons.
app.setPlayerCount(4, { confirmed: true });
takeContract(app, state.games.versus, 0, "gardeSans");
playOut(app, state.games.versus);
const keys = () => {
  const { detailKey, confirmKey, cancelKey } = state.pendingConfirmation;
  app.cancelPendingAction();
  return [detailKey, confirmKey, cancelKey].map((key) => app.t(key));
};
app.startNewMatch();
assert.deepStrictEqual(keys(), ["La feuille de score de cette partie sera effacée.", "Effacer la feuille", "Annuler"]);
app.startNextDeal();
takeContract(app, state.games.versus, 0, "gardeSans");
app.startNewMatch();
assert.deepStrictEqual(keys(), [
  "La feuille de score de cette partie sera effacée et la donne en cours sera perdue.",
  "Effacer la feuille",
  "Annuler",
]);
app.restartCurrent();
assert.deepStrictEqual(keys(), ["La donne en cours sera perdue.", "Abandonner la donne", "Continuer la donne"]);

// A tap is judged when it was made, however late it is handled.
const tap = (madeAfter, handledAfter, stamp) => {
  app.setPlayerCount(4, { confirmed: true });
  const game = state.games.versus;
  const shown = clock;
  clock = shown + handledAfter;
  app.placeBid("gardeSans", { detail: 1, timeStamp: stamp ?? shown + madeAfter });
  return game.bidding.history.length;
};
assert.strictEqual(tap(150, 850), 0, "made too soon, handled late");
assert.strictEqual(tap(600, 1300), 1);
assert.strictEqual(tap(-50, 850), 0, "made before the auction appeared");
// A time stamp from another origin never locks the button.
assert.strictEqual(tap(0, 850, 1.7e12), 1);
assert.strictEqual(tap(0, 850, 3), 1);

// The first game leaves the settings chosen on the home page.
Object.assign(state.settings, { opponentSpeed: "fast", coachMode: "review", cardSize: "normal", sidePanel: "actions" });
app.startFirstGame({ confirmed: true });
assert.strictEqual(state.settings.opponentSpeed, "fast");
assert.strictEqual(state.settings.coachMode, "review");
assert.strictEqual(state.settings.cardSize, "large");
assert.strictEqual(state.settings.sidePanel, "coach");
assert.strictEqual(state.games.guided.feedback, app.t("game.first.feedback"));

console.log("match.test.js: OK");
