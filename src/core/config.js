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
    names: ["Vous", "Est", "Ouest"],
    positions: ["south", "east", "west"],
    dogSize: 6,
  },
  4: {
    names: ["Vous", "Est", "Nord", "Ouest"],
    positions: ["south", "east", "north", "west"],
    dogSize: 6,
  },
  5: {
    names: ["Vous", "Est", "Nord-Est", "Nord-Ouest", "Ouest"],
    positions: ["south", "east", "north-east", "north-west", "west"],
    dogSize: 3,
  },
};

const PLAYER_NAMES = PLAYER_PRESETS[4].names;

const OPPONENT_SPEEDS = {
  slow: { label: "Lente", bidDelay: 1500, cardDelay: 2000, trickDelay: 3800 },
  normal: { label: "Normale", bidDelay: 900, cardDelay: 1200, trickDelay: 2400 },
  fast: { label: "Rapide", bidDelay: 450, cardDelay: 650, trickDelay: 1300 },
};

const OPPONENT_LEVELS = {
  beginner: { label: "Débutant", samples: 4, randomness: 0.48, bidFactor: 0.86 },
  normal: { label: "Normal", samples: 14, randomness: 0.22, bidFactor: 1 },
  strong: { label: "Fort", samples: 26, randomness: 0.08, bidFactor: 1.08 },
};

const COACH_MODES = {
  none: { label: "Sans aide" },
  hint: { label: "Indice avant" },
  review: { label: "Analyse après" },
  full: { label: "Coach complet" },
};

const SIDE_TABS = [
  { id: "coach", label: "Coach" },
  { id: "score", label: "Score" },
  { id: "history", label: "Historique" },
];

const SIDE_PANELS = [
  { id: "actions", label: "Actions" },
  { id: "coach", label: "Coach" },
  { id: "score", label: "Score" },
  { id: "history", label: "Historique" },
  { id: "settings", label: "Réglages" },
];

const BOUT_IDS = ["trump-1", "trump-21", "excuse"];

const HANDFUL_THRESHOLDS = {
  3: { poignee: 13, double: 15, triple: 18 },
  4: { poignee: 10, double: 13, triple: 15 },
  5: { poignee: 8, double: 10, triple: 13 },
};

const SUITS = [
  { id: "spades", name: "Pique", symbol: "♠", color: "black" },
  { id: "hearts", name: "Cœur", symbol: "♥", color: "red" },
  { id: "diamonds", name: "Carreau", symbol: "♦", color: "red" },
  { id: "clubs", name: "Trèfle", symbol: "♣", color: "black" },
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
  { id: "home", label: "Accueil", icon: "home" },
  { id: "learn", label: "Apprentissage", icon: "book" },
  { id: "guided", label: "Partie guidée", icon: "cards" },
  { id: "versus", label: "Contre ordinateur", icon: "computer" },
  { id: "strategy", label: "Stratégies", icon: "target" },
];

const CONTRACTS = {
  petite: { id: "petite", name: "Petite", multiplier: 1, dogMode: "take" },
  garde: { id: "garde", name: "Garde", multiplier: 2, dogMode: "take" },
  gardeSans: { id: "gardeSans", name: "Garde sans le chien", multiplier: 4, dogMode: "taker" },
  gardeContre: { id: "gardeContre", name: "Garde contre le chien", multiplier: 6, dogMode: "defense" },
};

const DEFAULT_CONTRACT_ID = "garde";
const CONTRACT_ORDER = ["petite", "garde", "gardeSans", "gardeContre"];
const PASS_BID = "pass";

const OPPONENT_PROFILES = [
  { id: "player", label: "Joueur", risk: 0.95, defense: 0.8, memory: 0.8 },
  { id: "prudent", label: "Prudent", risk: 0.78, defense: 1.08, memory: 0.9 },
  { id: "aggressive", label: "Agressif", risk: 1.18, defense: 0.85, memory: 0.65 },
  { id: "defender", label: "Défenseur", risk: 0.9, defense: 1.22, memory: 1 },
];

const STORAGE_KEY = "coach-tarot-progress-v2";
const LEGACY_STORAGE_KEYS = ["tarot-trainer-progress-v2"];
const DOG_TEST_SEQUENCE = "chien";
