-- Schéma lignage — à exécuter dans l'éditeur SQL de votre projet Supabase.
-- Modèle générique : chaque arbre généalogique est un espace indépendant qui
-- contient des personnes et des lieux, reliés par des événements (une naissance
-- relie enfant/père/mère, un mariage relie les époux, etc.).
--
-- Accès : chaque arbre appartient à l'utilisateur qui l'a créé (owner_id,
-- rempli automatiquement par auth.uid()) et lui seul le voit. Le front n'a
-- rien à gérer : la RLS filtre côté base. Pour ouvrir un arbre à d'autres
-- comptes plus tard (table tree_members), il suffira d'étendre la fonction
-- can_access_tree() ci-dessous — les policies n'auront pas à changer.

create table if not exists trees (
  id text primary key,
  name text not null,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists places (
  id text primary key,
  tree_id text not null references trees(id) on delete cascade,
  name text not null,
  region text,
  created_at timestamptz not null default now()
);

create table if not exists people (
  id text primary key,
  tree_id text not null references trees(id) on delete cascade,
  name text not null,
  sex text,
  birth text,          -- AAAA-MM-JJ (texte : dates anciennes ou partielles)
  bp text references places(id) on delete set null,   -- lieu de naissance
  death text,
  dp text references places(id) on delete set null,   -- lieu de décès
  job text,
  created_at timestamptz not null default now()
);

create table if not exists events (
  id text primary key,
  tree_id text not null references trees(id) on delete cascade,
  type text not null,
  date text,
  place text references places(id) on delete set null,
  title text not null,
  note text,
  source text,
  created_at timestamptz not null default now()
);

create table if not exists event_participants (
  event_id text not null references events(id) on delete cascade,
  person_id text not null references people(id) on delete cascade,
  role text not null,
  position int not null default 0,
  primary key (event_id, person_id)
);

create index if not exists trees_owner_idx on trees(owner_id);
create index if not exists people_tree_idx on people(tree_id);
create index if not exists places_tree_idx on places(tree_id);
create index if not exists events_tree_idx on events(tree_id);

-- Point d'extension unique pour les droits d'accès à un arbre.
-- Aujourd'hui : le propriétaire seulement. Demain (partage) : ajouter ici
-- un `or exists (select 1 from tree_members …)` sans toucher aux policies.
-- security definer : contourne la RLS de `trees` pour éviter la récursion.
create or replace function can_access_tree(t text)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1 from trees
    where id = t and owner_id = auth.uid()
  );
$$;

-- Supprime les événements d'un arbre restés sans participant
-- (après suppression d'une personne).
create or replace function delete_orphan_events(p_tree text)
returns void
language sql
as $$
  delete from events e
  where e.tree_id = p_tree
    and not exists (select 1 from event_participants ep where ep.event_id = e.id);
$$;

-- RLS : chaque utilisateur connecté ne voit et ne modifie que ses arbres.
alter table trees enable row level security;
alter table places enable row level security;
alter table people enable row level security;
alter table events enable row level security;
alter table event_participants enable row level security;

create policy "owner only" on trees
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy "via accessible tree" on places
  for all to authenticated
  using (can_access_tree(tree_id))
  with check (can_access_tree(tree_id));

create policy "via accessible tree" on people
  for all to authenticated
  using (can_access_tree(tree_id))
  with check (can_access_tree(tree_id));

create policy "via accessible tree" on events
  for all to authenticated
  using (can_access_tree(tree_id))
  with check (can_access_tree(tree_id));

create policy "via accessible event" on event_participants
  for all to authenticated
  using (exists (select 1 from events e where e.id = event_id and can_access_tree(e.tree_id)))
  with check (exists (select 1 from events e where e.id = event_id and can_access_tree(e.tree_id)));
