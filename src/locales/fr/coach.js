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

registerMessages("fr", "coach", {
  article: {
    masculine: "le {card}",
    feminine: "la {card}",
    elided: "l'{card}",
  },
  trick: {
    value: "Pli de {points} points.",
    cut: {
      you: "Vous gagnez avec {card}, qui coupe la couleur demandée ({suit}). Le pli vaut {points} points.",
      other: "{player} gagne avec {card}, qui coupe la couleur demandée ({suit}). Le pli vaut {points} points.",
    },
    highestTrump: {
      you: "Vous gagnez avec {card} : c'est le plus fort atout posé. Le pli vaut {points} points.",
      other: "{player} gagne avec {card} : c'est le plus fort atout posé. Le pli vaut {points} points.",
    },
    highestCard: {
      you: "Vous gagnez avec {card} : personne n'a coupé et c'est la plus forte carte en {suit}. Le pli vaut {points} points.",
      other:
        "{player} gagne avec {card} : personne n'a coupé et c'est la plus forte carte en {suit}. Le pli vaut {points} points.",
    },
    excuseSlam: {
      you: "Vous gagnez avec l'Excuse : jouée au dernier pli d'un chelem, elle l'emporte. Le pli vaut {points} points.",
      other: "{player} gagne avec l'Excuse : jouée au dernier pli d'un chelem, elle l'emporte. Le pli vaut {points} points.",
    },
    plain: {
      you: "Vous gagnez le pli. Le pli vaut {points} points.",
      other: "{player} gagne le pli. Le pli vaut {points} points.",
    },
  },
  headline: {
    illegal: "Carte non jouable",
    helps: "{card} aide votre camp à tenir le pli",
    takes: "{card} prend le pli pour le moment",
    gains: "{card} rapporte des points à votre camp",
    careful: "{card} demande de la prudence",
    playable: "{card} reste jouable",
  },
  verdict: {
    best: "{card} : le meilleur choix",
    tied: "{card} : au niveau du meilleur choix",
    close: "{card} : très proche du meilleur choix",
    weaker: "{card} : un peu moins efficace",
    costly: "{card} : coûte cher ici",
  },
  simulation: {
    only: "C'est la seule carte autorisée.",
    tiedBest: "Cette carte et {other} se valent : les simulations ne les départagent pas.",
    tied: "Cette carte vaut autant que {other} : la différence est trop petite pour compter.",
    contract: "Votre camp gagne la donne {value} fois sur 100 avec cette carte, {reference} fois avec {other}.",
    margin: "En moyenne, cette carte donne à votre camp {value}, contre {reference} avec {other}.",
    trick: "Votre camp remporte ce pli {value} fois sur 100 avec cette carte, {reference} fois avec {other}.",
    petit: "Le Petit finit dans votre camp {value} fois sur 100 avec cette carte, {reference} fois avec {other}.",
    overallBest: "Sur l'ensemble des donnes simulées, cette carte rapporte plus de points de marque que {other}.",
    overall: "Sur l'ensemble des donnes simulées, cette carte rapporte moins de points de marque que {other}.",
  },
  margin: {
    even: "le score juste à l'objectif",
    ahead: { one: "{count} point d'avance", other: "{count} points d'avance" },
    behind: { one: "{count} point de retard", other: "{count} points de retard" },
  },
  reason: {
    illegal: "Cette carte ne respecte pas la couleur ou la surcoupe obligatoire.",
    lead: "Vous entamez : la carte choisie fixe la couleur du pli.",
    bigTrumpLead: "Un gros atout peut prendre le contrôle, mais il engage une ressource forte.",
    follow: "Vous fournissez {suit}, la couleur demandée.",
    lowFollow: "Vous limitez les points donnés en jouant une petite carte.",
    cut: "Vous coupez (atout sur une couleur) et prenez le pli pour le moment.",
    smallestCut: "C'est le plus petit atout suffisant : vous gardez les gros atouts.",
    overtrump: "Vous montez à l'atout, comme la règle le demande.",
    underTrump: "Vous jouez atout sans reprendre le pli.",
    loadAlly: {
      you: "Vous tenez déjà le pli pour ce camp : y ajouter des points rapporte sans rendre la main.",
      other: "{player} tient déjà le pli pour votre camp : y ajouter des points rapporte sans rendre la main.",
    },
    followAlly: "Votre allié tient le pli : vous pouvez l'accompagner sans dépenser une carte forte.",
    takeBack: "Vous reprenez le pli au {camp}, ce qui protège les points de votre camp.",
    giftRoyal: "Le {camp} tient le pli : lui donner une carte à points est dangereux.",
    limitLoss: "Le camp adverse tient le pli : vous limitez les points abandonnés.",
    allyVoid: {
      you: "Vous n'avez plus de {suit} : ce gros atout peut être gardé, puisque vous pouvez couper ensuite.",
      other: "{player} n'a plus de {suit} : gardez ce gros atout si votre allié peut couper derrière vous.",
    },
    opponentVoid: {
      you: "Vous n'avez plus de {suit} : cette carte à points peut être coupée.",
      other: "{player} n'a plus de {suit} : cette carte à points peut être coupée par le camp adverse.",
    },
    boutSafe: "Ce bout est joué dans une situation où il a de bonnes chances de rester à votre camp.",
    boutUnsafe: "Un bout joué sans sécurité coûte très cher si le pli vous échappe.",
    royalRisk: "Cette carte à points risque d'aller au camp adverse.",
    bigTrick: "Le pli contient beaucoup de points : le garder dans votre camp compte vraiment.",
    excuse: "L'Excuse sauve ses points, mais elle ne prend pas le pli.",
    excuseLast: "Au dernier pli, l'Excuse passe dans l'autre camp avec ses points.",
    excuseSlam: "Au dernier pli d'un chelem, l'Excuse prend le pli.",
    none: "Carte jouable, sans avantage net dans cette position.",
  },
  bid: {
    success: "Réussite estimée en {contract} : environ {rate} fois sur 100.",
    bouts: { one: "{count} bout : il faut {target} points pour gagner.", other: "{count} bouts : il faut {target} points pour gagner." },
    trumps: "Atouts : {count}.",
    trumpsHigh: "Atouts : {count}, dont {high} gros ({strength} et plus).",
    noBout: "Point faible : il faut {target} points pour gagner, l'objectif le plus haut.",
    forced: "L'enchère déjà annoncée impose un contrat plus haut que la Garde : {contract} se tente car sa moyenne reste positive.",
    fewTrumps: "Point faible : peu d'atouts, vous reprendrez difficilement la main.",
    exposedPetit: "Point faible : le Petit a peu d'atouts pour le protéger.",
    bareQueen: "Point faible : la Dame de {suit} est sans son Roi.",
    looseSuit: "Point faible : une longue suite de {suit} sans le Roi.",
    outbid: "L'enchère en cours est déjà plus haute que ce que vaut cette main.",
  },
  call: {
    backing: "Vous avez la carte juste en dessous : avec {card} chez votre partenaire, vous tenez la couleur.",
    length: {
      one: "Vous avez {count} carte en {suit} : vous pourrez faire venir votre partenaire.",
      other: "Vous avez {count} cartes en {suit} : vous pourrez faire venir votre partenaire.",
    },
    void: "Quand votre partenaire prendra la main à {suit}, vous pourrez couper.",
    partner: "La carte appelée désigne votre partenaire.",
    alone: "Vous appelez une carte de votre jeu : vous jouez seul, avec une main très forte.",
  },
});
