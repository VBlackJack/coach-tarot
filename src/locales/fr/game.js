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
    unknown: "Carte inconnue: {id}",
  },
  speed: { slow: "Lente", normal: "Normale", fast: "Rapide" },
  level: { beginner: "Débutant", normal: "Normal", strong: "Fort" },
  coachMode: { none: "Sans aide", hint: "Indice avant", review: "Analyse après", full: "Coach complet" },
  panel: { actions: "Actions", coach: "Coach", score: "Score", history: "Historique", settings: "Réglages" },
  mode: {
    home: "Accueil",
    learn: "Apprentissage",
    guided: "Partie guidée",
    versus: "Contre ordinateur",
    strategy: "Stratégies",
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
    announced: "{player} annonce une {level} ({bonus} points).",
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
      one: "Chien constitué pendant la donne: {count} carte.",
      other: "Chien constitué pendant la donne: {count} cartes.",
    },
    started: "Nouvelle donne à {count} joueurs. {player} entamera le premier pli après les enchères.",
    resumed: "Donne reprise à {count} joueurs.",
    petitSec: "Petit sec chez {player}: la donne est annulée avant les enchères.",
    dogTestLog: "Easter egg chien: main de test et adversaires verrouillés sur passe.",
    dogTestFeedback: "Donne de test chien activée: annoncez Petite ou Garde, les adversaires passeront.",
  },
  bidding: {
    pass: "{player} passe.",
    bid: "{player} annonce {contract}.",
    tooLow: "Cette enchère ne monte pas assez haut.",
    passedOut: "La donne est passée par tous les joueurs.",
    passedOutFeedback: "Tout le monde passe. Passez à la donne suivante.",
    taker: "{player} devient preneur sur {contract}.",
  },
  call: {
    called: "{player} appelle: {card}.",
    prompt: "Appelez une carte pour désigner votre partenaire.",
    revealed: "La carte appelée est jouée: {player} est partenaire.",
  },
  dog: {
    prompt: "Prenez le chien, puis faites votre écart.",
    revealed: "{player} montre le chien.",
    taken: "{player} prend le chien.",
    takenByUser: "{player} prend le chien et prépare son écart.",
    cards: "{player} ajoute à son score les cartes du chien ({count}).",
    defense: "Le chien est réservé à la défense pour le score.",
  },
  discard: {
    prompt: {
      one: "Sélectionnez {count} carte autorisée pour l'écart.",
      other: "Sélectionnez {count} cartes autorisées pour l'écart.",
    },
    protectedTitle: "{card} est protégée",
    protectedCard: "Carte protégée",
    protectedReason: "Cette carte ne peut pas aller à l'écart tant qu'une carte plus faible est disponible.",
    protectedFeedback: "Carte protégée pour l'écart.",
    selected: "{selected} / {required} cartes sélectionnées pour l'écart.",
    count: "L'écart doit contenir exactement {count} cartes.",
    invalid: "Écart refusé: ni roi ni bout, et des atouts seulement s'il n'y a pas assez d'autres cartes.",
    done: "{player} écarte {count} cartes.",
    shownTrumps: "Atouts montrés à la défense: {cards}.",
    accepted: "Écart validé. La partie commence.",
    opponentDone: "{player} a fait son écart. Vous jouez en défense.",
    suggestion: "Suggestion du coach appliquée: {cards}.",
  },
  play: {
    played: "{player} joue {card}.",
    excuseKept: "L'Excuse reste à {player}.",
    excuseMoved: "L'Excuse change de camp.",
    compensation: "{from} donne une carte basse à {to} en échange de l'Excuse.",
    trickWon: "{player} remporte le pli {trick} ({points} points marqués).",
    lead: "{player} prend la main.",
    finishedWon: "Donne terminée. {player} réussit {contract} de {points} point(s).",
    finishedLost: "Donne terminée. {player} chute {contract} de {points} point(s).",
    trickPending: "Le pli est complet, les cartes vont être ramassées.",
    wait: "Attendez votre tour.",
    blockedTitle: "{card} est bloquée",
    blockedFeedback: "Carte bloquée.",
    analysisTitle: "Analyse de votre coup",
    hintTitle: "Aide avant de jouer",
    goodChoice: "Bon choix: {headline}.",
    betterCard: "Coach: {card} était mieux évaluée ({best} contre {played}).",
  },
  first: {
    feedback: "Première partie: laissez-vous guider étape par étape, sans chercher à tout mémoriser.",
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
    revealTitle: "Le chien du preneur",
    revealDetail: "Regardez le chien, puis continuez: {player} fera son écart.",
    cancelledTitle: "Donne annulée",
    cancelledDetail: "Petit sec chez {player}: voici sa main.",
    passedOutTitle: "Donne passée",
    passedOutDetail: "Tous les joueurs ont passé.",
    confirmTitle: "Abandonner la donne en cours ?",
    confirmDetail: "La donne en cours sera perdue.",
    confirm: "Abandonner",
    cancel: "Continuer à jouer",
  },
});
