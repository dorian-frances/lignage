# lignage

Arbre généalogique familial, dans l'esprit Notion / Capacities / Obsidian, avec un style Monkeytype (JetBrains Mono, thèmes sombre et clair).

Tout repose sur des entités génériques reliées entre elles :

- **arbre** — un espace indépendant, comme un vault Obsidian ; on peut en créer plusieurs (famille paternelle, branche maternelle…) et le dernier arbre ouvert est mémorisé pour les visites suivantes. Chaque arbre appartient au compte Google qui l'a créé, qui peut l'ouvrir à d'autres **en lecture ou en écriture** — voir « Partager un arbre » plus bas ;
- **personne** — une fiche d'identité, une chronologie ;
- **événement** — naissance, mariage, décès… rattache une ou plusieurs personnes avec un rôle (`enfant`, `père`, `mère`, `époux`, `témoin`…) ; l'arbre est **dérivé** des événements de type naissance et mariage ;
- **lieu** — rattaché aux événements.

## Stack

- Front : [Vite](https://vitejs.dev) + [Preact](https://preactjs.com) (~4 ko) — rendu instantané, mutations optimistes (l'UI réagit immédiatement, la persistance se fait en arrière-plan).
- Données : [Supabase](https://supabase.com) (PostgreSQL + Auth Google). Sans configuration Supabase, l'app tourne en **mode local** (localStorage + données de démonstration).
- Package manager : pnpm.

## Démarrage

```bash
pnpm install
pnpm dev
```

Sans fichier `.env`, l'application démarre en mode local avec la famille Vasseur en données de démo — aucune configuration nécessaire.

## Brancher Supabase

1. Créer un projet sur [supabase.com](https://supabase.com).
2. Dans l'éditeur SQL, exécuter [`supabase/schema.sql`](supabase/schema.sql) (tables, RLS par propriétaire, fonctions).
3. Créer un client OAuth dans la [console Google Cloud](https://console.cloud.google.com/apis/credentials) — voir « Qui redirige vers qui » ci-dessous — puis coller le *Client ID* et le *Client Secret* dans *Authentication → Providers → Google*.
4. Dans *Authentication → URL Configuration*, renseigner la *Site URL* et les *Redirect URLs* (voir le tableau plus bas).
5. Copier `.env.example` vers `.env` et renseigner :

```
VITE_SUPABASE_URL=https://<ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<clé anon>
```

6. Relancer `pnpm dev`. L'écran de connexion Google apparaît ; une fois connecté, le sélecteur d'arbres permet d'en créer un, et la barre latérale d'un arbre vide propose d'importer le jeu de démonstration.

> La clé `anon` est **publique** par nature : elle est incluse dans le bundle envoyé au navigateur. Ce sont les politiques RLS qui protègent les données, pas le secret de cette clé. Ne jamais exposer en revanche la clé `service_role`.

### Qui redirige vers qui

C'est la source de confusion habituelle : **Google ne connaît que Supabase, jamais l'application**.

1. l'app appelle `signInWithOAuth({ redirectTo: window.location.origin })` ;
2. Supabase envoie l'utilisateur chez Google ;
3. Google renvoie vers **le callback Supabase** — la seule URL à déclarer dans la console Google : `https://<ref>.supabase.co/auth/v1/callback` ;
4. Supabase renvoie enfin vers l'app à l'adresse `redirectTo`, **à condition qu'elle figure dans les *Redirect URLs*** ; sinon l'utilisateur atterrit sur la *Site URL*.

Comme l'app utilise `window.location.origin`, elle s'adapte toute seule à l'environnement (local, préproduction, production) : il n'y a qu'à autoriser les origines côté Supabase.

## Déploiement sur Vercel

Aucun `vercel.json` n'est nécessaire : Vercel détecte Vite (`pnpm build` → `dist`) et pnpm via le `packageManager` du `package.json`.

1. **Importer le dépôt** sur [vercel.com/new](https://vercel.com/new). Laisser les réglages détectés tels quels.
2. **Variables d'environnement** — *Project Settings → Environment Variables*, pour les trois environnements (Production, Preview, Development) :

   | Nom | Valeur |
   |---|---|
   | `VITE_SUPABASE_URL` | `https://<ref>.supabase.co` |
   | `VITE_SUPABASE_ANON_KEY` | la clé `anon` |

   Vite **fige ces valeurs au moment du build** : après tout ajout ou modification, il faut relancer un déploiement pour qu'elles soient prises en compte. Sans elles, le build réussit mais l'app démarre en mode local (localStorage), sans authentification.
3. **Déclarer les URLs côté Supabase** — *Authentication → URL Configuration* :

   | Champ | Valeur |
   |---|---|
   | Site URL | `https://lignage.vercel.app` (l'URL de production) |
   | Redirect URLs | `http://localhost:5173`, `http://localhost:5173/**`, `https://lignage.vercel.app`, `https://lignage.vercel.app/**` |

   Ajouter **les deux formes**, avec et sans `/**` : `window.location.origin` ne contient pas de barre oblique finale, et le motif `/**` seul ne couvre pas toujours l'URL nue. C'est la cause la plus fréquente d'un `redirect_uri` refusé après le retour de Google.
4. **Console Google Cloud** — dans le client OAuth, *Authorized redirect URIs* ne contient **que** `https://<ref>.supabase.co/auth/v1/callback`. Aucune URL Vercel n'y a sa place. (Le champ *Authorized JavaScript origins* peut rester vide : l'échange se fait côté serveur Supabase.)

### Déploiements de préversion

Vercel crée une URL unique par branche et par commit (`lignage-<hash>-<compte>.vercel.app`), qui ne sera pas dans la liste d'autorisation : la connexion Google échouera sur ces déploiements. Deux options :

- les ignorer et ne tester l'authentification qu'en local et en production — le plus sûr ;
- ajouter un motif générique aux *Redirect URLs*, par exemple `https://lignage-*-<compte>.vercel.app/**`. À garder le plus étroit possible : tout domaine autorisé est un domaine vers lequel un jeton de session peut être renvoyé.

### Domaine personnalisé

En ajoutant un domaine sur Vercel, penser à reporter la nouvelle origine dans la *Site URL* et les *Redirect URLs* de Supabase (là encore avec et sans `/**`).

## Partager un arbre

Le propriétaire d'un arbre l'ouvre à d'autres depuis l'entrée **partage** de l'en-tête (ou `⌘ K` → « partager cet arbre ») :

- **lecteur** — consulte, ne modifie rien ;
- **éditeur** — ajoute et corrige, mais ne peut ni partager, ni supprimer l'arbre.

L'invitation se fait **par adresse électronique** : l'invité n'a pas besoin d'avoir déjà un compte, l'accès s'ouvre à sa première connexion Google. L'arbre partagé apparaît alors dans son sélecteur, marqué de son rôle.

Les droits sont appliqués par la base, pas par l'interface : `can_access_tree()` gouverne la lecture et `can_edit_tree()` l'écriture, dans [`supabase/schema.sql`](supabase/schema.sql). L'interface se contente de masquer ce qui est de toute façon refusé — un lecteur qui contournerait l'affichage se heurterait aux politiques RLS.

## Tests

```bash
pnpm test
```

Les tests couvrent le cœur du modèle — celui d'où viennent les régressions : relations déduites des événements, dates de naissance et de décès, mise en page et tracés de l'arbre, masque de saisie des dates, attribution automatique des rôles. Chaque défaut corrigé a son test, pour qu'il ne revienne pas.

## Structure du code

- `src/ui/atoms.jsx`, `src/ui/molecules.jsx` — design atomique : briques réutilisables (`Avatar`, `Tag`, `SectionLabel`, `Hl` pour la surbrillance, `LabeledInput`, `InlineConfirm`…) ;
- `src/components/` — les vues (organismes) qui composent ces briques : sidebar, fiche personne, arbre, palette, panneau d'événement, sélecteur d'arbres ;
- `src/model.js` — le cœur du modèle, sans dépendance à Preact : relations, dates déduites, enregistrement d'un événement. C'est ce que couvrent les tests ;
- `src/util.js` — helpers purs (formatage, initiales, surbrillance, masque de date, rôles par défaut) ;
- `src/db.js` — la couche de persistance (Supabase ou localStorage), seule à connaître le backend ;
- `src/tree.js` — le calcul de l'arbre hiérarchique (générations, positions, tracés) ;
- `src/champlibre.js` — la disposition par forces et les points d'articulation ;
- `src/voisinage.js` — le graphe de parenté autour d'une entité ;
- `src/frise.js` — la disposition de la frise chronologique.

## Vues

- **dossiers** — la fiche d'une personne, d'un événement ou d'un lieu ;
- **arbre** — deux lectures des mêmes liens : *hiérarchie*, les générations dérivées des naissances et des mariages ; *champ libre*, où aucune rangée n'est imposée — les branches se séparent d'elles-mêmes et les personnes par qui l'arbre tient sont cerclées ;
- **frise** — une vie, une barre : qui vivait en même temps se lit d'un coup d'œil, les événements se posent en repères sur chaque vie ;
- **cohérence** — les contradictions décelables entre dates et liens.

## Raccourcis

- `⌘ K` / `Ctrl K` — palette : recherche (personnes, événements, lieux), commandes, création de personne à la volée ;
- `esc` — ferme palette, panneau, édition en cours ;
- survol — les actions contextuelles (supprimer, modifier…) n'apparaissent qu'au survol, à la Notion.
