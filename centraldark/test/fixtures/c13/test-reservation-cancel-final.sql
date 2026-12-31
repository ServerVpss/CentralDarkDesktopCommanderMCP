-- Sequential check after the real competing transactions.
set role service_role;
do $$declare v jsonb;begin
 v:=public.qa_cancel_call('expired');if v->>'status'<>'cancelled' then raise exception 'expired cleanup denied';end if;
 begin perform public.qa_cancel_result('expired');raise exception 'expired receipt hard cap bypass';exception when insufficient_privilege then null;end;
 perform public.mcp_commander_oauth_revoke(repeat('7',64),'https://chatgpt.com/oauth/client.json');
 begin perform public.qa_cancel_call('revoked');raise exception 'revoked grant cancellation accepted';exception when insufficient_privilege then null;end;
 raise notice 'CANCEL_EXPIRY_REVOKE PASS: expired unclaimed cleanup allowed, receipt hard cap retained, revoked grant denied.';
end $$;
reset role;
do $$
declare r centraldark_private.commander_tool_reservations; c public.mcp_remote_calls;
begin
 select a.* into r from centraldark_private.commander_tool_reservations a join public.qa_cancel_state q on q.id=a.id where q.name='pending';
 if r.decision<>'cancelled' or r.cancelled_at is null or r.decided_at is not null or r.native_session_id is not null or r.local_confirmation is not null or r.call_id is not null then raise exception 'fabricated pending native denial';end if;
 select a.* into r from centraldark_private.commander_tool_reservations a join public.qa_cancel_state q on q.id=a.id where q.name='approved';
 select * into c from public.mcp_remote_calls where id=r.call_id;
 if r.decision<>'cancelled' or r.cancelled_at is null or r.decided_at is null or r.native_session_id is null or r.local_confirmation is distinct from true or c.status<>'cancelled' or c.claim_id is not null then raise exception 'approved evidence/call not preserved';end if;
 select a.* into r from centraldark_private.commander_tool_reservations a join public.qa_cancel_state q on q.id=a.id where q.name='race_decide';
 if r.decision<>'cancelled' or r.call_id is not null then raise exception 'cancel-v-decide race created call';end if;
 select a.* into r from centraldark_private.commander_tool_reservations a join public.qa_cancel_state q on q.id=a.id where q.name='race_cancel';
 select * into c from public.mcp_remote_calls where id=r.call_id;
 if r.decision<>'cancelled' or c.status<>'cancelled' or c.claim_id is not null then raise exception 'cancel-v-claim race created claim';end if;
 select a.* into r from centraldark_private.commander_tool_reservations a join public.qa_cancel_state q on q.id=a.id where q.name='race_claim';
 select * into c from public.mcp_remote_calls where id=r.call_id;
 if r.decision<>'approved' or c.status<>'executing' or c.claim_id is null then raise exception 'claim-v-cancel race undo';end if;
 raise notice 'CANCEL_RACES PASS: cancel before decide and claim, claim before cancel stays executing, evidence preserved.';
end $$;
