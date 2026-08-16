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

-- Partage : un arbre peut être ouvert à d'autres comptes, en lecture ou en
-- écriture. L'invitation se fait par adresse — la personne n'a pas besoin
-- d'avoir déjà un compte, l'accès s'ouvre dès sa première connexion Google.
create table if not exists tree_members (
  tree_id text not null references trees(id) on delete cascade,
  email text not null,
  role text not null check (role in ('lecteur', 'editeur')),
  created_at timestamptz not null default now(),
  primary key (tree_id, email)
);

create index if not exists trees_owner_idx on trees(owner_id);
create index if not exists people_tree_idx on people(tree_id);
create index if not exists places_tree_idx on places(tree_id);
create index if not exists events_tree_idx on events(tree_id);
create index if not exists tree_members_email_idx on tree_members(lower(email));

-- Point d'accès unique aux droits : toute policy passe par ces deux fonctions,
-- si bien qu'étendre le partage ne demandera jamais de les réécrire.
-- security definer : contourne la RLS de `trees` et `tree_members`, ce qui
-- évite une récursion de policy.
create or replace function membre_courant(t text)
returns text
language sql
security definer
set search_path = public
as $$
  select role from tree_members
  where tree_id = t and lower(email) = lower(auth.jwt() ->> 'email')
  limit 1;
$$;

create or replace function est_proprietaire(t text)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (select 1 from trees where id = t and owner_id = auth.uid());
$$;

-- Lecture : le propriétaire, ou toute personne invitée.
create or replace function can_access_tree(t text)
returns boolean
language sql
security definer
set search_path = public
as $$
  select est_proprietaire(t) or membre_courant(t) is not null;
$$;

-- Écriture : le propriétaire, ou une personne invitée comme éditeur.
create or replace function can_edit_tree(t text)
returns boolean
language sql
security definer
set search_path = public
as $$
  select est_proprietaire(t) or membre_courant(t) = 'editeur';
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

-- RLS : la lecture suit l'invitation, l'écriture suit le rôle. Un lecteur ne
-- peut rien modifier — la garantie est ici, pas dans l'interface.
alter table trees enable row level security;
alter table tree_members enable row level security;
alter table places enable row level security;
alter table people enable row level security;
alter table events enable row level security;
alter table event_participants enable row level security;

-- L'arbre lui-même : visible des invités, administré par son seul propriétaire.
create policy "lecture des arbres accessibles" on trees
  for select to authenticated using (can_access_tree(id));
create policy "création pour soi" on trees
  for insert to authenticated with check (owner_id = auth.uid());
create policy "modification par le propriétaire" on trees
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "suppression par le propriétaire" on trees
  for delete to authenticated using (owner_id = auth.uid());

-- Les partages : chacun voit les siens, le propriétaire les gère.
create policy "lecture de ses propres partages" on tree_members
  for select to authenticated
  using (lower(email) = lower(auth.jwt() ->> 'email') or est_proprietaire(tree_id));
create policy "gestion par le propriétaire" on tree_members
  for all to authenticated
  using (est_proprietaire(tree_id)) with check (est_proprietaire(tree_id));

-- Les entités de l'arbre : lecture pour les invités, écriture pour les éditeurs.
create policy "lecture" on places for select to authenticated using (can_access_tree(tree_id));
create policy "écriture" on places for insert to authenticated with check (can_edit_tree(tree_id));
create policy "mise à jour" on places for update to authenticated using (can_edit_tree(tree_id)) with check (can_edit_tree(tree_id));
create policy "suppression" on places for delete to authenticated using (can_edit_tree(tree_id));

create policy "lecture" on people for select to authenticated using (can_access_tree(tree_id));
create policy "écriture" on people for insert to authenticated with check (can_edit_tree(tree_id));
create policy "mise à jour" on people for update to authenticated using (can_edit_tree(tree_id)) with check (can_edit_tree(tree_id));
create policy "suppression" on people for delete to authenticated using (can_edit_tree(tree_id));

create policy "lecture" on events for select to authenticated using (can_access_tree(tree_id));
create policy "écriture" on events for insert to authenticated with check (can_edit_tree(tree_id));
create policy "mise à jour" on events for update to authenticated using (can_edit_tree(tree_id)) with check (can_edit_tree(tree_id));
create policy "suppression" on events for delete to authenticated using (can_edit_tree(tree_id));

create policy "lecture" on event_participants for select to authenticated
  using (exists (select 1 from events e where e.id = event_id and can_access_tree(e.tree_id)));
create policy "écriture" on event_participants for insert to authenticated
  with check (exists (select 1 from events e where e.id = event_id and can_edit_tree(e.tree_id)));
create policy "suppression" on event_participants for delete to authenticated
  using (exists (select 1 from events e where e.id = event_id and can_edit_tree(e.tree_id)));
