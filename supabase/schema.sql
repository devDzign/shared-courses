-- Nos courses : schéma Supabase.
-- À exécuter une fois dans Supabase → SQL Editor (le script peut être relancé).
-- Prérequis : Authentication → Sign In / Providers → « Allow anonymous sign-ins » activé.
--
-- Principe
-- - Chaque appareil ouvre une session anonyme Supabase (auth.uid()).
-- - Le code d'accès est la protection : son empreinte PBKDF2 (calculée sur
--   l'appareil) n'est jamais lisible. La fonction unlock() la compare côté
--   serveur et inscrit l'appareil comme membre de la version courante du code.
-- - Seuls les membres de la version courante lisent et écrivent les données.
--   Changer le code crée une nouvelle version : tous les autres appareils
--   doivent retaper le nouveau code.
-- - Le premier appareil qui choisit le code en devient le propriétaire ; lui
--   seul peut le changer.

-- ---------------------------------------------------------------- Tables

create table if not exists public.lock_public (
  id smallint primary key default 1 check (id = 1),
  salt text not null,
  len smallint not null check (len between 4 and 8),
  version text not null,
  owner uuid not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.lock_secret (
  id smallint primary key default 1 check (id = 1),
  hash text not null
);

create table if not exists public.members (
  uid uuid primary key,
  version text not null,
  joined_at timestamptz not null default now()
);

create table if not exists public.unlock_attempts (
  id bigserial primary key,
  uid uuid not null,
  at timestamptz not null default now()
);
create index if not exists unlock_attempts_at on public.unlock_attempts (at);

-- Documents de l'app, sur le modèle de la base de l'artefact :
--   path = '<collection>/<id>', par exemple 'lists/abc' ou 'lists/abc/items/tomate'.
create table if not exists public.docs (
  path text primary key,
  collection text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  check (octet_length(data::text) <= 20000)
);
create index if not exists docs_collection on public.docs (collection);

create table if not exists public.profiles (
  id uuid primary key,
  name text not null check (char_length(name) between 1 and 30),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- Droits

create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from members m join lock_public l on l.version = m.version
    where m.uid = auth.uid()
  )
$$;

alter table public.lock_public enable row level security;
alter table public.lock_secret enable row level security;
alter table public.members enable row level security;
alter table public.unlock_attempts enable row level security;
alter table public.docs enable row level security;
alter table public.profiles enable row level security;

-- Sel, longueur et version du code : lisibles par tout appareil connecté (il
-- en a besoin pour calculer l'empreinte). lock_secret, members et
-- unlock_attempts n'ont aucune politique : seules les fonctions y touchent.
drop policy if exists lock_public_read on public.lock_public;
create policy lock_public_read on public.lock_public for select to authenticated using (true);

drop policy if exists docs_member on public.docs;
create policy docs_member on public.docs for all to authenticated
  using (public.is_member()) with check (public.is_member());

drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_member());
drop policy if exists profiles_write on public.profiles;
create policy profiles_write on public.profiles for insert to authenticated
  with check (id = auth.uid());
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- ---------------------------------------------------------------- Fonctions

-- Choisir le code (premier appareil) ou le changer (propriétaire seul).
-- Renvoie la nouvelle version, que l'appareil retient comme « déverrouillé ».
create or replace function public.set_lock(p_salt text, p_hash text, p_len int)
returns text language plpgsql security definer set search_path = public as $$
declare
  cur lock_public;
  v text := md5(random()::text || clock_timestamp()::text);
begin
  if auth.uid() is null then raise exception 'non connecté' using errcode = '42501'; end if;
  if p_len not between 4 and 8 or length(p_salt) < 16 or length(p_hash) <> 64 then
    raise exception 'code invalide' using errcode = '22023';
  end if;
  select * into cur from lock_public where id = 1 for update;
  if found and cur.owner <> auth.uid() then
    raise exception 'réservé au propriétaire' using errcode = '42501';
  end if;
  insert into lock_public (id, salt, len, version, owner, updated_at)
    values (1, p_salt, p_len, v, auth.uid(), now())
    on conflict (id) do update set salt = excluded.salt, len = excluded.len,
      version = excluded.version, updated_at = now();
  insert into lock_secret (id, hash) values (1, p_hash)
    on conflict (id) do update set hash = excluded.hash;
  insert into members (uid, version) values (auth.uid(), v)
    on conflict (uid) do update set version = excluded.version, joined_at = now();
  return v;
end $$;

-- Taper le code : renvoie la version courante si l'empreinte est la bonne,
-- null sinon. 10 échecs par appareil ou 50 au total en 10 minutes bloquent
-- les essais (le code a au moins 4 chiffres : 10 000 possibilités).
create or replace function public.unlock(p_hash text)
returns text language plpgsql security definer set search_path = public as $$
declare
  ok boolean;
  v text;
begin
  if auth.uid() is null then raise exception 'non connecté' using errcode = '42501'; end if;
  delete from unlock_attempts where at < now() - interval '1 day';
  if (select count(*) from unlock_attempts where uid = auth.uid() and at > now() - interval '10 minutes') >= 10
     or (select count(*) from unlock_attempts where at > now() - interval '10 minutes') >= 50 then
    raise exception 'trop d''essais' using errcode = 'P0429';
  end if;
  select s.hash = p_hash, l.version into ok, v
    from lock_secret s join lock_public l on l.id = s.id where s.id = 1;
  if not coalesce(ok, false) then
    insert into unlock_attempts (uid) values (auth.uid());
    return null;
  end if;
  insert into members (uid, version) values (auth.uid(), v)
    on conflict (uid) do update set version = excluded.version, joined_at = now();
  return v;
end $$;

-- Fusion profonde de deux objets JSON (comme `update` de la base de l'artefact).
create or replace function public.jsonb_deep_merge(a jsonb, b jsonb)
returns jsonb language sql immutable as $$
  select coalesce(jsonb_object_agg(
    k,
    case
      when jsonb_typeof(a -> k) = 'object' and jsonb_typeof(b -> k) = 'object'
        then public.jsonb_deep_merge(a -> k, b -> k)
      when b ? k then b -> k
      else a -> k
    end), '{}'::jsonb)
  from (select jsonb_object_keys(a) as k union select jsonb_object_keys(b)) keys
$$;

-- Mettre à jour un document existant ; erreur P0002 s'il n'existe plus.
-- security invoker : la politique docs_member s'applique.
create or replace function public.doc_merge(p_path text, p_patch jsonb)
returns void language plpgsql set search_path = public as $$
begin
  update docs set data = public.jsonb_deep_merge(data, p_patch), updated_at = now()
    where path = p_path;
  if not found then raise exception 'document absent' using errcode = 'P0002'; end if;
end $$;

revoke all on function public.set_lock(text, text, int) from public, anon;
revoke all on function public.unlock(text) from public, anon;
revoke all on function public.doc_merge(text, jsonb) from public, anon;
grant execute on function public.set_lock(text, text, int) to authenticated;
grant execute on function public.unlock(text) to authenticated;
grant execute on function public.doc_merge(text, jsonb) to authenticated;

-- ---------------------------------------------------------------- Temps réel

alter table public.docs replica identity full;
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'docs') then
    alter publication supabase_realtime add table public.docs;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'lock_public') then
    alter publication supabase_realtime add table public.lock_public;
  end if;
end $$;
