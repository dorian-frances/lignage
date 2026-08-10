# lignage

Arbre généalogique familial, dans l'esprit Notion / Capacities / Obsidian, avec un style Monkeytype (JetBrains Mono, thèmes sombre et clair).

Tout repose sur des entités génériques reliées entre elles :

- **arbre** — un espace indépendant, comme un vault Obsidian ; on peut en créer plusieurs (famille paternelle, branche maternelle…) et le dernier arbre ouvert est mémorisé pour les visites suivantes. Chaque arbre appartient au compte Google qui l'a créé : la RLS garantit côté base qu'un autre compte ne peut ni le voir ni le modifier (le partage entre comptes viendra plus tard via une table `tree_members`) ;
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
2. Dans l'éditeur SQL, exécuter [`supabase/schema.sql`](supabase/schema.sql).
3. Activer le provider **Google** : *Authentication → Providers → Google* (créer un client OAuth dans la [console Google Cloud](https://console.cloud.google.com/apis/credentials), avec comme redirect URI le callback affiché par Supabase, du type `https://<ref>.supabase.co/auth/v1/callback`).
4. Dans *Authentication → URL Configuration*, ajouter l'URL de l'app (en dev : `http://localhost:5173`) aux *Redirect URLs*.
5. Copier `.env.example` vers `.env` et renseigner :

```
VITE_SUPABASE_URL=https://<ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<clé anon>
```

6. Relancer `pnpm dev`. L'écran de connexion Google apparaît ; une fois connecté, le sélecteur d'arbres permet d'en créer un, et la barre latérale d'un arbre vide propose d'importer le jeu de démonstration.

## Structure du code

- `src/ui/atoms.jsx`, `src/ui/molecules.jsx` — design atomique : briques réutilisables (`Avatar`, `Tag`, `SectionLabel`, `Hl` pour la surbrillance, `LabeledInput`, `InlineConfirm`…) ;
- `src/components/` — les vues (organismes) qui composent ces briques : sidebar, fiche personne, arbre, palette, panneau d'événement, sélecteur d'arbres ;
- `src/util.js` — helpers purs (formatage, initiales, surbrillance) ;
- `src/db.js` — la couche de persistance (Supabase ou localStorage), seule à connaître le backend ;
- `src/tree.js` — le calcul de l'arbre (générations, positions, tracés).

## Raccourcis

- `⌘ K` / `Ctrl K` — palette : recherche (personnes, événements, lieux), commandes, création de personne à la volée ;
- `esc` — ferme palette, panneau, édition en cours ;
- survol — les actions contextuelles (supprimer, modifier…) n'apparaissent qu'au survol, à la Notion.
