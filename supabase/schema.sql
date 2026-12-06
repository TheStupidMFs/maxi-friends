-- Maxi Friends social foundation for Supabase/Postgres.
-- Run after enabling Supabase Auth. Public reads are intentional; writes are owner-scoped.

create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  handle text unique not null check (handle ~ '^@[A-Za-z0-9_]{2,30}$'),
  display_name text not null,
  avatar_url text,
  role text,
  bio text,
  maxi_of text,
  availability text default 'Open to collaborate',
  skills text[] default '{}',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.venues (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  description text,
  owner_id uuid references public.profiles(id),
  created_at timestamptz default now()
);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid references public.venues(id) on delete cascade,
  host_id uuid references public.profiles(id),
  title text not null,
  category text,
  starts_at timestamptz,
  status text not null default 'scheduled' check (status in ('draft','scheduled','live','ended')),
  stream_url text,
  created_at timestamptz default now()
);

create table if not exists public.connections (
  requester_id uuid references public.profiles(id) on delete cascade,
  recipient_id uuid references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  met_at_event_id uuid references public.events(id) on delete set null,
  created_at timestamptz default now(),
  primary key (requester_id, recipient_id),
  check (requester_id <> recipient_id)
);

create table if not exists public.opportunities (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references public.profiles(id) on delete cascade,
  event_id uuid references public.events(id) on delete set null,
  title text not null,
  kind text not null check (kind in ('paid','collaboration','guest','community')),
  details text,
  status text not null default 'open' check (status in ('open','filled','closed')),
  created_at timestamptz default now()
);

create table if not exists public.room_presence (
  event_id uuid references public.events(id) on delete cascade,
  profile_id uuid references public.profiles(id) on delete cascade,
  entered_at timestamptz default now(),
  last_seen_at timestamptz default now(),
  primary key (event_id, profile_id)
);

create table if not exists public.room_messages (
  id bigint generated always as identity primary key,
  event_id uuid references public.events(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz default now()
);

alter table public.profiles enable row level security;
alter table public.venues enable row level security;
alter table public.events enable row level security;
alter table public.connections enable row level security;
alter table public.opportunities enable row level security;
alter table public.room_presence enable row level security;
alter table public.room_messages enable row level security;

create policy "profiles public read" on public.profiles for select using (true);
create policy "profiles owner insert" on public.profiles for insert with check (auth.uid() = id);
create policy "profiles owner update" on public.profiles for update using (auth.uid() = id);
create policy "venues public read" on public.venues for select using (true);
create policy "events public read" on public.events for select using (true);
create policy "opportunities public read" on public.opportunities for select using (true);
create policy "opportunities owner write" on public.opportunities for all using (auth.uid() = author_id) with check (auth.uid() = author_id);
create policy "connections participant read" on public.connections for select using (auth.uid() in (requester_id, recipient_id));
create policy "connections requester insert" on public.connections for insert with check (auth.uid() = requester_id);
create policy "connections participant update" on public.connections for update using (auth.uid() in (requester_id, recipient_id));
create policy "presence public read" on public.room_presence for select using (true);
create policy "presence owner write" on public.room_presence for all using (auth.uid() = profile_id) with check (auth.uid() = profile_id);
create policy "messages public read" on public.room_messages for select using (true);
create policy "messages owner insert" on public.room_messages for insert with check (auth.uid() = author_id);

alter publication supabase_realtime add table public.room_presence;
alter publication supabase_realtime add table public.room_messages;

