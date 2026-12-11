begin;

create function public.nexa_suggest_order_customers(p_query text)
returns table(full_name text,phone text)
language sql stable security definer set search_path='' as $$
  with query as (
    select
      replace(regexp_replace(normalize(lower(btrim(p_query)),NFD),'[̀-ͯ]','','g'),'đ','d') as name,
      case when btrim(p_query) ~ '^[+]?[0-9][0-9 ().-]*$' then
        regexp_replace(regexp_replace(btrim(p_query),'^([+]|00)84[ ]*','0'),'[^0-9]','','g')
      end as digits
    where char_length(btrim(p_query)) between 2 and 120
  ), matches as (
    select c.full_name,c.phone,
      case when q.digits is not null then strpos(c.phone,q.digits)
        else strpos(replace(regexp_replace(normalize(lower(coalesce(c.full_name,'')),NFD),'[̀-ͯ]','','g'),'đ','d'),q.name)
      end as position
    from public.nexa_customer_directory c cross join query q
    where (q.digits is null or length(q.digits)>=3)
      and c.full_name is not null
      and exists(select 1 from nexa_private.customer_directory_sources s where s.customer_id=c.id)
  )
  select m.full_name,m.phone from matches m where position>0
  order by position,m.full_name,m.phone limit 8
$$;
revoke all on function public.nexa_suggest_order_customers(text) from public,anon,authenticated;
grant execute on function public.nexa_suggest_order_customers(text) to service_role;

commit;
