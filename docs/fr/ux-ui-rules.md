# Règles UX et UI

[English version](../ux-ui-rules.md)

Choix de conception de la table. Règles du jeu et décisions du coach : voir [architecture.md](architecture.md).

## Pages

Accueil, S'entraîner (exercices et leçons), Avec le coach, Partie libre, Stratégie. L'accueil permet de reprendre une donne en cours.

## Un seul écran

Tout ce qu'il faut pour jouer tient dans la fenêtre, sans défilement de la page. De haut en bas :

1. **Barre d'état** : à qui de jouer, couleur demandée, contrat et preneur, carte appelée à 5 joueurs, numéro de la donne et du pli.
2. **Tapis** : il prend la hauteur restante. Chaque place affiche son nom, ses badges (donneur, preneur, partenaire une fois connu), les plis gagnés, la poignée annoncée et, pendant les enchères, ce qui a été dit. Le pli est regroupé au centre, chaque carte du côté de son joueur. La carte qui mène est signalée sur la place et la carte, jamais par un encart qui masque quelque chose. Un clic ramasse un pli complet. Le chien s'y affiche quand il est montré ; pendant l'écart, les cartes choisies y figurent avec les points mis à l'abri, et un clic en reprend une.
3. **Barre d'action** : le seul endroit pour l'action en cours. Sa hauteur reste stable pour que la main ne saute pas.
4. **Main** : toujours entièrement visible, en éventail qui se resserre quand les cartes sont nombreuses. Une rangée sur grand écran, plusieurs sur écran étroit. Le rang et la couleur d'une carte recouverte restent lisibles.

Sur une fenêtre très basse ou à fort zoom, la page peut défiler : rien n'est coupé.

## Panneau latéral

Onglets : Coach, Score, Plis, Réglages. Le panneau se réduit sur grand écran. Sous 1000 px, il s'ouvre en feuille depuis le bas à partir d'une barre d'onglets.

Le coach n'affiche que ce qui sert maintenant : estimations d'enchère, carte à appeler, écart conseillé, classement des cartes ou analyse de la carte jouée, qui la compare à la carte conseillée.

Dans "Avec le coach", le conseil d'enchère, d'appel et d'écart s'affiche directement. En "Partie libre", il n'apparaît qu'après "Demander au coach". Sous 1000 px, où le panneau est fermé, l'indice tient en une ligne dans la barre d'action, et "Pourquoi ?" ouvre le panneau. Les réglages permettent de réduire ou de désactiver le coach.

## Interaction

- À la souris, un clic joue. Au toucher, le premier appui soulève la carte et le second, ou le bouton, la joue.
- Au clavier, les flèches parcourent la main et Entrée joue.
- Une carte bloquée reste atteignable, est atténuée, garde son nom et donne la règle quand on la choisit.
- Une action qui ferait perdre une donne en cours demande confirmation dans une fenêtre modale. Il en va de même pour le changement du nombre de joueurs ou une nouvelle partie quand une feuille de marque serait perdue. Redistribuer et commencer une nouvelle partie se trouvent dans les réglages.
- En fin de donne, l'action principale est la donne suivante ; rejouer et comparer avec le coach sont secondaires.

## Rendu et accessibilité

- Seules les zones dont le contenu change sont redessinées ; le focus, le défilement et les volets ouverts sont conservés.
- À la table, une seule zone d'annonce signale les tours, les cartes, les plis et les erreurs.
- Un bouton pas encore utilisable, ou dont le résultat est en cours de calcul, utilise `aria-disabled` plutôt que `disabled`, pour que le focus ne soit jamais perdu.
- Lien d'évitement, un seul `<main>`, un `<h1>` par page, focus visible, contraste d'au moins 4.5:1, cibles d'au moins 24 px (44 px pour les actions principales), réduction des animations respectée.
- Aucune information n'est donnée par la couleur seule : les couleurs ont leur symbole.

## Cartes

Une carte qui a une image dans `assets/cards/` l'affiche, avec un index opaque dans le coin. Une carte sans image garde son dessin.

## Vérifications

```bash
npm test
```
