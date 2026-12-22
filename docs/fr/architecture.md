# Architecture

[English version](../architecture.md)

Aucune compilation, aucune dépendance. Des scripts classiques partagent la même portée globale : les mêmes fichiers fonctionnent depuis GitHub Pages, depuis le cache hors ligne et par un double-clic sur `index.html`.

## Ordre de chargement

`index.html` fait foi. Au chargement, un script ne peut utiliser que ce qu'un script précédent définit.

1. `src/boot.js` : recharge la page si un script s'est perdu sur un réseau faible.
2. `src/core/i18n.js`, puis `src/locales/fr/`.
3. `src/core/` : configuration, cartes, puis `src/content/`, règles, moteur, coach, exercices, stockage, jeu, parties, état, actions, adversaires.
4. `src/ui/` : registre des actions en premier, rendu en dernier.
5. `src/main.js`.

Un nouveau script s'ajoute dans `index.html` et dans la liste de pré-cache de `service-worker.js`, avec le paramètre de version. Un test vérifie que les deux listes concordent. Le fichier `app.js` à la racine ne fait que recharger la page pour un ancien `index.html` en cache.

## Règle de l'information publique

L'interface, le coach et les adversaires ne savent que ce qu'un joueur à cette place peut savoir. Ils ne lisent jamais une autre main, le chien caché, `calledPlayer` ni `.team` : les camps viennent de `publicTeam` et les points de `publicScore`. En fin de donne, tout est public. `tests/no-leak.test.js` le garantit.

## Comment le moteur décide

1. Il construit une vue à partir de l'information publique : sa main et son écart, les plis, le chien montré, les poignées, les atouts écartés à découvert.
2. Il distribue de nombreuses fois les cartes non vues d'une manière compatible avec ce qui a été observé, par exemple un joueur qui n'a pas pu fournir une couleur. Les camps se déduisent dans chacune de ces donnes.
3. Chaque carte jouable est jouée jusqu'au bout sur les mêmes donnes avec les mêmes graines, selon une manière de jouer fixe.
4. Les cartes sont classées selon le score attendu et la chance de gagner la donne. Un écart inférieur au bruit de simulation est affiché comme équivalent.

Les raisons affichées viennent des mêmes simulations. L'enchère et l'écart utilisent aussi des donnes simulées complètes. Les adversaires utilisent le même moteur avec moins de donnes et une part de hasard, selon leur niveau. Le calcul se fait sur le fil de la page, dans un temps borné.

## Ajouter un texte

Placez la clé dans le fichier de son espace de noms sous `src/locales/fr/` et appelez `t("espace.groupe.nom", params)`. Un nombre utilise `{ one, other }`. Une phrase dont le sujet peut être l'utilisateur a des variantes `you` et `other`, lues avec `tSeat`. `tests/texts.test.js` refuse les clés inutilisées, les clés inconnues et le texte français laissé dans le code.

## Ajouter une image de carte

Ajoutez un WebP de 320x480 sur fond ivoire `#f8f3e4`, sans texte ni bordure, dans `assets/cards/`, nommé comme l'identifiant de la carte en minuscules. Listez le nom dans `CARD_ART` (`src/ui/cards.js`) et le fichier dans `service-worker.js`. `trump` est l'ornement des atouts sans image propre, `back` le dos des cartes.

## Ajouter un exercice

1. Dans `src/core/drills.js` : ajoutez le type à `DRILL_TYPES`, un générateur pur piloté par la fonction aléatoire reçue, et une correction.
2. Dans `src/ui/learning.js` : affichez la question et enregistrez ses actions.
3. Ajoutez les textes dans `src/locales/fr/pages.js`, contrôlez les statistiques enregistrées dans `src/core/storage.js`, et couvrez le générateur dans `tests/drills.test.js`.

Une situation guidée s'ajoute dans `src/content/scenarios.js`, ses textes dans `src/locales/fr/content.js`. `tests/content.test.js` vérifie que le moteur approuve la carte enseignée.
