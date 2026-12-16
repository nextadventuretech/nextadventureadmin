begin;

create or replace function nexa_private.sync_customer_directory(p_source text,p_phone text,p_name text,p_profile jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  normalized text := nexa_private.directory_phone(p_phone);
  display_name text := nullif(btrim(p_name),'');
  fields jsonb;
  directory_id uuid;
begin
  if normalized is null then
    delete from nexa_private.customer_directory_sources where source_key = p_source;
    return;
  end if;
  if display_name ~* '^khách( [0-9]+)?$' then display_name := null; end if;
  select coalesce(jsonb_object_agg(key,value),'{}') into fields
    from jsonb_each(case when jsonb_typeof(p_profile) = 'object' then p_profile else '{}' end)
    where key in ('dob','gender','identity','address','email') and jsonb_typeof(value) = 'string'
      and length(btrim(value #>> '{}')) between 1 and 500;

  -- Reusing an existing phone must not consume a customer number.
  update public.nexa_customer_directory
    set full_name = coalesce(left(display_name,120),full_name), profile = profile || fields
    where phone = normalized returning id into directory_id;
  if not found then
    perform pg_advisory_xact_lock(hashtextextended('nexa.customer:' || normalized, 0));
    update public.nexa_customer_directory
      set full_name = coalesce(left(display_name,120),full_name), profile = profile || fields
      where phone = normalized returning id into directory_id;
    if not found then
      insert into public.nexa_customer_directory(phone,full_name,profile)
        values(normalized,left(display_name,120),fields)
        on conflict(phone) do update set full_name=coalesce(excluded.full_name,nexa_customer_directory.full_name),
          profile=nexa_customer_directory.profile||excluded.profile
        returning id into directory_id;
    end if;
  end if;
  insert into nexa_private.customer_directory_sources(source_key,customer_id) values(p_source,directory_id)
    on conflict(source_key) do update set customer_id=excluded.customer_id
    where customer_directory_sources.customer_id is distinct from excluded.customer_id;
end;
$$;

commit;
