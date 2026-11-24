-- My Trail v1 schema: profiles, runs, run_points, routes, soundmarks.
-- Privacy zones are intentionally NOT stored here: they stay on the phone, and the app
-- strips points inside them before upload.

create extension if not exists postgis with schema extensions;

-- ---------- profiles ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text unique check (username ~ '^[a-zA-Z0-9_]{3,24}$'),
  avatar_url text,
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- routes ----------
create table public.routes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  path extensions.geography(linestring, 4326),
  created_at timestamptz not null default now()
);
create index routes_path_idx on public.routes using gist (path);

-- ---------- runs ----------
create table public.runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  local_id bigint not null,                -- id on the phone, so re-syncs don't duplicate
  route_id uuid references public.routes (id) on delete set null,
  started_at timestamptz not null,
  ended_at timestamptz,
  distance_m double precision not null default 0,
  moving_ms bigint not null default 0,
  path extensions.geography(linestring, 4326),  -- already trimmed of privacy zones
  created_at timestamptz not null default now(),
  unique (user_id, local_id)
);
create index runs_user_idx on public.runs (user_id, started_at desc);
create index runs_path_idx on public.runs using gist (path);

create table public.run_points (
  run_id uuid not null references public.runs (id) on delete cascade,
  seq integer not null,
  t timestamptz not null,
  elapsed_ms bigint not null,               -- active time; what ghost replay is keyed on
  location extensions.geography(point, 4326) not null,
  alt double precision,
  accuracy double precision,
  speed double precision,
  primary key (run_id, seq)
);

-- ---------- soundmarks ----------
-- Visibility default is the open question from the feature list (public vs friends-only).
-- Until it's decided, clips are private to their owner.
create type public.visibility as enum ('private', 'friends', 'public');

create table public.soundmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  location extensions.geography(point, 4326) not null,
  audio_path text not null,                 -- object key in the 'soundmarks' storage bucket
  duration_s real not null check (duration_s > 0 and duration_s <= 30),
  visibility public.visibility not null default 'private',
  unlock_radius_m real not null default 30,
  created_at timestamptz not null default now()
);
create index soundmarks_location_idx on public.soundmarks using gist (location);

-- Nearby clips. Callers only learn a clip's exact spot once they're near it anyway.
create or replace function public.nearby_soundmarks(lat double precision, lng double precision, radius_m double precision default 2000)
returns setof public.soundmarks
language sql
stable
security invoker
set search_path = ''
as $$
  select s.*
  from public.soundmarks s
  where extensions.st_dwithin(
    s.location,
    extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)::extensions.geography,
    radius_m
  )
  order by s.location operator(extensions.<->) extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)::extensions.geography
  limit 200;
$$;

-- ---------- row level security ----------
alter table public.profiles enable row level security;
alter table public.routes enable row level security;
alter table public.runs enable row level security;
alter table public.run_points enable row level security;
alter table public.soundmarks enable row level security;

create policy "profiles are readable by signed-in users" on public.profiles
  for select to authenticated using (true);
create policy "users update their own profile" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy "owners manage routes" on public.routes
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "owners manage runs" on public.runs
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "owners manage run points" on public.run_points
  for all to authenticated
  using (exists (select 1 from public.runs r where r.id = run_id and r.user_id = (select auth.uid())))
  with check (exists (select 1 from public.runs r where r.id = run_id and r.user_id = (select auth.uid())));

create policy "owners manage soundmarks" on public.soundmarks
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "public soundmarks are readable" on public.soundmarks
  for select to authenticated using (visibility = 'public');

-- ---------- storage ----------
insert into storage.buckets (id, name, public)
values ('soundmarks', 'soundmarks', false)
on conflict (id) do nothing;

create policy "users upload clips to their own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'soundmarks' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "users read their own clips" on storage.objects
  for select to authenticated
  using (bucket_id = 'soundmarks' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "users update their own clips" on storage.objects
  for update to authenticated
  using (bucket_id = 'soundmarks' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "users delete their own clips" on storage.objects
  for delete to authenticated
  using (bucket_id = 'soundmarks' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- The signup trigger function must not be callable through the API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
