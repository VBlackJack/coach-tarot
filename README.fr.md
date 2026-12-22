# Coach Tarot

[English version](README.md)

Coach Tarot est une application web pour apprendre le Tarot français : exercices, situations guidées et donnes complètes contre l'ordinateur, avec un coach qui explique ses conseils. L'interface est en français.

Jouer en ligne : https://vblackjack.github.io/coach-tarot/

<img src="docs/images/table-desktop.webp" alt="La table sur ordinateur pendant un pli : les cartes jouées au centre, la main en bas et le panneau du coach qui classe les atouts jouables" width="640"> <img src="docs/images/table-phone.webp" alt="Le même moment sur téléphone : le pli, le conseil du coach sur une ligne et la main sur deux rangées" width="180">

## Ce que vous pouvez faire

- Jouer des parties à 3, 4 ou 5 joueurs, avec donneur tournant et feuille de marque, en mode "Avec le coach" (conseils à chaque étape) ou en "Partie libre" (conseils sur demande).
- Rejouer une donne et comparer votre résultat avec celui du coach jouant votre main sur les mêmes cartes.
- Parcourir neuf situations guidées (dont quatre en défense) et de courtes leçons de stratégie.
- Vous entraîner sans limite sur trois exercices : cartes jouables, enchère, comptage d'un pli.
- Régler la vitesse et le niveau des adversaires, l'aide apportée par le coach et la taille des cartes.

## Ce que fait le coach, et ses limites

- Pour chaque carte jouable, il joue des donnes simulées jusqu'au bout avec uniquement ce que vous avez le droit de savoir : votre main, les plis, le chien montré, les poignées et les atouts écartés. Il ne lit jamais une autre main ni le partenaire caché.
- Il classe les cartes, donne la raison de son premier choix et signale comme équivalentes les cartes qu'il ne sait pas départager.
- À l'enchère, il estime la fréquence de réussite de chaque contrat. À l'écart, il compare plusieurs plans.
- Ce sont des estimations tirées d'un nombre limité de donnes simulées, avec un jeu simplifié. Elles peuvent se tromper, surtout en début de donne.
- Le coach ne lit pas et n'envoie pas de signalisation entre partenaires.
- Comparer une seule donne avec le coach ne prouve pas qui joue le mieux : la part de chance y est grande.

## Règles

La référence est le règlement officiel de la Fédération Française de Tarot.

Appliquées :

- un seul tour d'enchères (Petite, Garde, Garde sans, Garde contre), le joueur à droite du donneur parle et entame en premier ;
- chien montré à tous sur Petite et Garde, règles de l'écart, atouts montrés quand il faut en écarter ;
- à 5 joueurs : roi (ou dame, cavalier, valet) appelé avant le chien, partenaire secret, restriction à l'entame ;
- fourniture, coupe, surcoupe, Excuse et sa compensation, y compris au dernier pli ;
- poignées, Petit au bout, chelem non annoncé, Petit sec (donne annulée), marque avec bouts et demi-points.

Non appliqué : le chelem annoncé. Il n'y a pas non plus de jeu à plusieurs ni d'interface en anglais.

## Lancer en local

Ouvrez `index.html` par un double-clic, ou servez le dossier avec n'importe quel serveur statique, par exemple :

```bash
python -m http.server 4173
```

puis ouvrez http://127.0.0.1:4173/. Il n'y a rien à installer ni à compiler.

## Hors ligne

Servie en HTTP ou HTTPS, l'application peut être installée et fonctionne sans réseau. Ouverte depuis un fichier, elle n'a pas besoin du réseau non plus, mais ne peut pas être installée.

## Vie privée

Tout reste dans votre navigateur : réglages, statistiques et donnes en cours sont enregistrés dans le stockage local. Aucun compte, aucun serveur applicatif, aucun suivi. Effacer les données du site efface votre progression.

## Code

| Chemin | Contenu |
|---|---|
| `src/core/` | règles, jeu, parties, stockage, moteur de simulation, coach, exercices |
| `src/ui/` | pages, table, panneaux, événements, rendu |
| `src/content/` | leçons et situations guidées |
| `src/locales/fr/` | tous les textes affichés au joueur |
| `styles.css`, `styles/` | styles |
| `assets/cards/`, `icons/` | images des cartes et icônes de l'application |
| `tests/` | tests, Node seul |

Les scripts sont des scripts classiques partageant la même portée globale, chargés dans l'ordre donné par `index.html`. Voir [docs/fr/architecture.md](docs/fr/architecture.md) et [docs/fr/ux-ui-rules.md](docs/fr/ux-ui-rules.md). Historique (en anglais) : [CHANGELOG.md](CHANGELOG.md).

## Tests

Avec Node 24, sans dépendance :

```bash
npm test
node scripts/set-version.mjs --check
```

## Publier une version

1. Déplacez les entrées `Unreleased` de `CHANGELOG.md` sous la nouvelle version.
2. Lancez `node scripts/set-version.mjs <n>`, avec `<n>` supérieur à l'actuel. Le script met à jour les paramètres des fichiers et le nom du cache du service worker.
3. Lancez les deux commandes de test, puis fusionnez dans `main` : GitHub Pages sert la racine du dépôt.

## Licence

Apache License 2.0, voir [LICENSE](LICENSE). Copyright 2026 Julien Bombled.

Le thème de couleurs reprend les emplacements de palette ThemeForge Magellan de Julien Bombled (Apache 2.0), adaptés à cette interface.
