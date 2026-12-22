# Règles UX et UI

[English version](../ux-ui-rules.md)

Choix de conception de la table. Règles du jeu et décisions du coach: voir [architecture.md](architecture.md).

## Un seul écran

Tout ce qu'il faut pour jouer tient dans la fenêtre, sans défilement de la page. De haut en bas:

1. **Barre d'état**: à qui de jouer, couleur demandée, contrat et preneur, carte appelée à 5 joueurs, numéro de la donne et du pli.
2. **Tapis**: il prend la hauteur restante. Chaque place affiche son nom, ses badges (donneur, preneur, partenaire une fois connu), les plis gagnés, la poignée annoncée et, pendant les enchères, ce qui a été dit. Chaque carte jouée se pose devant son joueur. La carte qui mène est signalée sur la place et la carte, jamais par un encart qui masque quelque chose. Un clic ramasse un pli complet.
3. **Barre d'action**: le seul endroit pour l'action en cours. Sa hauteur reste stable pour que la main ne saute pas.
4. **Main**: toujours entièrement visible, en éventail qui se resserre quand les cartes sont nombreuses. Une rangée sur grand écran, plusieurs sur écran étroit. Le rang et la couleur d'une carte recouverte restent lisibles.

Sur une fenêtre très basse ou à fort zoom, la page peut défiler: rien n'est coupé.

## Panneau latéral

Onglets: Coach, Score, Plis, Réglages. Le panneau se réduit sur grand écran. Sous 1000 px, il s'ouvre en feuille depuis le bas à partir d'une barre d'onglets.

Le coach n'affiche que ce qui sert maintenant: estimations d'enchère, carte à appeler, écart conseillé, classement des cartes ou analyse de la carte jouée.

## Interaction

- A la souris, un clic joue. Au toucher, le premier appui soulève la carte et le second, ou le bouton, la joue.
- Au clavier, les flèches parcourent la main et Entrée joue.
- Une carte bloquée reste atteignable, est atténuée, garde son nom et donne la règle quand on la choisit.
- Une action qui ferait perdre une donne demande confirmation dans une fenêtre modale. Redistribuer et commencer une nouvelle partie se trouvent dans les réglages.
- En fin de donne, l'action principale est la donne suivante; rejouer et comparer avec le coach sont secondaires.

## Rendu et accessibilité

- Seules les zones dont le contenu change sont redessinées; le focus, le défilement et les volets ouverts sont conservés.
- A la table, une seule zone d'annonce signale les tours, les cartes, les plis et les erreurs.
- Lien d'évitement, un seul `<main>`, un `<h1>` par page, focus visible, contraste d'au moins 4.5:1, cibles d'au moins 24 px (44 px pour les actions principales), réduction des animations respectée.
- Aucune information n'est donnée par la couleur seule: les couleurs ont leur symbole.

## Cartes

Une carte qui a une image dans `assets/cards/` l'affiche, avec un index opaque dans le coin. Une carte sans image garde son dessin.

## Vérifications

```bash
npm test
```
