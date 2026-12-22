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
reseed(1001);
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
  // A petit sec cancels a deal: draw again.
  do {
    state.games.versus = app.dealMatchGame("versus", playerCount);
  } while (state.games.versus.phase !== "bidding");
  return state.games.versus;
}

// Time-limited simulations consume random draws: each block restarts the sequence from its own seed.
function reseed(seed) {
  run(`Math.random = (() => {
    let value = ${seed};
    return () => {
      value = (value + 0x6d2b79f5) | 0;
      let mixed = Math.imul(value ^ (value >>> 15), 1 | value);
      mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
      return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
    };
  })()`);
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
    reseed(2000 + playerCount);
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
reseed(1002);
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
reseed(1003);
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

// ---- free game: advice on request only ----
reseed(1004);
const free = deal(4);
while (free.bidding.currentPlayer !== 0) {
  app.applyBid(free, "pass");
}
// The request is open while its button can act.
const asked = () => /data-action="ask-advice"(?![^>]*aria-disabled)/.test(html());
state.settings.sidePanel = "coach";
state.settings.sidePanelCollapsed = false;
app.render();
assert(asked() && !html().includes('class="estimate-list"'), "a free game does not impose the bidding advice");
app.askAdvice();
assert(!asked() && html().includes('class="estimate-list"'), "the advice comes on request");
app.applyBid(free, "garde");
while (free.phase === "bidding") {
  app.applyBid(free, "pass");
}
app.takeDog();
assert(asked() && !html().includes("card-strip"), "the discard advice needs a new request");
assert.strictEqual(count(html(), /class="discard-slot empty"/g), free.dogSize);
app.toggleDiscard(app.discardableCards(free.players[0].hand, free.dogSize)[0].id);
assert.strictEqual(count(html(), /class="discard-take"/g), 1, "a chosen card appears on the felt");
assert(html().includes(app.escapeHtml("à l'abri")) && html().includes('aria-label="Reprendre '));
app.askAdvice();
assert(html().includes("card-strip"));
assert.strictEqual(count(html(), /class="discard-take"/g), free.dogSize);

// Cards are announced as unavailable out of turn, without being greyed.
const waiting = deal(4);
app.render();
if (waiting.bidding.currentPlayer !== 0) {
  assert(/class="card-button [^"]*"[^>]*aria-disabled="true"/.test(html()) && !/card-button [^"]* illegal/.test(html()));
}

// The first lead of five players names the closed suit.
let five = deal(5);
for (let attempt = 0; attempt < 200; attempt += 1) {
  five = deal(5);
  bid(five, 0);
  if (five.phase === "call") {
    app.callCard(app.callableCards(five, 0)[0]);
  }
  if (five.phase === "dog") {
    app.takeDog();
    app.applyDiscardSuggestion();
    app.confirmDiscard();
  }
  if (five.phase === "playing" && five.currentPlayer === 0 && app.legalCardsFor(five, 0).length < five.players[0].hand.length) {
    break;
  }
}
app.render();
assert(html().includes(`Entamez la couleur de votre choix, sauf ${five.calledCard.suitName}`), "the restriction is said");

// The comparison written by the coach replaces the first reason.
assert.strictEqual(app.reviewReason({ comparison: ["A.", "B."] }, "C."), "A. B.");
assert.strictEqual(app.reviewReason({ comparison: "A." }, "C."), "A.");
assert.strictEqual(app.reviewReason({}, "C."), "C.");

// ---- the action bar does not move during a decision ----
reseed(1010);
const barButtons = () =>
  Array.from(
    (html().split('class="action-buttons">')[1] || "").split('data-region="hand"')[0].matchAll(/data-action="([^"]+)"/g),
    (m) => m[1]
  );
function assertStableAdvice(ask, label) {
  app.render();
  const before = barButtons();
  assert(before.length > 0, `${label}: buttons`);
  ask();
  assert.deepStrictEqual(barButtons(), before, `${label}: same buttons, same order`);
}

for (const [layout, queries] of [
  ["wide", []],
  ["narrow", [run("NARROW_QUERY")]],
  ["touch", [run("NARROW_QUERY"), run("COARSE_POINTER_QUERY")]],
]) {
  app.window.matchMedia = (query) => ({ matches: queries.includes(query) });
  const five = deal(5);
  while (five.bidding.currentPlayer !== 0) {
    app.applyBid(five, "pass");
  }
  assertStableAdvice(() => app.askAdvice(), `${layout} bidding`);
  app.applyBid(five, "garde");
  while (five.phase === "bidding") {
    app.applyBid(five, "pass");
  }
  assertStableAdvice(() => app.askAdvice(), `${layout} call`);
  app.callCard(app.callableCards(five, 0)[0]);

  const discard = deal(4);
  bid(discard, 0);
  app.takeDog();
  assertStableAdvice(() => app.askAdvice(), `${layout} discard`);
  app.confirmDiscard();
  while (discard.currentPlayer !== 0 || discard.trickComplete) {
    if (discard.trickComplete) {
      app.collectTrick();
    } else {
      app.playCard(discard, discard.currentPlayer, app.legalCardsFor(discard, discard.currentPlayer)[0].id);
    }
  }
  assertStableAdvice(() => app.requestHint(), `${layout} playing`);
  if (layout === "touch") {
    assertStableAdvice(() => app.activateCard(app.legalCardsFor(discard, 0)[0].id, { detail: 1 }), "raising a card");
    assert(tableState.selectedCardId, "the card is raised");
  }
}
delete app.window.matchMedia;

// The priority of the end of deal names the cards with their article.
const priority = app.finalLearningInsights({
  players: [{}, {}, {}, {}],
  trickReviews: [{ trickNumber: 4, winner: 1, cards: [], userReview: { gap: 40, played: app.cardById("hearts-D"), best: app.cardById("excuse") } }],
});
assert(priority.items.some((item) => item.includes("où l'Excuse valait mieux que la Dame de Coeur")), "cards take their article");

// ---- keyboard: the focus stays in the hand ----
const card = (disabledForNow) => ({ classList: { contains: (name) => name === "card-button" }, disabled: false, dataset: { cardId: disabledForNow }, getAttribute: () => "true" });
assert(app.canTakeFocus(card("hearts-1")), "a card can be focused out of turn");
assert.strictEqual(app.neighbourCard([card("a"), card("b")], 5).dataset.cardId, "b", "the neighbour of the last card");
assert.strictEqual(app.neighbourCard([card("a")], -1), undefined);
assert(run("COMMITTING_ACTIONS").includes("ask-advice"), "a second Enter must not ask the coach");

// ---- confirmation ----
reseed(1005);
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

// A held Enter or Space on a card is stopped before it can play it; the first press and held arrows pass.
app.render();
const press = (key, repeat, onCard = true) => {
  let prevented = false;
  app.document.querySelector("#app").onkeydown({
    key,
    repeat,
    target: { closest: (selector) => (onCard && selector === ".card-button" ? {} : null) },
    preventDefault: () => (prevented = true),
  });
  return prevented;
};
assert.strictEqual(press("Enter", true), true);
assert.strictEqual(press(" ", true), true);
assert.strictEqual(press("Enter", false), false);
assert.strictEqual(press("ArrowRight", true), false);
assert.strictEqual(press("Enter", true, false), false, "other buttons are left alone");

console.log("ui-table.test.js: OK");
