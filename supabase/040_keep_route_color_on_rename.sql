begin;

create or replace function public.nexa_rename_tour(p_old text, p_new text)
returns void language plpgsql set search_path = '' as $$
declare
  workspace jsonb;
  field text;
  moved jsonb;
begin
  select state into workspace from public.nexa_workspace_state where id = 1 for update;
  if not coalesce((workspace->'routes') ? p_old, false) then
    raise exception 'Tour not found' using errcode = 'P0002';
  end if;
  if exists (select 1 from jsonb_array_elements_text(workspace->'routes') as r(name)
             where lower(name) = lower(p_new) and name <> p_old)
     or exists (select 1 from public.nexa_departures where tour = p_new)
     or exists (select 1 from public.nexa_tour_prices where tour = p_new)
     or exists (select 1 from public.nexa_retired_tour_services where tour = p_new) then
    raise exception 'Tour name already exists' using errcode = '23505';
  end if;

  workspace := jsonb_set(workspace, '{routes}', (
    select jsonb_agg(case when name = p_old then p_new else name end order by position)
    from jsonb_array_elements_text(workspace->'routes') with ordinality as r(name, position)
  ));
  foreach field in array array['routeServices', 'retiredRouteServices', 'routeServiceLabels',
    'routeSchedules', 'routePhotos', 'routeTracking', 'routeColors', 'points'] loop
    if (workspace->field) ? p_old then
      workspace := jsonb_set(workspace, array[field],
        ((workspace->field) - p_old) || jsonb_build_object(p_new, workspace->field->p_old));
    end if;
  end loop;
  foreach field in array array['assignments', 'guideAssignments'] loop
    if jsonb_typeof(workspace->field) = 'object' then
      select coalesce(jsonb_object_agg(
        case when starts_with(key, p_old || ' / ') then p_new || substr(key, length(p_old) + 1)
             else key end, value), '{}'::jsonb)
      into moved from jsonb_each(workspace->field);
      workspace := jsonb_set(workspace, array[field], moved);
    end if;
  end loop;
  foreach field in array array['prices', 'orders', 'expenses'] loop
    if jsonb_typeof(workspace->field) = 'array' then
      select coalesce(jsonb_agg(
        case when field = 'prices' and value->>'name' = p_old
             then jsonb_set(value, '{name}', to_jsonb(p_new))
             when value->>'tour' = p_old then jsonb_set(value, '{tour}', to_jsonb(p_new))
             else value end order by position), '[]'::jsonb)
      into moved from jsonb_array_elements(workspace->field) with ordinality as r(value, position);
      workspace := jsonb_set(workspace, array[field], moved);
    end if;
  end loop;

  update public.nexa_departures set tour = p_new where tour = p_old;
  update public.nexa_orders
    set legacy_detail = jsonb_set(legacy_detail, '{tour}', to_jsonb(p_new))
    where legacy_detail->>'tour' = p_old;
  update public.nexa_guest_links set tour = p_new where tour = p_old;
  update public.nexa_tour_prices set tour = p_new where tour = p_old;
  update public.nexa_retired_tour_services set tour = p_new where tour = p_old;
  update public.nexa_workspace_state set state = workspace, revision = revision + 1 where id = 1;
end;
$$;

revoke all on function public.nexa_rename_tour(text, text) from public, anon, authenticated;
grant execute on function public.nexa_rename_tour(text, text) to service_role;

commit;
