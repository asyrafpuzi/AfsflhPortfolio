-- ArtaSuflet passcode editor schema
-- Run once in the AfsflhPortfolio Supabase project.

create extension if not exists pgcrypto;

create table if not exists public.portfolio_content (
  site_id text primary key check (site_id = 'artasuflet'),
  content jsonb not null default '{}'::jsonb,
  services jsonb not null default '[]'::jsonb,
  projects jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.admin_sessions (
  token_hash text primary key,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists admin_sessions_expires_at_idx on public.admin_sessions (expires_at);
alter table public.portfolio_content enable row level security;
alter table public.admin_sessions enable row level security;

insert into public.portfolio_content (site_id) values ('artasuflet') on conflict (site_id) do nothing;
insert into storage.buckets (id, name, public) values ('portfolio-media', 'portfolio-media', true)
on conflict (id) do update set public = true;

drop policy if exists "Public can read portfolio content" on public.portfolio_content;
create policy "Public can read portfolio content" on public.portfolio_content
for select to anon, authenticated using (site_id = 'artasuflet');

grant usage on schema public to service_role;
grant select, insert, update, delete on public.portfolio_content to service_role;
grant select, insert, update, delete on public.admin_sessions to service_role;
