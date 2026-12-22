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

const PLAYER_PRESETS = {
  3: {
    names: [t("game.seat.user"), t("game.seat.east"), t("game.seat.west")],
    positions: ["south", "east", "west"],
    dogSize: 6,
  },
  4: {
    names: [t("game.seat.user"), t("game.seat.east"), t("game.seat.north"), t("game.seat.west")],
    positions: ["south", "east", "north", "west"],
    dogSize: 6,
  },
  5: {
    names: [
      t("game.seat.user"),
      t("game.seat.east"),
      t("game.seat.northEast"),
      t("game.seat.northWest"),
      t("game.seat.west"),
    ],
    positions: ["south", "east", "north-east", "north-west", "west"],
    dogSize: 3,
  },
};

const PLAYER_NAMES = PLAYER_PRESETS[4].names;

const OPPONENT_SPEEDS = {
  slow: { label: t("game.speed.slow"), bidDelay: 1500, cardDelay: 2000, trickDelay: 3800 },
  normal: { label: t("game.speed.normal"), bidDelay: 900, cardDelay: 1200, trickDelay: 2400 },
  fast: { label: t("game.speed.fast"), bidDelay: 450, cardDelay: 650, trickDelay: 1300 },
};

const OPPONENT_LEVELS = {
  beginner: { label: t("game.level.beginner"), samples: 4, randomness: 0.48, bidFactor: 0.86 },
  normal: { label: t("game.level.normal"), samples: 14, randomness: 0.22, bidFactor: 1 },
  strong: { label: t("game.level.strong"), samples: 26, randomness: 0.08, bidFactor: 1.08 },
};

const COACH_MODES = {
  none: { label: t("game.coachMode.none") },
  hint: { label: t("game.coachMode.hint") },
  review: { label: t("game.coachMode.review") },
  full: { label: t("game.coachMode.full") },
};

const SIDE_TABS = [
  { id: "coach", label: t("game.panel.coach") },
  { id: "score", label: t("game.panel.score") },
  { id: "history", label: t("game.panel.history") },
];

const SIDE_PANELS = [
  { id: "actions", label: t("game.panel.actions") },
  { id: "coach", label: t("game.panel.coach") },
  { id: "score", label: t("game.panel.score") },
  { id: "history", label: t("game.panel.history") },
  { id: "settings", label: t("game.panel.settings") },
];

const BOUT_IDS = ["trump-1", "trump-21", "excuse"];

// Highest level first: the first threshold reached wins.
const HANDFUL_TIERS = [
  { id: "triple", bonus: 40, name: t("game.handful.triple") },
  { id: "double", bonus: 30, name: t("game.handful.double") },
  { id: "poignee", bonus: 20, name: t("game.handful.single") },
];

const HANDFUL_THRESHOLDS = {
  3: { poignee: 13, double: 15, triple: 18 },
  4: { poignee: 10, double: 13, triple: 15 },
  5: { poignee: 8, double: 10, triple: 13 },
};

const SUITS = [
  { id: "spades", name: t("game.suit.spades"), symbol: "♠", color: "black" },
  { id: "hearts", name: t("game.suit.hearts"), symbol: "♥", color: "red" },
  { id: "diamonds", name: t("game.suit.diamonds"), symbol: "♦", color: "red" },
  { id: "clubs", name: t("game.suit.clubs"), symbol: "♣", color: "black" },
];

const RANKS = [
  { id: "1", label: "1", strength: 1, points: 0.5 },
  { id: "2", label: "2", strength: 2, points: 0.5 },
  { id: "3", label: "3", strength: 3, points: 0.5 },
  { id: "4", label: "4", strength: 4, points: 0.5 },
  { id: "5", label: "5", strength: 5, points: 0.5 },
  { id: "6", label: "6", strength: 6, points: 0.5 },
  { id: "7", label: "7", strength: 7, points: 0.5 },
  { id: "8", label: "8", strength: 8, points: 0.5 },
  { id: "9", label: "9", strength: 9, points: 0.5 },
  { id: "10", label: "10", strength: 10, points: 0.5 },
  { id: "V", label: "V", strength: 11, points: 1.5 },
  { id: "C", label: "C", strength: 12, points: 2.5 },
  { id: "D", label: "D", strength: 13, points: 3.5 },
  { id: "R", label: "R", strength: 14, points: 4.5 },
];

const MODES = [
  { id: "home", label: t("game.mode.home"), icon: "home" },
  { id: "learn", label: t("game.mode.learn"), icon: "book" },
  { id: "guided", label: t("game.mode.guided"), icon: "cards" },
  { id: "versus", label: t("game.mode.versus"), icon: "computer" },
  { id: "strategy", label: t("game.mode.strategy"), icon: "target" },
];

const CONTRACTS = {
  petite: { id: "petite", name: t("game.contract.petite"), multiplier: 1, dogMode: "take" },
  garde: { id: "garde", name: t("game.contract.garde"), multiplier: 2, dogMode: "take" },
  gardeSans: { id: "gardeSans", name: t("game.contract.gardeSans"), multiplier: 4, dogMode: "taker" },
  gardeContre: { id: "gardeContre", name: t("game.contract.gardeContre"), multiplier: 6, dogMode: "defense" },
};

const DEFAULT_CONTRACT_ID = "garde";
const CONTRACT_ORDER = ["petite", "garde", "gardeSans", "gardeContre"];
const PASS_BID = "pass";

const OPPONENT_PROFILES = [
  { id: "player", label: t("game.profile.player"), risk: 0.95, defense: 0.8, memory: 0.8 },
  { id: "prudent", label: t("game.profile.prudent"), risk: 0.78, defense: 1.08, memory: 0.9 },
  { id: "aggressive", label: t("game.profile.aggressive"), risk: 1.18, defense: 0.85, memory: 0.65 },
  { id: "defender", label: t("game.profile.defender"), risk: 0.9, defense: 1.22, memory: 1 },
];

const STORAGE_KEY = "coach-tarot-progress-v2";
const LEGACY_STORAGE_KEYS = ["tarot-trainer-progress-v2"];
const GAMES_STORAGE_KEY = "coach-tarot-games-v3";
const GAMES_STORAGE_VERSION = 3;
// Bumped when the scale of the stored coach gaps changes, to reset them once.
const COACH_SCALE = 2;
const DOG_TEST_SEQUENCE = "chien";

const PETIT_ID = "trump-1";
const EXCUSE_ID = "excuse";
const DEAL_PACKET_SIZES = { 3: 4, 4: 3, 5: 3 };
const CALLING_PLAYER_COUNT = 5;
const CALL_RANKS = ["R", "D", "C", "V"];
const TOTAL_POINTS = 91;
const BOUT_TARGETS = [56, 51, 41, 36];
const CONTRACT_BASE_SCORE = 25;
const PETIT_BONUS = 10;
const SLAM_BONUS = 200;
const COMPENSATION_POINTS = 0.5;
const MATCH_DEAL_LIMIT = 200;
const FINISHED_PHASES = ["ended", "passedOut", "cancelled"];
