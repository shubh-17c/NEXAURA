-- Univo Supabase schema (free Postgres)
-- Run this in: Supabase Dashboard -> SQL Editor -> New query -> Run

create table if not exists public.users (
  id text primary key,
  name text not null default '',
  email text not null unique,
  password_hash text not null,
  language text not null default 'en',
  created_at timestamptz not null default now()
);

create table if not exists public.chats (
  id text primary key,
  user_id text not null references public.users(id) on delete cascade,
  title text not null default 'New conversation',
  messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- Fast lookup of a user's chats
create index if not exists chats_user_id_idx on public.chats(user_id);

-- Row level security: the server (anon key) manages these tables.
alter table public.users enable row level security;
alter table public.chats enable row level security;

create policy "anon all users" on public.users for all using (true) with check (true);
create policy "anon all chats" on public.chats for all using (true) with check (true);
