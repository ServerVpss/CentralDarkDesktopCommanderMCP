-- Native status returns exact access expiry only after consent.
create or replace function public.mcp_commander_native_pair_status(p_user uuid,p_session uuid,p_pair uuid,p_secret_digest text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r centraldark_private.commander_pairings;
begin
 perform centraldark_private.commander_assert_session(p_user,p_session,true);
 select * into r from centraldark_private.commander_pairings where id=p_pair and user_id=p_user and session_id=p_session
 and secret_digest=p_secret_digest and expires_at>now();
 if not found then return jsonb_build_object('status','denied'); end if;
 return jsonb_build_object('status',case when r.approved_at is null then 'pending' else 'approved' end,'device_id',r.device_id,'token_expires_at',(select access_expires_at from centraldark_private.commander_device_credentials where device_id=r.device_id));
end $$;

