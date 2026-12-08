begin;

create table if not exists public.nexa_workspace_state (
  id integer primary key check (id = 1),
  revision bigint not null default 0,
  state jsonb check (state is null or jsonb_typeof(state) = 'object')
);

alter table public.nexa_workspace_state enable row level security;
revoke all on public.nexa_workspace_state from public, anon, authenticated;
grant select, update on public.nexa_workspace_state to service_role;
insert into public.nexa_workspace_state (id) values (1) on conflict do nothing;

commit;
