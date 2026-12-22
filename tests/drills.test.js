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

const QUESTIONS = 500;
// Per table size: 300 questions in all.
const ADVICE_SAMPLE = 100;

const app = loadApp();
const run = (code) => vm.runInContext(code, app);
const situations = Array.from(run("PLAYABLE_SITUATIONS"));
const ids = (cards) => Array.from(cards, (card) => card.id);
const unique = (items) => new Set(items).size === items.length;

// Playable cards
const random = app.createRandom(1);
const seen = new Map(situations.map((situation) => [situation, 0]));
for (let index = 0; index < QUESTIONS; index += 1) {
  const drill = app.generatePlayableDrill(random);
  const context = `playable ${index} (${drill.situation})`;
  seen.set(drill.situation, seen.get(drill.situation) + 1);
  assert(drill.hand.length >= 6 && drill.hand.length <= 8, `${context}: hand size`);
  assert(drill.trick.length >= 1 && drill.trick.length <= 3, `${context}: trick size`);
  assert(unique([...ids(drill.hand), ...drill.trick.map((entry) => entry.card.id)]), `${context}: no card twice`);
  assert(drill.answer.length > 0, `${context}: always solvable`);
  assert.deepStrictEqual(Array.from(drill.answer), ids(app.getLegalCards(drill.hand, drill.trick)), context);

  if (drill.situation === "discard") {
    assert.strictEqual(drill.answer.length, drill.hand.length, `${context}: everything is allowed`);
  } else {
    assert(drill.answer.length < drill.hand.length, `${context}: a rule should forbid something`);
  }
  const lead = app.findLeadCard(drill.trick);
  const best = app.highestTrumpInTrick(drill.trick);
  const trumps = drill.hand.filter((card) => card.type === "trump");
  const follows = drill.hand.some((card) => card.type === "suit" && card.suit === lead.suit);
  const above = trumps.some((card) => card.strength > best);
  const expected = {
    follow: follows,
    cut: !follows && trumps.length > 0 && best === 0,
    overtrump: !follows && best > 0 && lead.type === "suit" && above,
    underCut: !follows && best > 0 && lead.type === "suit" && trumps.length > 0 && !above,
    trumpUp: lead.type === "trump" && above,
    trumpUnder: lead.type === "trump" && trumps.length > 0 && !above,
    discard: !follows && trumps.length === 0,
    excuseLead: drill.trick[0].card.type === "excuse" && follows,
  };
  assert(expected[drill.situation], `${context}: the position should match its rule`);

  const graded = app.gradePlayableDrill(drill, drill.answer);
  assert(graded.correct, `${context}: the answer should be accepted`);
  assert(graded.cards.every((entry) => entry.reason && !entry.reason.startsWith("pages.")), `${context}: reasons`);
  assert(!app.gradePlayableDrill(drill, drill.answer.slice(1)).correct, `${context}: a missed card is wrong`);
}
for (const [situation, count] of seen) {
  assert(count > QUESTIONS / situations.length / 2, `${situation} should be drawn often enough (${count})`);
}

// Counting a trick
for (let index = 0; index < QUESTIONS; index += 1) {
  const playerCount = 3 + (index % 3);
  const drill = app.generateCountingDrill(random, playerCount);
  const context = `counting ${index}`;
  assert.strictEqual(drill.trick.length, playerCount, context);
  assert(unique(ids(drill.trick)), context);
  assert.strictEqual(drill.answer, app.pointsOf(drill.trick), context);
  assert.strictEqual(drill.options.length, 4, context);
  assert(unique(Array.from(drill.options)), context);
  assert(drill.options.includes(drill.answer), context);
  assert(drill.options.every((value) => value > 0 && Number.isInteger(value * 2)), context);
  assert(app.gradeCountingDrill(drill, drill.answer).correct, context);
}

// Which bid
let previousBids = 0;
for (let index = 0; index < QUESTIONS; index += 1) {
  const playerCount = 3 + (index % 3);
  const drill = app.generateBiddingDrill(random, playerCount);
  const context = `bidding ${index}`;
  assert.strictEqual(drill.hand.length, (78 - app.dogSizeForCount(playerCount)) / playerCount, context);
  assert(unique(ids(drill.hand)), context);
  assert(!app.isPetitSec(drill.hand), `${context}: a petit sec cannot be bid`);
  if (drill.previousBid) {
    previousBids += 1;
    const before = (seat) => (seat - drill.leader + playerCount) % playerCount;
    assert(["petite", "garde"].includes(drill.previousBid), context);
    assert(before(drill.bidder) < before(0), `${context}: the previous bidder spoke before the user`);
  }
}
assert(previousBids > QUESTIONS * 0.15 && previousBids < QUESTIONS * 0.45, `previous bids: ${previousBids}`);

for (const playerCount of [3, 4, 5]) {
  let passes = 0;
  for (let index = 0; index < ADVICE_SAMPLE; index += 1) {
    const drill = { ...app.generateBiddingDrill(random, playerCount), previousBid: null };
    const advice = app.biddingAdvice(app.biddingDrillGame(drill), 0);
    passes += advice.desired === "pass" ? 1 : 0;
    checkBiddingFeedback(drill, advice, `bidding feedback ${playerCount}/${index}`);
  }
  const share = passes / ADVICE_SAMPLE;
  assert(share > 0.22 && share < 0.6, `${playerCount} players: about 40 % of passes, got ${share}`);
}

// Whatever is chosen, the verdict, the tags of the table and the sentences say the same thing.
function checkBiddingFeedback(drill, advice, context) {
  const tolerance = run("BID_RIGHT_TOLERANCE");
  for (const choice of ["pass", ...advice.options]) {
    const result = app.gradeBiddingDrill(drill, choice, advice);
    const byId = new Map(Array.from(result.choices, (item) => [item.id, item]));
    const top = Math.max(...Array.from(result.choices, (item) => item.value));
    assert.strictEqual(byId.get(result.best).value, top, context);
    const right = choice === advice.recommended || top - byId.get(choice).value <= tolerance;
    assert.strictEqual(result.verdict === "right", right, `${context}: ${choice}`);

    const html = app.renderBiddingCorrection({ ...result, advice });
    assert(!/undefined|NaN|pages\.|\(s\)|[{}]|\b0 (atout|bout|Roi)/.test(html.replace(/<[^>]*>/g, " ")), context);
    const rows = html.split("<tr").filter((row) => row.includes('scope="row"'));
    const tagged = (tag) => rows.map((row, index) => (row.includes(tag) ? index : -1)).filter((index) => index >= 0);
    const position = (id) => Array.from(result.choices, (item) => item.id).indexOf(id);
    assert.deepStrictEqual(tagged("votre choix"), [position(choice)], context);
    assert.deepStrictEqual(tagged("conseil du coach"), [position(advice.recommended)], context);
    assert.deepStrictEqual(tagged("meilleur score moyen"), [position(result.best)], context);

    const differs = result.best !== advice.recommended;
    assert.strictEqual(html.includes("pg-difference"), differs, `${context}: the difference is explained`);
    if (result.difference?.reason.startsWith("cautious")) {
      assert(result.difference.rate < result.difference.threshold, `${context}: a cautious coach quotes a lower rate`);
    }
    const near = right && choice !== advice.recommended && choice !== result.best;
    assert.strictEqual(html.includes("pg-near"), near, context);
  }
}

const fakeAdvice = {
  recommended: "garde",
  options: ["petite", "garde", "gardeSans", "gardeContre"],
  estimates: {
    petite: { success: 0.8, value: 40 },
    garde: { success: 0.8, value: 80 },
    gardeSans: { success: 0.6, value: 75 },
    gardeContre: { success: 0.1, value: -200 },
  },
};
const verdict = (choice) => app.gradeBiddingDrill({}, choice, fakeAdvice).verdict;
assert.strictEqual(verdict("garde"), "right");
assert.strictEqual(verdict("gardeSans"), "right", "a value within the tolerance is right");
assert.strictEqual(verdict("pass"), "wrong");
assert.strictEqual(verdict("gardeContre"), "wrong");
fakeAdvice.estimates.petite.value = 60;
assert.strictEqual(verdict("petite"), "defensible");

// The Excuse stays with its camp: it is never part of a trick to count
const countingRandom = app.createRandom(7);
for (let index = 0; index < QUESTIONS; index += 1) {
  const drill = app.generateCountingDrill(countingRandom);
  assert(drill.trick.every((card) => card.type !== "excuse"), `counting ${index}: no Excuse`);
}

// Statistics of the exercises
const record = () => run("({ ...state.stats.drills.counting })");
for (const result of ["right", "right", "defensible", "wrong", "right"]) {
  app.recordDrillResult("counting", result);
}
assert.deepStrictEqual({ ...record() }, { attempts: 5, successes: 3, streak: 1, best: 2 });

const hostile = app.sanitizeProgress({
  drills: {
    playable: { attempts: "<img src=x>", successes: 4, streak: -2, best: {} },
    bidding: "<script>",
    counting: { attempts: 3, successes: 99, streak: 50, best: 1e12 },
    extra: { attempts: 1 },
  },
});
assert.deepStrictEqual(Object.keys(hostile.drills), ["playable", "bidding", "counting"]);
assert.deepStrictEqual({ ...hostile.drills.playable }, { attempts: 0, successes: 0, streak: 0, best: 0 });
assert.deepStrictEqual({ ...hostile.drills.counting }, { attempts: 3, successes: 3, streak: 3, best: 3 });

console.log("drills.test.js: OK");
