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

const STRATEGY_LESSONS = [
  {
    title: "Lire sa main avant d'enchérir",
    text:
      "Comptez les bouts, les gros atouts, les rois et les longues couleurs. Une main forte doit pouvoir prendre des plis et protéger ses bouts après l'écart.",
    scenario: 4,
  },
  {
    title: "Choisir quand couper",
    text:
      "Couper sert à prendre la main, mais chaque atout dépensé réduit votre contrôle futur. Le bon réflexe est de couper petit quand le pli est faible et de garder les gros atouts pour les plis chargés.",
    scenario: 1,
  },
  {
    title: "Protéger les bouts",
    text:
      "Le Petit, le 21 et l'Excuse valent cher pour le contrat. Un bout joué sans sécurité doit compenser par un gain clair: sauver un pli lourd, reprendre la main, ou éviter une perte forcée.",
    scenario: 2,
  },
  {
    title: "Défausser utilement",
    text:
      "Quand vous ne pouvez ni fournir ni couper, la défausse doit retirer une carte faible ou dangereuse. Garder les rois et dames devient prioritaire si l'adversaire contrôle encore la couleur.",
    scenario: 3,
  },
  {
    title: "Charger ou sauver",
    text:
      "En défense, chargez un pli promis à votre camp, mais ne donnez pas une tête quand le preneur peut encore couper ou surcouper.",
    scenario: 4,
  },
  {
    title: "Compter les atouts",
    text:
      "Mémoriser les atouts tombés permet d'anticiper les fins de pli, de protéger le Petit et de savoir quand un gros atout devient maître.",
    scenario: 2,
  },
  {
    title: "Finir une couleur",
    text:
      "Quand une couleur est épuisée chez un adversaire, chaque retour dans cette couleur peut forcer une coupe ou une défausse utile.",
    scenario: 0,
  },
];
