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

registerMessages("fr", "content", {
  level: { beginner: "Débutant", intermediate: "Intermédiaire", advanced: "Avancé" },
  camp: { taker: "Vous attaquez", defense: "Vous défendez" },
  scenario: {
    follow: {
      title: "Fournir avant de couper",
      focus: "Règle de couleur",
      lesson:
        "Si vous avez la couleur demandée, vous devez la fournir. Couper avec un atout serait interdit, même si l'atout gagnait le pli. Seule l'Excuse se joue à la place.",
      goal: "Parmi les cartes jouables, choisissez la moins coûteuse.",
      why: "Le Roi est déjà posé : donnez un petit Coeur et gardez l'Excuse pour un pli où vous ne voulez rien perdre.",
    },
    cut: {
      title: "Couper sans gaspiller",
      focus: "Gestion des atouts",
      lesson:
        "Quand vous n'avez pas la couleur demandée, vous devez couper si vous avez un atout. Le plus petit atout qui suffit à tenir le pli garde vos gros atouts pour plus tard.",
      goal: "Prenez le pli au moindre coût.",
      why: "Personne n'a encore coupé : votre plus petit atout suffit à prendre le pli, et le 11 comme le 21 restent en main.",
    },
    climb: {
      title: "Monter à l'atout et sauver le Petit",
      focus: "Petit en danger",
      lesson:
        "Quand l'atout est demandé, vous devez monter au-dessus du plus fort atout déjà posé si vous le pouvez. La règle vous interdit ici de poser le Petit.",
      goal: "Voyez quelles cartes la règle interdit, puis montez à l'atout.",
      why: "Le 18 est posé : seul le 20 monte au-dessus. Le Petit et le 5 sont interdits.",
    },
    discard: {
      title: "Défausser quand tout est perdu",
      focus: "Défausse",
      lesson:
        "Sans la couleur demandée et sans atout, vous ne pouvez pas gagner le pli. Jouez une petite carte sans valeur, pas une tête que vous pourriez sauver plus tard.",
      goal: "Limitez les points donnés à l'adversaire.",
      why: "Un petit 2 ou un as ne coûte qu'un demi-point. Vos Roi, Dame et Cavalier serviront plus tard.",
    },
    control: {
      title: "Prendre la main au bon moment",
      focus: "Contrôle",
      lesson:
        "Le pli est chargé et vous n'avez plus de Pique : vous devez couper. Un joueur parle après vous, mais rien ne dit qu'il n'a plus de Pique.",
      goal: "Comparez les points à prendre avec la valeur de l'atout dépensé.",
      why: "Tant que le dernier joueur fournit, le 9 suffit à prendre le pli. Le 21 est plus sûr, mais il coûte votre meilleur atout.",
    },
    load: {
      title: "Charger le pli de son partenaire",
      focus: "Charger",
      lesson:
        "Est, le preneur, a ouvert Pique. Nord, votre partenaire, a coupé avec le 13 et vous jouez en dernier : personne ne peut plus reprendre ce pli.",
      goal: "Mettez des points à l'abri dans le camp de la défense.",
      why: "Le pli est acquis à votre camp : le Cavalier de Pique y rapporte 2,5 points. Gardé en main, il risque d'être pris.",
    },
    keepKing: {
      title: "Ne pas donner son Roi à la coupe",
      focus: "Protéger ses têtes",
      lesson:
        "Nord, votre partenaire, ouvre Pique. Ouest n'a ni Pique ni atout et se défausse. Est, le preneur, a déjà coupé à Pique et joue après vous.",
      goal: "Fournissez sans offrir de points au preneur.",
      why: "Le preneur va couper : le Roi serait perdu, et la donne avec lui. Fournissez le 4 et gardez le Roi pour le moment où le preneur n'aura plus d'atout.",
    },
    longSuit: {
      title: "Ouvrir sa longue à travers le preneur",
      focus: "Entame en défense",
      lesson:
        "Vous avez la main. Votre longue est le Trèfle. Est, le preneur, joue juste après vous : vos partenaires parlent derrière lui.",
      goal: "Choisissez la carte d'entame.",
      why: "Un petit Trèfle oblige le preneur à jouer le premier, avant vos deux partenaires. Vos atouts restent pour plus tard.",
    },
    petit: {
      title: "Sauver le Petit",
      focus: "Petit au chaud",
      lesson:
        "Est a ouvert atout avec le 18, Nord, le preneur, a mis le 9 et Ouest, votre partenaire, tient le pli avec le 20. Vous jouez en dernier.",
      goal: "Mettez votre Petit en sécurité.",
      why: "Votre partenaire ne peut plus être dépassé : le Petit et ses 4,5 points restent à la défense. Une occasion pareille ne se représente pas toujours.",
    },
  },
  lesson: {
    readHand: {
      title: "Lire sa main avant d'enchérir",
      text: "Comptez les bouts, les gros atouts, les Rois et les longues couleurs. Une main forte doit pouvoir prendre des plis et protéger ses bouts après l'écart.",
    },
    cut: {
      title: "Choisir quand couper",
      text: "Couper donne la main, mais chaque atout dépensé réduit votre contrôle. Coupez petit quand le pli est faible et gardez les gros atouts pour les plis chargés.",
    },
    bouts: {
      title: "Protéger les bouts",
      text: "Le Petit, le 21 et l'Excuse changent l'objectif du contrat. Le Petit est le plus exposé : ne le jouez que sur un pli sûr ou quand la règle vous y oblige.",
    },
    discard: {
      title: "Défausser utilement",
      text: "Quand vous ne pouvez ni fournir ni couper, jetez une carte sans valeur. Gardez Rois et Dames tant qu'ils ont une chance de prendre.",
    },
    control: {
      title: "Prendre la main au bon moment",
      text: "Un gros atout sur un pli vide est rarement rentable. Sur un pli chargé, il protège les points et vous donne l'initiative.",
    },
    load: {
      title: "Charger en défense",
      text: "Quand le pli est acquis à votre camp, donnez-lui vos plus grosses cartes. Attendez d'être sûr que le preneur ne peut plus reprendre.",
    },
    keepKing: {
      title: "Ne pas offrir ses têtes",
      text: "Un Roi joué alors que le preneur peut encore couper est un cadeau. Fournissez petit et attendez une meilleure occasion.",
    },
    longSuit: {
      title: "Ouvrir sa longue",
      text: "En défense, rejouez votre couleur longue : le preneur finit par couper et s'use en atouts. C'est encore mieux quand il joue juste après vous : vos partenaires jouent alors après lui.",
    },
    petit: {
      title: "Sauver et chasser le Petit",
      text: "Si votre partenaire tient le pli à coup sûr, donnez-lui le Petit. En défense, faites aussi tomber l'atout pour forcer le Petit adverse à sortir.",
    },
    countTrumps: {
      title: "Compter les atouts",
      text: "Retenez les atouts tombés : vous saurez quand un gros atout devient maître et si le Petit peut encore être pris.",
    },
    emptySuit: {
      title: "Fournir d'abord",
      text: "La couleur demandée passe avant tout. Vérifiez vos cartes de cette couleur avant de penser à l'atout.",
    },
  },
});
