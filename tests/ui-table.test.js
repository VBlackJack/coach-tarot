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

const app = loadApp();
const run = (code) => vm.runInContext(code, app);
const state = run("state");
const tableState = run("tableState");
const ART_DIR = "assets/cards";
const TABS = ["coach", "score", "history", "settings"];

const html = () => app.document.querySelector("#app").innerHTML;
const count = (text, pattern) => (text.match(pattern) || []).length;
const handIds = () =>
  Array.from((html().split('class="hand-fan')[1] || "").split('data-region="panel"')[0].matchAll(/data-card-id="([^"]+)"/g), (m) => m[1]);
const primaryCount = () => count(html().split('data-region="dialog"')[0], /class="primary-button"/g);

// ---- card images ----
const listed = Array.from(run("CARD_ART"));
const present = fs.readdirSync(path.join(ROOT, ART_DIR)).map((file) => file.replace(/\.webp$/, ""));
assert.deepStrictEqual([...listed].sort(), [...present].sort(), "CARD_ART should list exactly the card images");
const serviceWorker = fs.readFileSync(path.join(ROOT, "service-worker.js"), "utf8");
for (const name of listed) {
  assert(serviceWorker.includes(`"./${ART_DIR}/${name}.webp"`), `${name} should be precached`);
}
for (const icon of fs.readdirSync(path.join(ROOT, "icons"))) {
  assert(serviceWorker.includes(`"./icons/${icon}"`), `${icon} should be precached`);
}
assert(app.cardArtUrl(app.cardById("hearts-R")).endsWith("hearts-r.webp"));
assert(app.cardArtUrl(app.cardById("trump-5")).endsWith("/trump.webp"));
assert.strictEqual(app.cardArtUrl(app.cardById("hearts-4")), null, "number cards keep their drawn face");
assert(app.renderCardButton(app.cardById("trump-5")).includes('class="trump-disc">5<'));

// ---- every phase of full deals ----
const seen = new Set();

// Renders the current game under every tab and checks what holds in any phase.
function check(game, label) {
  seen.add(game.phase);
  for (const tab of TABS) {
    state.settings.sidePanel = tab;
    app.render();
    const page = html();
    assert(!/\bundefined\b|\bNaN\b|\bnull\b|\[object/.test(page), `${label} ${game.phase} ${tab}: broken value`);
    assert.deepStrictEqual(Array.from(run("MISSING_MESSAGES")), [], `${label} ${game.phase} ${tab}: missing texts`);
    assert(!/\bVous (joue|remporte|réussit|chute|tient|passe|annonce|prend|appelle|écarte|a) /.test(page), `${label} ${game.phase} ${tab}: verb`);
    assert(primaryCount() <= 1, `${label} ${game.phase} ${tab}: more than one primary button`);
    assert.strictEqual(count(page, /<h1[\s>]/g), 1, `${label} ${game.phase}: one h1`);
    assert.strictEqual(count(page, /<main[\s>]/g), 1, `${label} ${game.phase}: one main`);
  }
  assert.deepStrictEqual(
    handIds().sort(),
    Array.from(game.players[0].hand, (card) => card.id).sort(),
    `${label} ${game.phase}: the hand shows every card`
  );
  if (["dog", "reveal", "discard", "ended", "passedOut", "cancelled"].includes(game.phase)) {
    assert.strictEqual(primaryCount(), 1, `${label} ${game.phase}: exactly one primary button`);
  }
}

function deal(playerCount) {
  state.mode = "versus";
  state.settings.playerCount = playerCount;
  state.settings.coachMode = "full";
  state.games.versus = app.dealMatchGame("versus", playerCount);
  return state.games.versus;
}

function bid(game, taker, contractId = "garde") {
  while (game.phase === "bidding") {
    assert(app.applyBid(game, game.bidding.currentPlayer === taker ? contractId : "pass"));
  }
}

let sawBlocked = false;
let sawCollect = false;

function playToEnd(game, label) {
  let checkedPlaying = false;
  while (game.phase === "playing") {
    if (game.trickComplete) {
      app.render();
      assert(html().includes('data-action="collect-trick"'), "a full trick can be collected at once");
      if (!sawCollect) {
        check(game, `${label} trick`);
        sawCollect = true;
      }
      app.collectTrick();
      continue;
    }
    const seat = game.currentPlayer;
    const legal = app.legalCardsFor(game, seat);
    if (seat === 0) {
      if (!checkedPlaying) {
        app.requestHint();
        check(game, label);
        assert(game.hint.length > 0, "the advice should be computed");
        checkedPlaying = true;
      }
      const blocked = game.players[0].hand.find((card) => !legal.some((item) => item.id === card.id));
      if (blocked && !sawBlocked) {
        app.playUserCard(blocked.id);
        const button = new RegExp(`<button [^>]*data-card-id="${blocked.id}"[^>]*>`).exec(html())[0];
        assert(button.includes(`aria-label="${app.cardName(blocked)}"`), "a blocked card keeps its name");
        assert(button.includes('aria-disabled="true"') && button.includes("aria-describedby"));
        assert(!/\sdisabled[\s>]/.test(button), "a blocked card stays focusable");
        assert(html().includes(app.escapeHtml(game.inspectedIllegalCard.reason)), "the rule is shown");
        sawBlocked = true;
      }
      app.playUserCard(legal[0].id);
      assert(game.pendingUserReview || game.trickComplete || game.trickNumber > 1, "the card is reviewed");
    } else {
      assert(app.playCard(game, seat, legal[0].id));
    }
  }
}

for (const playerCount of [3, 4, 5]) {
  for (const taker of [0, 1]) {
    const label = `${playerCount}p taker ${taker}`;
    let game = deal(playerCount);
    while (game.phase !== "bidding") {
      game = deal(playerCount);
    }
    check(game, label);
    bid(game, taker);
    if (game.phase === "call") {
      check(game, label);
      app.callCard(app.callableCards(game, 0)[0]);
    }
    if (game.phase === "dog") {
      check(game, label);
      app.takeDog();
      check(game, label);
      app.applyDiscardSuggestion();
      assert.strictEqual(game.selectedDiscard.length, game.dogSize);
      check(game, label);
      app.confirmDiscard();
    } else {
      assert.strictEqual(game.phase, "reveal");
      check(game, label);
      app.continueAfterReveal();
    }
    assert.strictEqual(game.phase, "playing");
    playToEnd(game, label);
    assert.strictEqual(game.phase, "ended");
    check(game, label);
    assert(html().includes("Bilan de partie") && html().includes('data-action="start-comparison"'));
  }
}
assert(sawBlocked && sawCollect, "the deals should meet a blocked card and a full trick");

const passed = deal(4);
while (passed.phase === "bidding") {
  app.applyBid(passed, "pass");
}
check(passed, "passed out");
const cancelled = deal(4);
cancelled.phase = "cancelled";
cancelled.cancelled = { reason: "petitSec", player: 1 };
check(cancelled, "petit sec");
for (const phase of ["bidding", "call", "dog", "reveal", "discard", "playing", "ended", "passedOut", "cancelled"]) {
  assert(seen.has(phase), `phase ${phase} should have been rendered`);
}

// ---- comparison with the program ----
const compared = deal(4);
bid(compared, 0);
app.takeDog();
app.applyDiscardSuggestion();
app.confirmDiscard();
playToEnd(compared, "comparison");
let queued = [];
app.window.setTimeout = (callback) => queued.push(callback);
app.startComparison();
assert(html().includes('data-action="cancel-comparison"'), "a running comparison can be cancelled");
while (queued.length) {
  queued.shift()();
}
assert(html().includes("Sur cette donne, le coach a joué votre main 12 fois"));
app.window.setTimeout = () => 0;

// ---- narrow layout ----
app.window.matchMedia = (query) => ({ matches: query === run("NARROW_QUERY") });
const narrow = deal(4);
bid(narrow, 0);
app.takeDog();
app.applyDiscardSuggestion();
check(narrow, "narrow discard");
assert(html().includes("Coach : écart proposé") && html().includes('data-action="open-why"'));
app.confirmDiscard();
while (narrow.currentPlayer !== 0 || narrow.trickComplete) {
  if (narrow.trickComplete) {
    app.collectTrick();
  } else {
    app.playCard(narrow, narrow.currentPlayer, app.legalCardsFor(narrow, narrow.currentPlayer)[0].id);
  }
}
app.requestHint();
assert(!tableState.sheetOpen, "a hint does not cover the hand");
assert(/Coach : [^<]+, \d+ % de chances de gagner la donne/.test(html()), "the advice is one line " + /id="action-message">[^<]*/.exec(html()) + JSON.stringify(narrow.hint?.[0]?.contractRate) + narrow.phase);
const advisedScore = narrow.hint[0].score;
app.playUserCard(narrow.hint[0].card.id);
assert.strictEqual(narrow.pendingUserReview.played.score, advisedScore, "the review reuses the advice");
assert.strictEqual(narrow.pendingUserReview.best.score, advisedScore);
app.window.matchMedia = undefined;

// A deal kept from an old save cannot be replayed.
narrow.initialDeal = null;
narrow.phase = "ended";
narrow.finalScore = compared.finalScore;
app.render();
assert(!html().includes('data-action="replay-deal"') && !html().includes('data-action="start-comparison"'));

// ---- confirmation ----
const running = deal(4);
app.applyBid(running, "pass");
app.restartCurrent();
assert(state.pendingConfirmation, "leaving a deal in progress asks first");
assert(html().includes('<dialog class="confirm-dialog"') && html().includes("Continuer la donne"));
assert.strictEqual(primaryCount(), 0, "the dialog adds no primary button");
app.cancelPendingAction();
assert(!state.pendingConfirmation && state.games.versus.id === running.id && !html().includes("<dialog"));
app.restartCurrent();
app.confirmPendingAction();
assert.notStrictEqual(state.games.versus.id, running.id, "confirming deals again");
assert(tableState.gameId === state.games.versus.id);

console.log("ui-table.test.js: OK");
