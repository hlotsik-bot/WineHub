-- Wine hub schema. Paste into Supabase → SQL Editor → Run (once).
-- Everyone can read the content; only users with role 'admin' in profiles can change it.

-- ---------- users ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  role text not null default 'student' check (role in ('student','admin')),
  created_at timestamptz not null default now()
);

-- new sign-ups get a profile automatically
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email) on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- ---------- atlas content ----------
-- Zone borders live in static files (public/data/<country>.json); these tables hold the editable text.
create table if not exists public.countries (
  code text primary key,
  name text not null,
  intro text not null default '',
  grapes text[] not null default '{}',
  crus jsonb,
  ord int not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.zones (
  id text primary key,                 -- same id as in the static map file, e.g. 'fr.0.2'
  country text not null references public.countries(code) on delete cascade,
  parent_id text references public.zones(id) on delete cascade,
  depth int not null default 1,
  ord int not null default 0,
  name text not null,
  kind text not null default '',
  intro text not null default '',
  grapes text[] not null default '{}',
  crus jsonb,
  approx boolean not null default false,
  updated_at timestamptz not null default now()
);
create index if not exists zones_country_idx on public.zones(country);
create index if not exists zones_parent_idx on public.zones(parent_id);

create table if not exists public.producers (
  id text primary key default gen_random_uuid()::text,
  country text not null references public.countries(code) on delete cascade,
  zone_id text references public.zones(id) on delete set null,
  name text not null,
  place text not null default '',
  founded text,
  story text not null default '',
  lon double precision,
  lat double precision,
  ord int not null default 0,
  updated_at timestamptz not null default now()
);
create index if not exists producers_country_idx on public.producers(country);
create index if not exists producers_zone_idx on public.producers(zone_id);

create table if not exists public.wines (
  id text primary key default gen_random_uuid()::text,
  producer_id text not null references public.producers(id) on delete cascade,
  ord int not null default 0,
  name text not null,
  type text check (type in ('red','white','rose','orange','sparkling','sweet','fortified')),
  style text,
  grapes text,
  story text,
  body int check (body between 0 and 5),
  acid int check (acid between 0 and 5),
  tannin int check (tannin between 0 and 5),
  notes text[] not null default '{}',
  pairing text,
  temp text,
  aging text,
  updated_at timestamptz not null default now()
);
create index if not exists wines_producer_idx on public.wines(producer_id);

-- ---------- learning ----------
create table if not exists public.lessons (
  id text primary key,                 -- slug used in the URL
  level int not null check (level between 1 and 3),
  module text not null default '',
  ord int not null default 0,
  title text not null,
  minutes int,
  lead text not null default '',
  body text not null default '',       -- Markdown
  quiz jsonb not null default '[]',    -- [{q, o:[...], a: index, why}]
  zone_ids text[] not null default '{}', -- atlas zones this lesson belongs to
  published boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id text not null references public.lessons(id) on delete cascade,
  score int,
  completed_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

-- ---------- keep updated_at fresh ----------
create or replace function public.touch() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
do $$ declare t text; begin
  foreach t in array array['countries','zones','producers','wines','lessons'] loop
    execute format('drop trigger if exists touch_%1$s on public.%1$s', t);
    execute format('create trigger touch_%1$s before update on public.%1$s for each row execute function public.touch()', t);
  end loop;
end $$;

-- ---------- row level security ----------
alter table public.profiles  enable row level security;
alter table public.countries enable row level security;
alter table public.zones     enable row level security;
alter table public.producers enable row level security;
alter table public.wines     enable row level security;
alter table public.lessons   enable row level security;
alter table public.progress  enable row level security;

do $$ declare t text; begin
  foreach t in array array['countries','zones','producers','wines'] loop
    execute format('drop policy if exists "read %1$s" on public.%1$s', t);
    execute format('create policy "read %1$s" on public.%1$s for select using (true)', t);
    execute format('drop policy if exists "admin writes %1$s" on public.%1$s', t);
    execute format('create policy "admin writes %1$s" on public.%1$s for all using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

drop policy if exists "read published lessons" on public.lessons;
create policy "read published lessons" on public.lessons for select using (true); -- drafts are listed as "скоро"; their text stays empty until published
drop policy if exists "admin writes lessons" on public.lessons;
create policy "admin writes lessons" on public.lessons for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for select using (id = auth.uid() or public.is_admin());

drop policy if exists "own progress" on public.progress;
create policy "own progress" on public.progress for all using (user_id = auth.uid()) with check (user_id = auth.uid());
