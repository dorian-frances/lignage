-- Schéma lignage — à exécuter dans l'éditeur SQL de votre projet Supabase.
-- Modèle générique : chaque arbre généalogique est un espace indépendant qui
-- contient des personnes et des lieux, reliés par des événements (une naissance
-- relie enfant/père/mère, un mariage relie les époux, etc.).

create table if not exists trees (
  id text primary key,
  name text not null,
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

create index if not exists people_tree_idx on people(tree_id);
create index if not exists places_tree_idx on places(tree_id);
create index if not exists events_tree_idx on events(tree_id);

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

-- RLS : lecture/écriture réservées aux utilisateurs connectés (Google).
-- (Un partage par arbre — table tree_members — pourra affiner ces règles plus tard.)
alter table trees enable row level security;
alter table places enable row level security;
alter table people enable row level security;
alter table events enable row level security;
alter table event_participants enable row level security;

create policy "authenticated full access" on trees
  for all to authenticated using (true) with check (true);
create policy "authenticated full access" on places
  for all to authenticated using (true) with check (true);
create policy "authenticated full access" on people
  for all to authenticated using (true) with check (true);
create policy "authenticated full access" on events
  for all to authenticated using (true) with check (true);
create policy "authenticated full access" on event_participants
  for all to authenticated using (true) with check (true);
