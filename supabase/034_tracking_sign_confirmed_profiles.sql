begin;

create function public.nexa_tracking_sign_existing_documents(p_order uuid,p_departure uuid,p_slot integer,p_phone text,
  p_version text,p_submission uuid,p_context jsonb,p_documents jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  verified jsonb;
  booking_key text := p_context->>'booking';
  history jsonb;
begin
  perform 1 from public.nexa_workspace_state where id=1 for update;
  verified:=public.nexa_tracking_view_slot(p_order,p_departure,p_slot,p_phone);
  if verified ? 'error' then return verified; end if;
  if p_submission is null or p_version is null or p_context is null or booking_key is null
    or verified->>'version' is distinct from p_version
    or verified->>'readOnly' is distinct from 'true' then return jsonb_build_object('error','changed'); end if;

  select h.changes into history from public.nexa_order_history h
    where h.order_id=p_order and h.action='tracking_profile' and h.changes->>'submission'=p_submission::text;
  if found then
    if history->>'documentsSigned'='true' and history->>'booking'=booking_key then
      return jsonb_build_object('slot',p_slot);
    end if;
    return jsonb_build_object('error','changed');
  end if;

  if verified->'documents' is distinct from 'null'::jsonb then return jsonb_build_object('error','signed'); end if;
  if public.nexa_tracking_document_context(p_order,p_departure,p_slot) is distinct from p_context then
    return jsonb_build_object('error','changed');
  end if;

  update public.nexa_workspace_state set
    state=state||jsonb_build_object('documents',coalesce(state->'documents','{}') ||
      jsonb_build_object(booking_key,p_documents||jsonb_build_object('at',now()))),
    revision=revision+1 where id=1;
  insert into public.nexa_order_history(order_id,actor_name,action,changes)
    values(p_order,'Khách ký văn bản qua Tracking','tracking_profile',
      jsonb_build_object('booking',booking_key,'slot',p_slot,'submission',p_submission,
        'documentsSigned',true,'documentsOnly',true));
  return jsonb_build_object('slot',p_slot);
end;
$$;

revoke all on function public.nexa_tracking_sign_existing_documents(uuid,uuid,integer,text,text,uuid,jsonb,jsonb)
  from public,anon,authenticated;
grant execute on function public.nexa_tracking_sign_existing_documents(uuid,uuid,integer,text,text,uuid,jsonb,jsonb)
  to service_role;

commit;
