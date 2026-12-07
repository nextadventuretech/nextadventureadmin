-- Prototype only. Run as project administrator in SQL editor.
create table if not exists public.workspace_owners (user_id uuid primary key references auth.users(id) on delete cascade);
create table if not exists public.owner_workspace (id integer primary key check(id=1), revision bigint not null default 0 check(revision>=0), state jsonb);
insert into public.owner_workspace(id) values(1) on conflict do nothing;
alter table public.workspace_owners enable row level security;
alter table public.owner_workspace enable row level security;
revoke all on public.workspace_owners from anon,authenticated;
revoke all on public.owner_workspace from anon,authenticated;
grant select on public.workspace_owners to authenticated;
grant select,update on public.owner_workspace to authenticated;
create policy owner_self on public.workspace_owners for select to authenticated using(user_id=auth.uid());
create policy workspace_read on public.owner_workspace for select to authenticated using(exists(select 1 from public.workspace_owners where user_id=auth.uid()));
create policy workspace_write on public.owner_workspace for update to authenticated using(exists(select 1 from public.workspace_owners where user_id=auth.uid())) with check(exists(select 1 from public.workspace_owners where user_id=auth.uid()));
-- After creating owner in Authentication > Users, insert their actual UUID:
-- insert into public.workspace_owners(user_id) values ('OWNER_UUID');
