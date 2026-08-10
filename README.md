# lignage

Arbre généalogique familial, dans l'esprit Notion / Capacities / Obsidian, avec un style Monkeytype (JetBrains Mono, thèmes sombre et clair).

Tout repose sur trois entités génériques reliées entre elles :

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

6. Relancer `pnpm dev`. L'écran de connexion Google apparaît ; une fois connecté, si la base est vide, la barre latérale propose d'importer le jeu de démonstration.

## Raccourcis

- `⌘ K` / `Ctrl K` — palette : recherche (personnes, événements, lieux), commandes, création de personne à la volée ;
- `esc` — ferme palette, panneau, édition en cours ;
- survol — les actions contextuelles (supprimer, modifier…) n'apparaissent qu'au survol, à la Notion.
