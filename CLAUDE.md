# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Le code, les commentaires, l'interface et les messages de commit sont en **français**. S'y tenir.

## Commandes

```bash
pnpm install
pnpm dev                              # serveur Vite sur :5173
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

Sans variable Supabase, l'app démarre en mode local — mais un arbre qu'on y crée est
**vide** : `seedRemote()` ne peuple que Supabase. Pour disposer du jeu de
démonstration (famille Vasseur, 12 personnes / 32 événements), exécuter ceci dans la
page, puis recharger :

```js
const s = await import('/src/seed.js')  // Vite sert le module en dev
localStorage.setItem('lignage-trees', JSON.stringify([{ id: 'demo', name: 'famille vasseur', created_at: '2020-01-01T00:00:00.000Z' }]))
localStorage.setItem('lignage-tree-demo', JSON.stringify({ people: s.seedPeople, events: s.seedEvents, places: s.seedPlaces }))
localStorage.setItem('lignage-last-tree', 'demo')
```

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

- `defaultRole(type, i)` attribue automatiquement `enfant` → `père` → `mère` (ou
  `époux` → `épouse`) selon le type et l'ordre d'ajout ;
- `eventLinks(type, roles)` dit si un événement rejoindra l'arbre ; l'interface le
  signale avant enregistrement et marque les événements fautifs dans la barre latérale ;
- une naissance **sans parents connus est légitime** (c'est une racine) — ne pas la
  signaler comme fautive.

Ajouter un type d'événement structurant impose de toucher `EVENT_TYPES` **et**
`DEFAULT_ROLES` dans `src/util.js`, sinon les participants retombent sur `témoin`.

## Architecture

| Module | Rôle |
|---|---|
| `src/model.js` | Cœur du modèle, **pur** (ni Preact ni DOM). Relations, dates déduites, `upsertEvent`, `detachPerson`. C'est le contrat que couvrent les tests. |
| `src/util.js` | Helpers purs : formatage, `age`, `maskDate`, rôles par défaut, surbrillance. |
| `src/tree.js` | Calcul de l'arbre : générations, placement, tracés SVG. |
| `src/db.js` | Seul module conscient du backend. |
| `src/app.jsx` | Unique détenteur de l'état ; délègue à `model.js`. |
| `src/ui/` | Design atomique (`atoms.jsx`, `molecules.jsx`). |
| `src/components/` | Les vues, qui composent les atomes. |

`App` se passe en prop `app` à tous les composants — il n'y a ni contexte ni store.
Les méthodes de `App` (`parents`, `spouses`, `dated`…) ne sont que des façades vers
`model.js` : **mettre la logique dans `model.js`**, pas dans le composant, sinon elle
échappe aux tests.

### Persistance (`src/db.js`)

Deux backends derrière la même interface, choisis par la présence de
`VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` :

- **Supabase** — PostgreSQL + auth Google, RLS par propriétaire ;
- **mode local** — `localStorage`, données de démonstration, aucune configuration.

Vite **fige ces variables au moment du build** : après modification, il faut relancer
un déploiement. Sans elles le build réussit, mais l'app démarre en mode local sans
authentification — symptôme déroutant.

Les mutations sont **optimistes** : l'état local est mis à jour d'abord, la
persistance part ensuite sans être attendue. En mode local, `persistLocal()` écrit un
instantané complet et les fonctions unitaires (`upsertPerson`…) ne font rien.

### Multi-arbres

Chaque arbre est un espace indépendant. `db.setTree(id)` doit être appelé **avant**
tout accès, toutes les requêtes sont filtrées par `tree_id`. Le dernier arbre ouvert
est mémorisé dans `localStorage` pour éviter le sélecteur à chaque visite.

Côté SQL, `can_access_tree()` dans `supabase/schema.sql` est le **point d'extension
unique** des droits : y ajouter le partage (table `tree_members`) n'oblige à toucher
aucune policy.

### Calcul de l'arbre (`src/tree.js`)

`layoutTree` procède en quatre temps :

1. **Générations** — relaxation bornée (enfant ≥ parent + 1, partenaires alignés).
2. **Groupes de partenaires** — composantes connexes, pas de simples couples : une
   personne à unions multiples est placée **entre** ses partenaires, sinon un trait de
   couple traverse la carte d'un tiers et la descente vers l'enfant semble en sortir.
3. **Minimisation des croisements** — heuristique du barycentre (Sugiyama) : chaque
   personne reçoit pour score la position moyenne de ses parents dans la rangée
   voisine, on trie les groupes selon ce score, en alternant passes descendantes et
   montantes. `compterCroisements` arbitre — le barycentre étant une heuristique,
   une passe peut dégrader, seul le meilleur résultat est retenu. Une personne sans
   parents connus n'a pas de score et **conserve sa place**.
4. **Positions** en pixels.

`treePaths` dérive les tracés indépendamment de la mise en page : trait horizontal
entre partenaires, descente vers chaque enfant depuis le milieu de ses parents.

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
