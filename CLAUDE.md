# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Le code, les commentaires, l'interface et les messages de commit sont en **français**. S'y tenir.

## Commandes

```bash
pnpm install
pnpm start                            # construit puis sert sur :5173 — l'usage quotidien
pnpm dev                              # serveur Vite sur :5173, pour développer
pnpm build                            # bundle de production dans dist/
pnpm test                             # suite complète (vitest)
pnpm test:watch                       # en continu
pnpm vitest run tests/tree.test.js    # un seul fichier
pnpm vitest run -t "croisements"      # un seul test, par son intitulé
```

Vitest est épinglé en v2 : la v4 exige Vite 6, le projet est en Vite 5.

## Avant de pousser sur `main`

Deux conditions, jamais l'une sans l'autre.

**1. Essayer l'application pour de vrai.** La suite de tests ne couvre que les modules
purs : elle ne dit rien du rendu, des clics, ni des débordements de mise en page.
Avant chaque commit poussé sur `main`, lancer l'app via le Browser pane et la
configuration `lignage-dev` de `.claude/launch.json` — **jamais `pnpm dev` via Bash**.
Puis se comporter en utilisateur : ouvrir la vue concernée, cliquer, saisir, naviguer
au clavier ; relever la console et une capture d'écran. Décrire ce qui a été essayé
dans la réponse, pas seulement « les tests passent ». Ne jamais demander à
l'utilisateur de vérifier à sa place.

**Ne jamais essayer l'app sur le vrai arbre de l'utilisateur** : tout ce qu'on y saisit
s'écrit aussitôt dans `data/`. Depuis l'accueil (cliquer le nom de l'arbre), créer un arbre d'essai, cliquer
« Essayer avec la famille Vasseur » (12 personnes / 32 événements), puis supprimer cet arbre une fois l'essai terminé.

**2. Une règle métier énoncée par l'utilisateur finit dans un test.** Tout retour qui
décrit un comportement attendu — et non une simple préférence visuelle — est une règle
métier : elle doit vivre dans un module pur (`model.js`, `util.js`, `tree.js`) et être
couverte par un test de non-régression, y compris quand le retour semble ne porter que
sur l'affichage. Le réflexe est donc : sortir le calcul du composant, puis le tester.
Corollaire : pas de règle métier calculée en ligne dans un `.jsx` — elle y échapperait
aux tests. La règle du dessous s'applique alors : constater l'échec du test avant le
correctif.

## L'idée centrale : tout est déduit des événements

C'est le point à comprendre avant de toucher quoi que ce soit. Une fiche personne
ne stocke **ni ses parents, ni sa date de naissance, ni son conjoint**. Tout cela est
recalculé à la volée depuis les événements :

- `parents(id)` cherche la naissance où la personne a le rôle `enfant`, et en extrait
  les rôles `père`/`mère` ;
- la date et le lieu de naissance viennent de cet événement, pas de `p.birth` ;
- un couple naît d'un `mariage`, **ou** de deux personnes parents d'un même enfant.

Corollaire pratique : **ne jamais afficher `p.birth` / `p.death` / `p.bp` directement**.
Passer par `app.dated(p)`, qui superpose les dates déduites à la fiche (les champs
stockés ne servent que de repli pour les données importées). Plusieurs bugs sont
venus de cet oubli, y compris dans `layoutTree` où le tri chronologique était devenu
inerte.

### Ce sont les rôles qui structurent l'arbre, pas le type d'événement

Une `naissance` dont les participants portent tous le rôle `sujet` est parfaitement
valide côté données, mais ne relie **personne**. D'où :

- `PLACES` (`src/util.js`) donne les places de chaque type : `enfant` → `père` → `mère`,
  `époux` → `épouse`, `défunt`. Le composeur ne propose que celles-là, toute autre
  personne est témoin ;
- `eventLinks(type, roles)` dit si un événement rejoindra l'arbre ; `obstacle()`
  (`src/brouillon.js`) refuse d'enregistrer celui qui ne relierait personne ;
- une naissance **sans parents connus est légitime** (c'est une racine) — ne pas la
  signaler comme fautive.

Ajouter un type d'événement structurant impose de toucher `PLACES` et `REQUISES`, la
phrase du composeur, le signe (`signes.jsx`) et `liensArbre` s'il doit se voir.

On ne naît et ne meurt qu'une fois : `occuper()` rouvre l'événement existant au lieu
d'en créer un second.

## Architecture

| Module | Rôle |
|---|---|
| `src/model.js` | Cœur du modèle, **pur** : relations, dates déduites, cohérence. |
| `src/brouillon.js` | L'événement en cours de saisie : préparation, contrôles, application. |
| `src/tree.js` | Générations, ordre, positions, géométrie des liens. |
| `src/ordre.js` | Améliore l'ordre des rangées : longueur des traits, croisements, aînés à gauche. |
| `src/familles.js` | Nom de naissance et couleur de chaque famille. |
| `src/migrations.js` | Étapes et trajets de chacun, déduits des événements ; récit de la carte. |
| `src/carte.js` | Géométrie de la carte : projection, arcs, regroupements, étiquettes. |
| `src/navigation.js`, `src/camera.js` | Déplacement au clavier ; zoom et cadrage. |
| `src/raccourcis.js` | **Seule** table des raccourcis : clavier, barre d'outils et aide la lisent. |
| `src/trait.js` | Tracé à main levée (rough.js), graine tirée de l'identifiant. |
| `src/util.js` | Dates en toutes lettres (`lireDate`, `dateLongue`), âge, formatage. |
| `src/db.js` | Persistance côté navigateur : seul module qui parle au serveur local. |
| `serveur/` | Fichiers de `data/` (`/api/arbres`) et répertoire de villes hors ligne (`/api/lieux`), servis par Vite. |
| `src/app.jsx` | Unique détenteur de l'état. Toute commande passe par `faire(action)`. |
| `src/components/` | Le tableau et ce qui s'y pose. |

`App` se passe en prop `app` à tous les composants — il n'y a ni contexte ni store.
**Mettre la logique dans un module pur**, pas dans le composant, sinon elle échappe
aux tests.

Toute modification passe par `App.modifier()` : c'est ce qui la rend annulable (⌘Z) et
l'enregistre. Ne jamais appeler `setState({ people… })` directement.

## Le design : un tableau blanc

Un seul écran, à la manière d'Excalidraw ou tldraw. Principes à tenir :

- **le trait est l'événement** : une descente est une naissance, une union un mariage ;
  cliquer un trait ouvre l'événement. Une union sans signe ⚭ se déduit d'un enfant ;
- **cartes nettes, traits à la main** : `Bricolage Grotesque` pour lire, `Shantell Sans`
  pour ce qui est « écrit au feutre ». Polices embarquées, aucun appel extérieur ;
- **couleur = nom de naissance**, neutre si une seule personne le porte. Le bandeau
  d'une carte se remplit selon la complétude du dossier ;
- **placement toujours automatique** : on ne déplace pas une carte à la main ;
- **tout au clavier**, une touche par action. Les chiffres se lisent par `event.code`,
  à cause d'AZERTY ;
- le brouillon **se dessine à l'avance** en pointillés : `App.vu()` est l'arbre tel
  qu'il serait une fois l'événement enregistré.

La caméra vit hors de l'état Preact (`Tableau.cam`) : déplacer et zoomer ne
redessinent aucune carte. Sous 62 % (`LOIN`), les cartes ne montrent que le prénom.

## La carte des migrations

Elle ne demande **aucune saisie de plus** : pas d'événement « installation », c'est un
choix de l'utilisateur. `etapes()` déduit tout de ce qui est déjà là :

- une naissance situe l'enfant **et ses parents**, un décès situe le défunt ;
- un **mariage ne situe pas** (Las Vegas n'est pas une émigration), un témoin non plus.
  Seule exception : célébré dans le pays où l'on vit ensuite, après un autre pays, il
  date la traversée ;
- un événement `départ` (importé, sans bouton dédié) clôt un séjour à sa date ;
- à moins de `RAYON_KM`, on n'a pas déménagé : la maternité est dans la ville d'à côté ;
- entre deux lieux, seule l'arrivée est attestée : `avancement()` ne met en route que
  dans les dernières années, l'infobulle donne l'intervalle réel.

Un lieu est placé par `lat` / `lon` (`pays`, code à deux lettres, départage les
homonymes). Rien n'est placé sans l'accord de l'utilisateur : `Situer` propose, d'après
`all-the-cities`, ou laisse montrer l'endroit sur la carte. Tout est embarqué
(`src/fond-carte.json`, préparé par `outils/fond-carte.mjs` ; répertoire de villes) : **aucune tuile ni géocodeur en ligne**, ce serait
envoyer les lieux de la famille à un tiers.

`Carte` et `Tableau` héritent de `Vue` (déplacement, zoom) ; `App.surface()` donne celle
qui est à l'écran. Le fond est un canevas : en SVG, déplacer la carte coûtait 88 ms par
image, contre 17.

## Les doutes

`doute` est un texte libre sur une personne, un événement ou un lieu (touche `V`). Il
s'affiche en post-it, sur la fiche et en coin de carte, et se range avec les incohérences
sous « à vérifier ». Une incohérence se **calcule**, un doute se **note** : ne pas mélanger
les deux dans `anomalies()`.

Une date qui n'est pas vraie ne s'enregistre pas : « avant 1655 » donne une date vide et
une note ; « vers 1760 » donne 1760 et un doute.

## Performances

L'arbre réel compte près de 480 personnes sur 20 générations. À préserver :

- **relations indexées** par liste d'événements (`relations()` dans `model.js`, une
  `WeakMap`) : ne jamais modifier `events` ou `people` sur place, toujours créer une
  nouvelle liste ;
- **placement recalculé seulement si `empreinte()` change** : une note ou un lieu ne
  replace pas l'arbre ;
- **seules les cartes proches de l'écran existent** dans la page (`Tableau.visible`), et
  chaque pièce ne se redessine que si une de ses propriétés change (`Piece`) : ne lui
  passer que des valeurs simples ou des fonctions stables ;
- **sous 28 % le tableau se peint sur un canevas** (`LOINTAIN`) ;
- **la frappe n'attend jamais l'arbre** : `apercu` suit `brouillon` avec 120 ms de retard.

### Persistance (`src/db.js` et `serveur/`)

L'application est **purement locale** : ni compte, ni base distante, ni déploiement.
Chaque arbre est un fichier `data/<id>.json` — `{ id, name, created_at, people, events,
places }`, où `events[].parts` est une liste de couples `[idPersonne, rôle]`.

`data/` contient des données personnelles sur des personnes vivantes : le dossier est
ignoré par git et **ne doit jamais être commité ni publié**.

Les mutations sont **optimistes** : l'état local est mis à jour d'abord, puis
`App.persist()` envoie un instantané complet. Trois garde-fous à préserver :

- les écritures passent par une **file** dans `db.js`, sinon deux saisies rapprochées
  se doublent et la dernière est perdue ;
- chaque écriture porte la **version** (empreinte) du fichier lu ; si le fichier a
  changé entre-temps — autre onglet, édition à la main —, le serveur refuse (409) et
  un bandeau affiche « Non enregistré ». On peut donc modifier un fichier de `data/`
  directement, à condition de recharger la page ensuite ;
- un fichier **illisible est une erreur**, jamais un arbre vide : on revient à
  l'accueil, sans quoi la première saisie écraserait des données réparables.

### Multi-arbres

Chaque arbre est un espace indépendant. `db.setTree(id)` doit être appelé **avant**
tout accès au contenu. Le dernier arbre ouvert est mémorisé dans `localStorage` pour
éviter l'accueil à chaque visite.

### Calcul de l'arbre (`src/tree.js`)

`layoutTree` procède en quatre temps :

1. **Générations** — relaxation bornée (enfant ≥ parent + 1, partenaires alignés), puis
   chaque souche redescend juste au-dessus de ses enfants.
2. **Groupes de partenaires** — composantes connexes, pas de simples couples : une
   personne à unions multiples est placée **entre** ses partenaires, sinon un trait de
   couple traverse la carte d'un tiers et la descente vers l'enfant semble en sortir.
3. **Minimisation des croisements** — heuristique du barycentre (Sugiyama) : chaque
   personne reçoit pour score la position moyenne de ses parents dans la rangée
   voisine, on trie les groupes selon ce score, en alternant passes descendantes et
   montantes. `compterCroisements` arbitre — le barycentre étant une heuristique,
   une passe peut dégrader, seul le meilleur résultat est retenu. Une personne sans
   parents connus n'a pas de score et **conserve sa place**.
   **Puis `ordre.js` améliore l'ensemble**, à la demande de l'utilisateur : *mieux vaut
   croiser deux traits courts que tirer un trait d'un bord à l'autre*. Il pèse longueur
   des traits et croisements, déplace des branches entières, et range les frères et sœurs
   de l'aîné au cadet — ce qui empêche aussi l'arbre de se retourner à chaque ajout.
   Ne pas revenir à un critère qui ne compterait que les croisements.
4. **Positions** — à ordre constant, chaque groupe tend vers le milieu de ses parents et
   de ses enfants ; `repartir` (régression isotone) trouve le meilleur compromis sans
   violer les écarts.

`liensArbre` donne la géométrie des liens. Au-delà de deux unions, tous les partenaires
ne peuvent pas être voisins : l'union éloignée passe **au-dessus** des cartes et ses
enfants descendent de sous le partenaire excentré (`ancreUnion`), jamais d'un tiers.

Piège rencontré : la contrainte d'adjacence des couples doit s'appliquer **dès la
construction initiale**, car la boucle d'optimisation ne démarre pas quand aucun
croisement n'est détecté.

## Tests

Les tests portent sur les modules purs — c'est la raison d'être de `model.js`.
Chaque défaut corrigé a son test de non-régression.

**Toujours vérifier qu'un nouveau test échoue sans le correctif.** Deux fois dans
l'historique de ce projet, des tests passaient dans les deux cas et ne prouvaient
rien : une fois parce que le jeu de données rendait le tri naïf accidentellement
correct, une fois parce qu'une assertion était trop lâche. Neutraliser le correctif,
constater l'échec, restaurer.

Injecter le temps plutôt que de le lire : `age(p, now)` prend une date de référence,
pour que les tests ne dépendent pas du jour d'exécution.
