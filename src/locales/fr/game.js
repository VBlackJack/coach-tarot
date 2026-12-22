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

registerMessages("fr", "game", {
  seat: {
    user: "Vous",
    east: "Est",
    north: "Nord",
    west: "Ouest",
    northEast: "Nord-Est",
    northWest: "Nord-Ouest",
    fallback: "J{number}",
    you: "vous",
  },
  suit: {
    spades: "Pique",
    hearts: "Coeur",
    diamonds: "Carreau",
    clubs: "Trèfle",
    trump: "Atout",
    excuse: "Excuse",
  },
  card: {
    rank: { ace: "As", jack: "Valet", knight: "Cavalier", queen: "Dame", king: "Roi" },
    suitName: "{rank} de {suit}",
    trumpName: "Atout {value}",
    excuse: "Excuse",
    trumpShort: "A{value}",
    excuseShort: "Exc",
    unknown: "Carte inconnue : {id}",
  },
  speed: { slow: "Lente", normal: "Normale", fast: "Rapide" },
  level: { beginner: "Débutant", normal: "Normal", strong: "Fort" },
  coachMode: { none: "Sans aide", hint: "Indice avant", review: "Analyse après", full: "Coach complet" },
  panel: { actions: "Actions", coach: "Coach", score: "Score", history: "Historique", settings: "Réglages" },
  mode: {
    home: "Accueil",
    learn: "S'entraîner",
    guided: "Avec le coach",
    versus: "Partie libre",
    strategy: "Stratégie",
  },
  contract: {
    petite: "Petite",
    garde: "Garde",
    gardeSans: "Garde sans le chien",
    gardeContre: "Garde contre le chien",
  },
  profile: { player: "Joueur", prudent: "Prudent", aggressive: "Agressif", defender: "Défenseur" },
  handful: {
    single: "poignée",
    double: "double poignée",
    triple: "triple poignée",
    announced: {
      you: "Vous annoncez une {level} ({bonus} points).",
      other: "{player} annonce une {level} ({bonus} points).",
    },
  },
  role: {
    bidding: "Enchères",
    taker: "Preneur",
    partner: "Partenaire",
    defense: "Défense",
    unknown: "Camp inconnu",
  },
  camp: { taker: "camp preneur", defense: "camp défenseur", unknown: "camp" },
  illegal: {
    follow: "Vous devez fournir {suit}.",
    cut: "Vous devez couper avec un atout.",
    overtrump: "Vous devez monter à l'atout.",
    calledSuit: "La première entame ne peut pas être dans la couleur appelée, sauf avec la carte appelée.",
    other: "Cette carte n'est pas jouable dans ce pli.",
  },
  deal: {
    dogBuilt: {
      one: "Chien constitué pendant la donne : {count} carte.",
      other: "Chien constitué pendant la donne : {count} cartes.",
    },
    started: {
      you: "Nouvelle donne à {count} joueurs. Vous entamerez le premier pli après les enchères.",
      other: "Nouvelle donne à {count} joueurs. {player} entamera le premier pli après les enchères.",
    },
    resumed: "Donne reprise à {count} joueurs.",
    petitSec: {
      you: "Vous avez le petit sec : la donne est annulée avant les enchères.",
      other: "Petit sec chez {player} : la donne est annulée avant les enchères.",
    },
    dogTestLog: "Donne de test chien : les adversaires passent.",
    dogTestFeedback: "Donne de test chien activée : annoncez Petite ou Garde, les adversaires passeront.",
  },
  bidding: {
    pass: {
      you: "Vous passez.",
      other: "{player} passe.",
    },
    bid: {
      you: "Vous annoncez {contract}.",
      other: "{player} annonce {contract}.",
    },
    tooLow: "Cette enchère ne monte pas assez haut.",
    passedOut: "La donne est passée par tous les joueurs.",
    passedOutFeedback: "Tout le monde passe. Passez à la donne suivante.",
    taker: {
      you: "Vous devenez preneur sur {contract}.",
      other: "{player} devient preneur sur {contract}.",
    },
  },
  call: {
    called: {
      you: "Vous appelez : {card}.",
      other: "{player} appelle : {card}.",
    },
    prompt: "Appelez une carte pour désigner votre partenaire.",
    revealed: {
      you: "La carte appelée est jouée : vous êtes partenaire.",
      other: "La carte appelée est jouée : {player} est partenaire.",
    },
  },
  dog: {
    prompt: "Prenez le chien, puis faites votre écart.",
    revealed: "{player} montre le chien.",
    taken: {
      you: "Vous prenez le chien.",
      other: "{player} prend le chien.",
    },
    takenByUser: "Vous prenez le chien et préparez votre écart.",
    cards: {
      you: "Vous ajoutez à votre score les cartes du chien ({count}).",
      other: "{player} ajoute à son score les cartes du chien ({count}).",
    },
    defense: "Le chien est réservé à la défense pour le score.",
  },
  discard: {
    prompt: {
      one: "Sélectionnez {count} carte autorisée pour l'écart.",
      other: "Sélectionnez {count} cartes autorisées pour l'écart.",
    },
    protectedTitle: "Carte protégée : {card}",
    protectedHigh: "Un roi ou un bout ne va jamais à l'écart.",
    protectedTrump: "Un atout ne va à l'écart que s'il n'y a pas assez d'autres cartes.",
    refused: "{card} ne peut pas aller à l'écart. {reason}",
    full: "Impossible d'ajouter {card} : l'écart compte déjà {count} cartes. Retirez-en une d'abord.",
    selected: "{selected} / {required} cartes sélectionnées pour l'écart.",
    count: "L'écart doit contenir exactement {count} cartes.",
    invalid: "Écart refusé : ni roi ni bout, et des atouts seulement s'il n'y a pas assez d'autres cartes.",
    done: {
      you: "Vous écartez {count} cartes.",
      other: "{player} écarte {count} cartes.",
    },
    shownTrumps: "Atouts montrés à la défense : {cards}.",
    accepted: "Écart validé. La partie commence.",
    opponentDone: {
      you: "Vous avez fait votre écart.",
      partner: "{player} a fait son écart. Vous êtes son partenaire secret : ne le montrez pas encore.",
      defense: "{player} a fait son écart. Vous jouez en défense.",
    },
  },
  play: {
    playedBy: {
      you: "Vous jouez {card}.",
      other: "{player} joue {card}.",
    },
    excuseKept: {
      you: "L'Excuse vous reste.",
      other: "L'Excuse reste à {player}.",
    },
    excuseMoved: "L'Excuse change de camp.",
    compensation: {
      you: "Vous donnez une carte basse à {to} en échange de l'Excuse.",
      other: "{from} donne une carte basse à {to} en échange de l'Excuse.",
    },
    trickWon: {
      you: {
        one: "Vous remportez le pli {trick} ({points} point marqué).",
        other: "Vous remportez le pli {trick} ({points} points marqués).",
      },
      other: {
        one: "{player} remporte le pli {trick} ({points} point marqué).",
        other: "{player} remporte le pli {trick} ({points} points marqués).",
      },
    },
    lead: {
      you: "Vous prenez la main.",
      other: "{player} prend la main.",
    },
    finishedWon: {
      you: {
        one: "Donne terminée. Vous réussissez votre {contract} de {points} point.",
        other: "Donne terminée. Vous réussissez votre {contract} de {points} points.",
      },
      other: {
        one: "Donne terminée. {player} réussit sa {contract} de {points} point.",
        other: "Donne terminée. {player} réussit sa {contract} de {points} points.",
      },
    },
    finishedLost: {
      you: {
        one: "Donne terminée. Vous chutez votre {contract} de {points} point.",
        other: "Donne terminée. Vous chutez votre {contract} de {points} points.",
      },
      other: {
        one: "Donne terminée. {player} chute sa {contract} de {points} point.",
        other: "Donne terminée. {player} chute sa {contract} de {points} points.",
      },
    },
    trickPending: "Le pli est complet, les cartes vont être ramassées.",
    wait: "Attendez votre tour.",
    blockedTitle: "Carte bloquée : {card}",
    blockedFeedback: "Carte bloquée.",
    hintTitle: "Aide avant de jouer",
  },
  first: {
    feedback: "Première partie : laissez-vous guider étape par étape, sans chercher à tout mémoriser.",
    log: "Parcours première partie lancé.",
    dogTest: "Donne de test chien activée.",
  },
  stored: {
    feedbackTitle: "Retour du coach",
    illegalTitle: "Carte non jouable",
    headline: "Carte jouable",
  },
  ui: {
    nextDeal: "Donne suivante",
    replayDeal: "Rejouer cette donne",
    continueDeal: "Continuer",
    callTitle: "Appel du partenaire",
    callWaiting: "Le preneur appelle une carte.",
    revealDetail: "Regardez le chien, puis continuez : {player} fera son écart.",
    cancelledTitle: "Donne annulée",
    cancelledDetail: "Petit sec ({player}) : voici la main concernée.",
    passedOutTitle: "Donne passée",
    passedOutDetail: "Tous les joueurs ont passé.",
    confirmTitle: "Abandonner la donne en cours ?",
    confirmDetail: "La donne en cours sera perdue.",
    confirmSheetTitle: "Effacer la feuille de score ?",
    confirmSheetDetail: "La feuille de score de cette partie sera effacée.",
    confirmSheetDealDetail: "La feuille de score de cette partie sera effacée et la donne en cours sera perdue.",
    confirmSheet: "Effacer la feuille",
    cancelSheet: "Annuler",
    confirm: "Abandonner la donne",
    keepDeal: "Continuer la donne",
  },
});
