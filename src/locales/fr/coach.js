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
    value: {
      one: "Pli de {points} point.",
      other: "Pli de {points} points.",
    },
    cut: {
      you: {
        one: "Vous gagnez avec {card}, qui coupe la couleur demandée ({suit}). Le pli vaut {points} point.",
        other: "Vous gagnez avec {card}, qui coupe la couleur demandée ({suit}). Le pli vaut {points} points.",
      },
      other: {
        one: "{player} gagne avec {card}, qui coupe la couleur demandée ({suit}). Le pli vaut {points} point.",
        other: "{player} gagne avec {card}, qui coupe la couleur demandée ({suit}). Le pli vaut {points} points.",
      },
    },
    highestTrump: {
      you: {
        one: "Vous gagnez avec {card} : c'est le plus fort atout posé. Le pli vaut {points} point.",
        other: "Vous gagnez avec {card} : c'est le plus fort atout posé. Le pli vaut {points} points.",
      },
      other: {
        one: "{player} gagne avec {card} : c'est le plus fort atout posé. Le pli vaut {points} point.",
        other: "{player} gagne avec {card} : c'est le plus fort atout posé. Le pli vaut {points} points.",
      },
    },
    highestCard: {
      you: {
        one: "Vous gagnez avec {card} : personne n'a coupé et c'est la plus forte carte en {suit}. Le pli vaut {points} point.",
        other: "Vous gagnez avec {card} : personne n'a coupé et c'est la plus forte carte en {suit}. Le pli vaut {points} points.",
      },
      other: {
        one: "{player} gagne avec {card} : personne n'a coupé et c'est la plus forte carte en {suit}. Le pli vaut {points} point.",
        other: "{player} gagne avec {card} : personne n'a coupé et c'est la plus forte carte en {suit}. Le pli vaut {points} points.",
      },
    },
    excuseSlam: {
      you: {
        one: "Vous gagnez avec l'Excuse : jouée au dernier pli d'un chelem, elle l'emporte. Le pli vaut {points} point.",
        other: "Vous gagnez avec l'Excuse : jouée au dernier pli d'un chelem, elle l'emporte. Le pli vaut {points} points.",
      },
      other: {
        one: "{player} gagne avec l'Excuse : jouée au dernier pli d'un chelem, elle l'emporte. Le pli vaut {points} point.",
        other: "{player} gagne avec l'Excuse : jouée au dernier pli d'un chelem, elle l'emporte. Le pli vaut {points} points.",
      },
    },
    plain: {
      you: {
        one: "Vous gagnez le pli. Le pli vaut {points} point.",
        other: "Vous gagnez le pli. Le pli vaut {points} points.",
      },
      other: {
        one: "{player} gagne le pli. Le pli vaut {points} point.",
        other: "{player} gagne le pli. Le pli vaut {points} points.",
      },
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
    only: "{Card} est la seule carte autorisée.",
    tiedBest: "{Card} et {other} se valent : les simulations ne les départagent pas.",
    tied: "{Card} vaut autant que {other} : la différence est trop petite pour compter.",
    contract: "Votre camp gagne la donne {value} fois sur 100 avec {card}, {reference} fois avec {other}.",
    margin: "En moyenne, {card} donne à votre camp {value}, contre {reference} avec {other}.",
    trick: "Dans les simulations, votre camp remporte ce pli {value} fois sur 100 avec {card}, {reference} fois avec {other}.",
    petit: "Le Petit finit dans votre camp {value} fois sur 100 avec {card}, {reference} fois avec {other}.",
    overallBest: "Sur l'ensemble des donnes simulées, {card} rapporte plus de points de marque que {other}.",
    overall: "Sur l'ensemble des donnes simulées, {card} rapporte moins de points de marque que {other}.",
  },
  tactic: {
    allyHolds: {
      you: "Vous tenez le pli pour votre camp.",
      other: "{player} tient le pli pour votre camp.",
    },
    opponentHolds: {
      you: "Vous tenez le pli pour le camp adverse.",
      other: "{player} tient le pli pour le camp adverse.",
    },
    calledSuit: "La couleur appelée est {suit} et le partenaire n'est pas encore connu.",
    longSuit: "{suit} est votre couleur longue : {count} cartes.",
    trumpsLeft: {
      one: "Il reste au plus {count} atout chez les autres.",
      other: "Il reste au plus {count} atouts chez les autres.",
    },
    pointsNeeded: {
      one: "Il manque au plus {points} point à votre camp pour gagner la donne.",
      other: "Il manque au plus {points} points à votre camp pour gagner la donne.",
    },
    lastToPlay: "Vous jouez en dernier : le pli est entièrement connu.",
  },
  before: {
    allyHolds: {
      you: "Avant votre carte, vous teniez le pli pour votre camp.",
      other: "Avant votre carte, {player} tenait le pli pour votre camp.",
    },
    opponentHolds: {
      you: "Avant votre carte, vous teniez le pli pour le camp adverse.",
      other: "Avant votre carte, {player} tenait le pli pour le camp adverse.",
    },
    calledSuit: "Avant votre carte, le partenaire n'était pas encore connu et la couleur appelée était {suit}.",
    longSuit: "Avant votre carte, {suit} était votre couleur longue : {count} cartes.",
    trumpsLeft: {
      one: "Avant votre carte, il restait au plus {count} atout chez les autres.",
      other: "Avant votre carte, il restait au plus {count} atouts chez les autres.",
    },
    pointsNeeded: {
      one: "Avant votre carte, il manquait au plus {points} point à votre camp pour gagner la donne.",
      other: "Avant votre carte, il manquait au plus {points} points à votre camp pour gagner la donne.",
    },
    lastToPlay: "Vous jouiez en dernier : le pli était entièrement connu.",
  },
  choice: {
    only: "{Played} était la seule carte autorisée.",
    best: "{Played} est le meilleur choix ici.",
    tied: "{Played} vaut autant que {best} : les simulations ne les départagent pas.",
    close: "{Played} fait presque aussi bien que {best}.",
    preferred: "Ici, {best} est mieux placé que {played}.",
    contract: "Avec {best}, votre camp gagne la donne {value} fois sur 100, contre {reference} avec {played}.",
    margin: "En moyenne, votre camp finit avec {value} en jouant {best}, et avec {reference} en jouant {played}.",
    overall: "Sur l'ensemble des donnes simulées, {best} rapporte plus de points de marque que {played}.",
  },
  cause: {
    bestTakes: "{Best} donnait le pli à votre camp, pas {played}.",
    cut: {
      one: "Le pli est coupé par le camp adverse : {played} lui donne {points} point.",
      other: "Le pli est coupé par le camp adverse : {played} lui donne {points} points.",
    },
    given: {
      one: "Le pli va au camp adverse : {played} lui donne {points} point.",
      other: "Le pli va au camp adverse : {played} lui donne {points} points.",
    },
    saved: {
      one: "{Best} mettait {points} point à l'abri dans ce pli de votre camp.",
      other: "{Best} mettait {points} points à l'abri dans ce pli de votre camp.",
    },
    exposed: {
      one: "Dans les simulations, votre camp ne prend ce pli que {rate} fois sur 100 avec {played} : son {points} point est exposé.",
      other: "Dans les simulations, votre camp ne prend ce pli que {rate} fois sur 100 avec {played} : ses {points} points sont exposés.",
    },
    rarely: {
      one: "Dans les simulations, votre camp prend rarement ce pli : {played} y expose son {points} point.",
      other: "Dans les simulations, votre camp prend rarement ce pli : {played} y expose ses {points} points.",
    },
    petit: "Le Petit finit dans votre camp {value} fois sur 100 avec {best}, contre {reference} avec {played}.",
    bigTrump: {
      one: "{Played} est un gros atout, dépensé sur un pli qui ne contenait alors que {points} point.",
      other: "{Played} est un gros atout, dépensé sur un pli qui ne contenait alors que {points} points.",
    },
    smallerTrump: "{Best} suffisait pour prendre le pli : {played} pouvait servir plus tard.",
    voidSuit: {
      you: "Avant votre carte, vous n'aviez plus de {suit} : jouer {played} risquait une coupe.",
      other: "Avant votre carte, {player} n'avait plus de {suit} : jouer {played} risquait une coupe.",
    },
    trickRate: "Dans les simulations, votre camp prend ce pli {value} fois sur 100 avec {best}, {reference} fois avec {played}.",
  },
  margin: {
    even: "le score juste à l'objectif",
    ahead: { one: "{count} point d'avance", other: "{count} points d'avance" },
    behind: { one: "{count} point de retard", other: "{count} points de retard" },
  },
  reason: {
    illegal: "{Card} ne respecte pas la couleur ou la surcoupe obligatoire.",
    lead: "Vous entamez : la carte choisie fixe la couleur du pli.",
    bigTrumpLead: "Un gros atout peut prendre le contrôle, mais il engage une ressource forte.",
    follow: "Vous fournissez {suit}, la couleur demandée.",
    lowFollow: "Vous limitez les points donnés en jouant une petite carte.",
    cut: "Vous coupez (atout sur une couleur) et prenez le pli pour le moment.",
    smallestCut: "C'est le plus petit atout suffisant : vous gardez les gros atouts.",
    overtrump: "Vous montez à l'atout, comme la règle le demande.",
    underTrump: "Vous jouez atout sans reprendre le pli.",
    loadAlly: {
      you: "Vous tenez déjà le pli pour ce camp : y ajouter des points rapporte si le pli vous reste.",
      other: "{player} tient déjà le pli pour votre camp : y ajouter des points rapporte si le pli vous reste.",
    },
    followAlly: "Votre allié tient le pli : vous pouvez l'accompagner sans dépenser une carte forte.",
    takeBack: "Vous reprenez le pli au {camp} pour le moment.",
    giftRoyal: "Le {camp} tient le pli : lui donner une carte à points est dangereux.",
    limitLoss: "Le camp adverse tient le pli : vous limitez les points abandonnés.",
    allyVoid: {
      you: "Vous n'avez plus de {suit} et pouvez couper ensuite : gardez {card}.",
      other: "{player} n'a plus de {suit} : gardez {card} si votre allié peut couper derrière vous.",
    },
    opponentVoid: {
      you: "Vous n'avez plus de {suit} : jouer {card} risque une coupe.",
      other: "{player} n'a plus de {suit} : jouer {card} risque une coupe.",
    },
    boutSafe: "{Card} reste à votre camp.",
    boutUnsafe: "Jouer {card}, un bout, sans sécurité coûte très cher si le pli vous échappe.",
    royalRisk: "{Card} risque d'aller au camp adverse avec ses points.",
    bigTrick: "Le pli contient beaucoup de points : le garder dans votre camp compte vraiment.",
    excuse: "L'Excuse sauve ses points, mais elle ne prend pas le pli.",
    excuseLast: "Au dernier pli, l'Excuse passe dans l'autre camp avec ses points.",
    excuseSlam: "Au dernier pli d'un chelem, l'Excuse prend le pli.",
    none: "{Card} n'apporte pas d'avantage net dans cette position.",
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
