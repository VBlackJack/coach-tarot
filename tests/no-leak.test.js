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

// ---- the interface and the coach never read the hidden camps ----
// No exception is needed: publicTeam also answers at the end of a deal, when everything is public.
const HIDDEN_READ = /\bcalledPlayer\b|\.team\b/;

function listScripts(relative) {
  return fs.readdirSync(path.join(ROOT, relative), { withFileTypes: true }).flatMap((entry) => {
    const child = `${relative}/${entry.name}`;
    return entry.isDirectory() ? listScripts(child) : [child];
  });
}

const scanned = [...listScripts("src/ui"), "src/core/coach.js"];
assert(scanned.includes("src/ui/table.js"), "the scan should reach the interface");
for (const file of scanned) {
  const source = fs.readFileSync(path.join(ROOT, file), "utf8");
  assert(!HIDDEN_READ.test(source), `${file} should only know the public camps`);
}

// ---- the page is the same whoever the partner is ----
const app = loadApp();
const run = (code) => vm.runInContext(code, app);
const state = run("state");
const TABS = ["coach", "score", "history", "settings"];
const DEALS = 6;

function pages(game) {
  state.games.versus = game;
  return TABS.map((tab) => {
    state.settings.sidePanel = tab;
    app.render();
    return app.document.querySelector("#app").innerHTML;
  });
}

// Moves the called card to another defender's hand: only hidden information changes.
function swapPartner(game) {
  const clone = JSON.parse(JSON.stringify(game));
  const holder = clone.calledPlayer;
  const other = clone.players.findIndex((_, seat) => seat !== 0 && seat !== clone.taker && seat !== holder);
  const from = clone.players[holder].hand;
  const to = clone.players[other].hand;
  const called = from.findIndex((card) => card.id === clone.calledCard.id);
  assert(called >= 0 && other > 0);
  [from[called], to[0]] = [to[0], from[called]];
  clone.calledPlayer = other;
  clone.players[holder].team = "defense";
  clone.players[other].team = "taker";
  return clone;
}

function canSwap(game) {
  return (
    !game.partnerRevealed &&
    game.calledPlayer !== 0 &&
    game.calledPlayer !== game.taker &&
    game.players[game.calledPlayer].hand.some((card) => card.id === game.calledCard.id)
  );
}

let compared = 0;
const phases = new Set();

function compare(game) {
  if (!canSwap(game)) {
    return;
  }
  assert.deepStrictEqual(pages(swapPartner(game)), pages(game), `${game.phase} trick ${game.trickNumber} leaks the partner`);
  state.games.versus = game;
  compared += 1;
  phases.add(`${game.taker === 0 ? "taker" : "defender"}:${game.phase}`);
}

state.mode = "versus";
state.settings.playerCount = 5;
state.settings.coachMode = "full";

for (const taker of [0, 1]) {
  for (let index = 0; index < DEALS; index += 1) {
    const game = app.dealMatchGame("versus", 5);
    state.games.versus = game;
    if (game.phase !== "bidding") {
      continue;
    }
    while (game.phase === "bidding") {
      app.applyBid(game, game.bidding.currentPlayer === taker ? "garde" : "pass");
    }
    if (game.phase === "call") {
      // Call a card held by somebody else than the user and the taker.
      const cardId = app.callableCards(game, taker).find((id) =>
        game.players.some((player, seat) => seat !== 0 && seat !== taker && player.hand.some((card) => card.id === id))
      );
      if (!cardId) {
        continue;
      }
      app.applyCall(game, cardId);
    }
    compare(game);
    if (game.phase === "dog") {
      app.takeDog();
      compare(game);
      app.applyDiscardSuggestion();
      app.confirmDiscard();
    } else if (game.phase === "reveal") {
      app.continueAfterReveal();
    }
    while (game.phase === "playing" && !game.partnerRevealed) {
      compare(game);
      if (game.trickComplete) {
        app.resolveTrick(game);
        continue;
      }
      const seat = game.currentPlayer;
      const legal = app.legalCardsFor(game, seat);
      const card = legal.find((item) => item.id !== game.calledCard.id) || legal[0];
      assert(app.playCard(game, seat, card.id));
    }
  }
}

for (const phase of ["taker:dog", "taker:discard", "taker:playing", "defender:reveal", "defender:playing"]) {
  assert(phases.has(phase), `${phase} should have been compared`);
}

// Control: once the partner is revealed, the same swap does show.
let controlled = false;
for (let index = 0; index < DEALS * DEALS && !controlled; index += 1) {
  const control = app.dealMatchGame("versus", 5);
  if (control.phase !== "bidding") {
    continue;
  }
  while (control.phase === "bidding") {
    app.applyBid(control, control.bidding.currentPlayer === 1 ? "gardeSans" : "pass");
  }
  const cardId = app
    .callableCards(control, 1)
    .find((id) => control.players.some((player, seat) => seat > 1 && player.hand.some((card) => card.id === id)));
  if (control.phase === "call" && cardId) {
    app.applyCall(control, cardId);
  }
  if (control.phase !== "playing" || !canSwap(control)) {
    continue;
  }
  const swapped = swapPartner(control);
  control.partnerRevealed = true;
  swapped.partnerRevealed = true;
  assert.notDeepStrictEqual(pages(swapped), pages(control), "the comparison should be able to see a partner");
  controlled = true;
}
assert(controlled, "the control comparison should have run");

console.log(`no-leak.test.js: OK (${compared} positions)`);
