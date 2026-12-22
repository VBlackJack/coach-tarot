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

// Lesson positions. The first five are short illustrations of a rule; the defence ones are complete deals, so that
// the coach can simulate them. The player order is the table order, seat 0 is the user.
const SCENARIOS = [
  {
    id: "follow",
    camp: "taker",
    level: "beginner",
    answers: ["hearts-1", "hearts-9"],
    currentPlayer: 0,
    leader: 3,
    trick: [{ player: 3, card: "hearts-R" }],
    hands: [
      ["hearts-1", "hearts-9", "trump-1", "spades-R", "clubs-7", "excuse"],
      ["diamonds-5", "clubs-3", "trump-8", "clubs-2"],
      ["hearts-D", "spades-3", "clubs-R", "trump-4"],
      ["hearts-7", "diamonds-R", "spades-10", "trump-12"],
    ],
  },
  {
    id: "cut",
    camp: "taker",
    level: "intermediate",
    answers: ["trump-3"],
    currentPlayer: 0,
    leader: 2,
    trick: [{ player: 2, card: "diamonds-D" }, { player: 3, card: "diamonds-10" }],
    hands: [
      ["trump-3", "trump-11", "trump-21", "spades-8", "clubs-C", "excuse"],
      ["diamonds-R", "spades-D", "clubs-1", "trump-9"],
      ["diamonds-4", "spades-2", "trump-7"],
      ["hearts-R", "clubs-6", "trump-14"],
    ],
  },
  {
    id: "climb",
    camp: "taker",
    level: "intermediate",
    answers: ["trump-20"],
    currentPlayer: 0,
    leader: 3,
    trick: [{ player: 3, card: "trump-18" }],
    hands: [
      ["trump-1", "trump-5", "trump-20", "spades-R", "diamonds-2", "clubs-8"],
      ["trump-21", "hearts-D", "clubs-2", "diamonds-6"],
      ["trump-7", "hearts-1", "clubs-D", "spades-6"],
      ["hearts-5", "spades-4", "clubs-R"],
    ],
  },
  {
    id: "discard",
    camp: "taker",
    level: "beginner",
    answers: ["spades-2", "diamonds-1"],
    currentPlayer: 0,
    leader: 1,
    trick: [{ player: 1, card: "clubs-R" }, { player: 2, card: "clubs-10" }, { player: 3, card: "clubs-D" }],
    hands: [
      ["spades-2", "spades-R", "hearts-D", "diamonds-1", "diamonds-C", "excuse"],
      ["trump-6", "hearts-4", "diamonds-9"],
      ["trump-8", "spades-5", "diamonds-R"],
      ["trump-4", "hearts-7", "spades-C"],
    ],
  },
  {
    id: "control",
    camp: "taker",
    level: "advanced",
    answers: ["trump-9"],
    currentPlayer: 0,
    leader: 2,
    trick: [{ player: 2, card: "spades-R" }, { player: 3, card: "spades-D" }],
    hands: [
      ["diamonds-1", "trump-9", "trump-21", "hearts-3", "clubs-9", "excuse"],
      ["spades-C", "diamonds-R", "trump-17", "clubs-2"],
      ["diamonds-4", "trump-3", "hearts-8"],
      ["diamonds-D", "trump-12", "clubs-5"],
    ],
  },
  {
    id: "load",
    camp: "defense",
    level: "beginner",
    answers: ["spades-C"],
    taker: 1,
    currentPlayer: 0,
    leader: 1,
    trick: [{ player: 1, card: "spades-8" }, { player: 2, card: "trump-13" }, { player: 3, card: "spades-9" }],
    hands: [
      ["spades-6", "spades-10", "spades-C", "diamonds-7", "diamonds-9"],
      ["diamonds-8", "clubs-4", "clubs-9", "clubs-10"],
      ["clubs-1", "clubs-6", "clubs-8", "clubs-C"],
      ["hearts-10", "clubs-3", "clubs-5", "clubs-V"],
    ],
    // The dog shown to the table when the taker picked it up.
    dog: ["trump-15", "hearts-C", "clubs-9", "spades-D", "trump-5", "hearts-9"],
    discard: ["spades-D", "hearts-2", "hearts-5", "hearts-9", "hearts-C", "diamonds-C"],
    // Completed tricks, oldest first: leader seat, then the cards in play order.
    history: [
      [0, ["spades-R", "spades-3", "spades-V", "spades-2"]],
      [0, ["hearts-R", "trump-3", "hearts-4", "hearts-7"]],
      [1, ["diamonds-R", "diamonds-1", "diamonds-10", "diamonds-3"]],
      [1, ["excuse", "trump-4", "trump-11", "trump-14"]],
      [0, ["diamonds-D", "diamonds-4", "diamonds-2", "trump-1"]],
      [3, ["trump-21", "trump-6", "trump-5", "trump-9"]],
      [3, ["clubs-R", "clubs-7", "clubs-2", "clubs-D"]],
      [3, ["hearts-V", "hearts-1", "trump-8", "hearts-6"]],
      [1, ["trump-16", "trump-18", "trump-2", "trump-7"]],
      [2, ["hearts-D", "hearts-8", "hearts-3", "trump-15"]],
      [1, ["trump-19", "trump-10", "spades-4", "trump-17"]],
      [1, ["trump-20", "trump-12", "spades-5", "spades-1"]],
      [1, ["diamonds-V", "diamonds-5", "spades-7", "diamonds-6"]],
    ],
  },
  {
    id: "keepKing",
    camp: "defense",
    level: "intermediate",
    answers: ["spades-4"],
    taker: 1,
    currentPlayer: 0,
    leader: 2,
    trick: [{ player: 2, card: "spades-3" }, { player: 3, card: "diamonds-2" }],
    hands: [
      ["trump-6", "trump-10", "spades-4", "spades-R", "hearts-9", "diamonds-C"],
      ["trump-9", "hearts-3", "hearts-8", "hearts-10", "clubs-6", "clubs-10"],
      ["trump-13", "spades-1", "spades-6", "spades-8", "hearts-6"],
      ["diamonds-3", "diamonds-6", "diamonds-9", "diamonds-10", "diamonds-V"],
    ],
    // The dog shown to the table when the taker picked it up.
    dog: ["diamonds-7", "clubs-10", "spades-V", "clubs-3", "diamonds-D", "trump-2"],
    discard: ["spades-10", "spades-V", "hearts-D", "diamonds-5", "diamonds-7", "diamonds-D"],
    // Completed tricks, oldest first: leader seat, then the cards in play order.
    history: [
      [0, ["hearts-5", "hearts-C", "hearts-R", "hearts-7"]],
      [2, ["clubs-R", "clubs-7", "clubs-5", "clubs-2"]],
      [2, ["spades-D", "spades-7", "spades-5", "excuse"]],
      [2, ["spades-9", "spades-C", "spades-2", "trump-15"]],
      [1, ["clubs-3", "clubs-D", "trump-4", "clubs-V"]],
      [3, ["diamonds-R", "diamonds-1", "trump-3", "trump-14"]],
      [2, ["trump-16", "trump-17", "trump-18", "trump-19"]],
      [1, ["clubs-4", "clubs-C", "trump-12", "clubs-1"]],
      [3, ["trump-20", "trump-1", "trump-21", "trump-8"]],
      [1, ["hearts-V", "hearts-4", "hearts-2", "hearts-1"]],
      [1, ["clubs-9", "trump-5", "trump-11", "clubs-8"]],
      [3, ["diamonds-8", "diamonds-4", "trump-2", "trump-7"]],
    ],
  },
  {
    id: "longSuit",
    camp: "defense",
    level: "advanced",
    answers: ["clubs-3", "clubs-5", "clubs-7", "clubs-8"],
    taker: 1,
    currentPlayer: 0,
    leader: 0,
    trick: [],
    hands: [
      ["trump-8", "trump-16", "clubs-3", "clubs-5", "clubs-7", "clubs-8"],
      ["hearts-7", "hearts-8", "diamonds-8", "clubs-6", "clubs-10", "clubs-V"],
      ["trump-10", "hearts-10", "diamonds-1", "diamonds-3", "diamonds-7", "diamonds-9"],
      ["spades-1", "spades-8", "diamonds-10", "clubs-2", "clubs-4", "clubs-9"],
    ],
    // The dog shown to the table when the taker picked it up.
    dog: ["hearts-3", "spades-2", "spades-4", "clubs-V", "trump-19", "trump-12"],
    discard: ["spades-2", "spades-4", "spades-5", "spades-7", "spades-9", "spades-V"],
    // Completed tricks, oldest first: leader seat, then the cards in play order.
    history: [
      [0, ["hearts-R", "hearts-2", "excuse", "hearts-5"]],
      [0, ["hearts-D", "hearts-3", "hearts-1", "hearts-6"]],
      [0, ["clubs-D", "clubs-R", "clubs-C", "clubs-1"]],
      [1, ["trump-21", "trump-2", "trump-4", "trump-3"]],
      [1, ["trump-19", "trump-7", "trump-20", "trump-5"]],
      [3, ["spades-R", "spades-6", "trump-9", "spades-3"]],
      [1, ["hearts-V", "hearts-C", "trump-6", "hearts-9"]],
      [3, ["spades-D", "spades-10", "trump-12", "trump-15"]],
      [2, ["trump-1", "trump-11", "trump-13", "trump-14"]],
      [1, ["diamonds-V", "diamonds-D", "diamonds-5", "diamonds-C"]],
      [2, ["diamonds-R", "diamonds-6", "diamonds-4", "diamonds-2"]],
      [2, ["trump-17", "spades-C", "trump-18", "hearts-4"]],
    ],
  },
  {
    id: "petit",
    camp: "defense",
    level: "intermediate",
    answers: ["trump-1"],
    taker: 2,
    currentPlayer: 0,
    leader: 1,
    trick: [{ player: 1, card: "trump-18" }, { player: 2, card: "trump-9" }, { player: 3, card: "trump-20" }],
    hands: [
      ["trump-1", "trump-6", "trump-7", "trump-8", "diamonds-1", "diamonds-2", "diamonds-3", "diamonds-10", "clubs-1", "clubs-5"],
      ["trump-5", "trump-11", "trump-12", "excuse", "hearts-2", "hearts-4", "hearts-6", "hearts-C", "hearts-D"],
      ["trump-13", "hearts-8", "hearts-9", "hearts-10", "hearts-V", "diamonds-4", "clubs-3", "clubs-9", "clubs-V"],
      ["trump-2", "spades-1", "spades-2", "spades-3", "spades-D", "hearts-1", "diamonds-6", "diamonds-8", "diamonds-V"],
    ],
    // The dog shown to the table when the taker picked it up.
    dog: ["diamonds-C", "diamonds-D", "trump-4", "trump-16", "hearts-8", "clubs-2"],
    discard: ["spades-5", "spades-7", "spades-8", "diamonds-C", "diamonds-D", "clubs-D"],
    // Completed tricks, oldest first: leader seat, then the cards in play order.
    history: [
      [0, ["clubs-6", "clubs-C", "clubs-2", "clubs-R"]],
      [3, ["trump-14", "trump-15", "trump-21", "trump-10"]],
      [1, ["hearts-7", "hearts-R", "hearts-3", "hearts-5"]],
      [2, ["spades-R", "spades-6", "spades-9", "spades-4"]],
      [2, ["trump-16", "trump-19", "trump-17", "trump-3"]],
      [3, ["clubs-4", "clubs-7", "clubs-10", "clubs-8"]],
      [1, ["spades-C", "trump-4", "spades-V", "spades-10"]],
      [2, ["diamonds-9", "diamonds-5", "diamonds-7", "diamonds-R"]],
    ],
  },
].map((scenario) => ({
  ...scenario,
  title: t(`content.scenario.${scenario.id}.title`),
  focus: t(`content.scenario.${scenario.id}.focus`),
  difficulty: t(`content.level.${scenario.level}`),
  lesson: t(`content.scenario.${scenario.id}.lesson`),
  goal: t(`content.scenario.${scenario.id}.goal`),
  why: t(`content.scenario.${scenario.id}.why`),
}));
