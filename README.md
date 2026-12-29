# lignage

Un tableau blanc pour l'arbre généalogique de la famille. On y pose des événements — naissances, mariages, décès — et l'arbre se dessine tout seul.

Tout repose sur des entités génériques reliées entre elles :

- **arbre** — un tableau indépendant ; on peut en créer plusieurs (famille paternelle, branche maternelle…) et le dernier arbre ouvert est mémorisé pour les visites suivantes ;
- **personne** — une fiche d'identité, une chronologie ;
- **événement** — naissance, mariage, décès… rattache une ou plusieurs personnes avec un rôle (`enfant`, `père`, `mère`, `époux`, `témoin`…) ; l'arbre est **dérivé** des événements de type naissance et mariage ;
- **lieu** — rattaché aux événements.

## Stack

- Front : [Vite](https://vitejs.dev) + [Preact](https://preactjs.com) (~4 ko) — rendu instantané, mutations optimistes (l'UI réagit immédiatement, la persistance se fait en arrière-plan). Traits à main levée par [rough.js](https://roughjs.com).
- Données : des fichiers JSON sur cette machine, un par arbre, dans `data/`. Ni compte, ni base distante, ni déploiement.
- Package manager : pnpm.

## Démarrage

```bash
pnpm install
pnpm start
```

`pnpm start` construit l'application puis la sert : c'est la version rapide, pour l'usage quotidien. Après une mise à jour du code, relancer la commande. `pnpm dev` sert à développer.

Puis ouvrir <http://localhost:5173>. L'application n'écoute que sur cette machine : elle n'est visible ni du réseau, ni d'internet. Un arbre vide propose d'importer un jeu de démonstration (famille Vasseur).

## Les données

Chaque arbre est un fichier `data/<identifiant>.json`, réécrit à chaque modification. Le dossier `data/` est ignoré par git : il contient des données personnelles et ne doit pas être publié.

- **Sauvegarder** — copier le dossier `data/`. C'est le seul exemplaire des arbres : rien d'autre ne les conserve.
- **Restaurer, ou changer d'ordinateur** — remettre les fichiers dans `data/` et recharger la page.
- **Corriger à la main** — modifier le fichier, puis recharger la page. Si l'application était ouverte entre-temps, elle refuse d'écraser le changement et affiche « non enregistré ».

## Tests

```bash
pnpm test
```

Les tests couvrent le cœur du modèle — celui d'où viennent les régressions : relations déduites des événements, dates de naissance et de décès, mise en page et tracés de l'arbre, masque de saisie des dates, attribution automatique des rôles, enregistrement sur le disque. Chaque défaut corrigé a son test, pour qu'il ne revienne pas.

## Structure du code

- `src/model.js` — le cœur du modèle : relations, dates déduites, contrôles de cohérence ;
- `src/brouillon.js` — l'événement en cours de saisie ;
- `src/tree.js` — générations, ordre, positions et géométrie des liens ;
- `src/familles.js`, `src/navigation.js`, `src/camera.js`, `src/raccourcis.js`, `src/util.js` — couleurs, clavier, zoom, dates ;
- `src/components/` — le tableau et ce qui s'y pose ;
- `src/db.js` et `serveur/` — l'enregistrement dans `data/`.

## Le tableau

- **les cartes** portent la couleur du nom de naissance ; leur bandeau se remplit à mesure que le dossier se complète ;
- **les traits** sont les événements : cliquer un trait ouvre la naissance ou le mariage qu'il représente ;
- **un événement se remplit comme une phrase** : « Naissance de …, enfant de … et de …, le … à … ». Le résultat apparaît en pointillés sur le tableau avant d'être enregistré ;
- **les dates** s'écrivent librement : « 25 août 1922 », « 25/08/1922 », « août 1922 », « 1922 » ;
- **la frise** montre qui vivait en même temps que qui ;
- **un doute** se note en texte libre sur une personne, un événement ou un lieu (`V`) : un post-it apparaît sur la carte, et tout se retrouve sous « à vérifier » ;
- **la carte** rejoue les migrations de la famille, année après année. Rien à saisir de
  plus : une naissance situe l'enfant et ses parents, un décès situe le défunt, et les
  trajets s'en déduisent. Un lieu nouveau se place en un clic, sans connexion internet.

## Raccourcis

| Touche | Action |
|---|---|
| `N` `M` `D` | naissance, mariage, décès |
| `E` `P` | enfant, parents de la personne sélectionnée |
| `↑` `↓` `←` `→` | vers les parents, les enfants, les voisins |
| `/` ou `⌘K` | chercher une personne, un lieu, un événement, une commande |
| `1` `2` `+` `−` | tout l'arbre, la sélection, zoomer, dézoomer |
| `↵` `V` `⌫` | modifier, noter un doute, supprimer |
| `⌘Z` `⇧⌘Z` | annuler, rétablir |
| `C` | carte des migrations ; `Espace` lecture ou pause, `←` `→` d'un événement à l'autre |
| `F` `I` `T` `?` | frise, ce qui reste à vérifier, tableau blanc ou noir, aide |

La table fait foi dans `src/raccourcis.js`.
