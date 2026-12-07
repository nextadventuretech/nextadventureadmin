begin;
create table if not exists public.nexa_guest_links (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  tour text not null,
  departure_date date not null,
  expires_at timestamptz not null default (now() + interval '7 days'),
  revoked_at timestamptz,
  submitted_at timestamptz,
  profile jsonb
);
alter table public.nexa_guest_links enable row level security;
revoke all on public.nexa_guest_links from public, anon, authenticated;
grant select, insert, update on public.nexa_guest_links to service_role;
commit;
