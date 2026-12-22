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

const SCENARIOS = [
  {
    title: "Fournir avant de couper",
    focus: "Règle de couleur",
    difficulty: "Débutant",
    lesson:
      "Si une couleur est demandée et que vous en avez, vous devez fournir cette couleur. Couper avec un atout serait illégal, même si l'atout gagne le pli.",
    goal: "Identifier les cartes jouables, puis choisir la moins coûteuse.",
    currentPlayer: 0,
    leader: 1,
    trick: [
      { player: 1, card: "hearts-R" },
    ],
    hands: [
      ["hearts-1", "hearts-9", "trump-1", "spades-R", "clubs-7", "excuse"],
      ["hearts-R", "diamonds-5", "clubs-3", "trump-8"],
      ["hearts-D", "spades-3", "clubs-R", "trump-4"],
      ["hearts-7", "diamonds-R", "spades-10", "trump-12"],
    ],
  },
  {
    title: "Couper sans gaspiller",
    focus: "Gestion des atouts",
    difficulty: "Intermédiaire",
    lesson:
      "Quand vous n'avez pas la couleur demandée, vous devez couper si vous possédez un atout. Si personne n'a coupé plus haut, le plus petit atout suffisant garde vos gros atouts pour plus tard.",
    goal: "Prendre le pli avec le coût minimal.",
    currentPlayer: 0,
    leader: 1,
    trick: [
      { player: 1, card: "diamonds-D" },
      { player: 2, card: "diamonds-10" },
    ],
    hands: [
      ["trump-3", "trump-11", "trump-21", "spades-8", "clubs-C", "excuse"],
      ["diamonds-D", "diamonds-4", "spades-2", "trump-7"],
      ["diamonds-10", "hearts-R", "clubs-6", "trump-14"],
      ["diamonds-R", "spades-D", "clubs-1", "trump-9"],
    ],
  },
  {
    title: "Surcouper et sauver le Petit",
    focus: "Petit en danger",
    difficulty: "Intermédiaire",
    lesson:
      "À l'atout, si vous pouvez monter au-dessus du meilleur atout déjà posé, vous devez le faire. Cela peut éviter de livrer le Petit quand un atout supérieur est disponible.",
    goal: "Respecter la surcoupe obligatoire sans sacrifier un bout.",
    currentPlayer: 0,
    leader: 1,
    trick: [
      { player: 1, card: "trump-18" },
    ],
    hands: [
      ["trump-1", "trump-5", "trump-20", "spades-R", "diamonds-2", "clubs-8"],
      ["trump-18", "hearts-5", "spades-4", "clubs-R"],
      ["trump-21", "hearts-D", "clubs-2", "diamonds-6"],
      ["trump-7", "hearts-1", "clubs-D", "spades-6"],
    ],
  },
  {
    title: "Défausser quand tout est perdu",
    focus: "Défausse",
    difficulty: "Débutant",
    lesson:
      "Sans couleur demandée et sans atout, vous ne pouvez pas gagner le pli. La meilleure carte est souvent une petite carte sans valeur, pas une tête que vous pourriez sauver plus tard.",
    goal: "Limiter les points donnés à l'adversaire.",
    currentPlayer: 0,
    leader: 1,
    trick: [
      { player: 1, card: "clubs-R" },
      { player: 2, card: "clubs-10" },
      { player: 3, card: "clubs-D" },
    ],
    hands: [
      ["spades-2", "spades-R", "hearts-D", "diamonds-1", "diamonds-C", "excuse"],
      ["clubs-R", "trump-6", "hearts-4", "diamonds-9"],
      ["clubs-10", "trump-8", "spades-5", "diamonds-R"],
      ["clubs-D", "trump-4", "hearts-7", "spades-C"],
    ],
  },
  {
    title: "Prendre la main au bon moment",
    focus: "Contrôle",
    difficulty: "Avancé",
    lesson:
      "Un gros atout dépensé pour un pli vide est rarement rentable. Sur un pli chargé en points, prendre la main peut protéger votre camp et vous donner l'initiative au pli suivant.",
    goal: "Comparer le gain immédiat avec la valeur de contrôle de la carte.",
    currentPlayer: 0,
    leader: 1,
    trick: [
      { player: 1, card: "spades-R" },
      { player: 2, card: "spades-D" },
    ],
    hands: [
      ["spades-1", "trump-9", "trump-21", "hearts-3", "clubs-9", "excuse"],
      ["spades-R", "diamonds-4", "trump-3", "hearts-8"],
      ["spades-D", "diamonds-D", "trump-12", "clubs-5"],
      ["spades-C", "diamonds-R", "trump-17", "clubs-2"],
    ],
  },
];
