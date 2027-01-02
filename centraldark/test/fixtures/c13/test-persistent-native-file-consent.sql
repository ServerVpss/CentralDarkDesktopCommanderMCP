-- Synthetic fixture only: no production accounts, tokens or rows.
do $test$
declare u uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'; d uuid:='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
declare ns uuid:='cccccccc-cccc-4ccc-8ccc-cccccccccccc'; os uuid:='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
declare uc uuid:='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'; g uuid:='ffffffff-ffff-4fff-8fff-ffffffffffff';
declare client text:='https://chatgpt.com/oauth/client.json'; resource text:='https://mcp.centralldark.com/api/mcp';
declare tool text; sd text:=encode(sha256(convert_to('{}','UTF8')),'hex'); guard text:='fixture-native-file-guard'; c jsonb;
declare caps jsonb; policy jsonb; pd text; tid uuid; res centraldark_private.commander_tool_reservations;
declare passes integer:=0; rid uuid; args jsonb; ad text; v jsonb;
declare old_c jsonb; old_pd text; old_policy jsonb;
declare pending_id uuid; selected jsonb; current_caps jsonb;
begin
 insert into auth.sessions(id,user_id,oauth_client_id,scopes) values(ns,u,null,''),(os,u,uc,'email');
 c:=jsonb_build_object('access_boundary','native_local_machine','native_policy_digest',repeat('b',64),'confirmation_mode','persistent_native_file_v1');
 foreach tool in array array['create_directory','write_file','edit_block','move_file'] loop
  if not centraldark_private.commander_native_file_policy_valid(tool,'{}',c) then raise exception 'file policy % rejected',tool;end if;
  passes:=passes+1;
 end loop;
 foreach tool in array array['start_process','interact_with_process','set_config_value','write_pdf','kill_process','read_file','interact_with_window'] loop
  if centraldark_private.commander_native_file_policy_valid(tool,'{}',c) then raise exception 'unsupported policy widened %',tool;end if;
  passes:=passes+1;
 end loop;
 if centraldark_private.commander_native_file_policy_valid('create_directory','{}',c-'confirmation_mode') then raise exception 'legacy became continuous';end if;
 if centraldark_private.commander_native_file_policy_valid('create_directory',array['C:/'],c) then raise exception 'mismatched boundary accepted';end if;
 if centraldark_private.commander_native_file_policy_valid('create_directory','{}',c||'{"extra":true}') then raise exception 'extra policy field accepted';end if;
 passes:=passes+3;
 caps:=jsonb_build_object('runtime','tauri-rust','motor_handshake_verified',true,'tools_list_verified',true,'queue_consumer_ready',true,
 'exact_native',jsonb_build_object('protocol','centraldark-native-tools-v1','channel_verified',true,'native_session_id',ns,
 'motor_manifest_sha256','8fa1acdbe03268749937a2bff39fc7c3004ad48ac7515fdfb8193d0a5b0eba35','policies','[]'::jsonb));
 insert into public.mcp_devices(id,user_id,device_name,capabilities,status,created_at,last_seen,bound_session_id,binding_mode,allowed_tools)
 values(d,u,'synthetic',caps,'online',now(),now(),ns,'persistent',array['list_processes']);
 insert into centraldark_private.commander_device_credentials(device_id,user_id,session_id,access_digest,refresh_digest,access_expires_at)
 values(d,u,ns,repeat('c',64),repeat('d',64),now()+interval '1 hour');
 insert into centraldark_private.commander_mcp_grants(id,user_id,session_id,upstream_client_id,device_id,client_id,resource,scope,redirect_uri,code_digest,code_challenge,code_expires_at,code_used_at,access_digest,refresh_digest,access_expires_at,grant_mode)
 values(g,u,os,uc,d,client,resource,'mcp.tools','https://chatgpt.com/connector_platform_oauth_redirect',repeat('e',64),repeat('A',43),now()+interval '1 hour',now(),repeat('f',64),repeat('1',64),now()+interval '1 hour','session');
 insert into centraldark_private.commander_toolsets(id,user_id,request_session_id,upstream_client_id,device_id,client_id,resource,redirect_uri,duration,policies,tool_names,set_digest,code_digest,code_challenge,consent_expires_at,decision,decided_at,native_session_id,oauth_grant_id)
 values(g,u,os,uc,d,client,resource,'https://chatgpt.com/connector_platform_oauth_redirect','persistent','[]',array['create_directory'],repeat('2',64),repeat('e',64),repeat('A',43),now()+interval '1 hour','approved',now(),ns,g);
 foreach tool in array array['create_directory','write_file','edit_block','move_file'] loop
  tid:=gen_random_uuid();
  policy:=jsonb_build_object('tool',tool,'schema_digest',sd,'guard',guard,'authorized_roots','[]'::jsonb,'constraints',c);
  pd:=centraldark_private.commander_args_digest(policy);
  insert into centraldark_private.commander_tool_policy(tool_name,effect,guard,requires_roots,input_keys,required_keys,schema_digest,library_contract)
  values(tool,'write',guard,true,array['path'],array['path'],sd,jsonb_build_object('contract_version','C13.8','contract_ref','ServerVpss/CentralDark@'||repeat('a',40)||':fixture','recipe_ref','ServerVpss/CentralDark@'||repeat('a',40)||':fixture','mission_ref','ServerVpss/CentralDark@'||repeat('a',40)||':fixture','diagram_ref','ServerVpss/CentralDark@'||repeat('a',40)||':fixture','recipe_status','candidate','native_input_schema','{}'));
  update centraldark_private.commander_toolsets set policies=jsonb_build_array(policy||jsonb_build_object('policy_digest',pd,'requires_confirmation',true)),tool_names=array[tool] where id=g;
  update public.mcp_devices set capabilities=jsonb_set(caps,'{exact_native,policies}',jsonb_build_array(jsonb_build_object('tool',tool,'schema_digest',sd,'guard',guard,'authorized_roots','[]'::jsonb,'constraints',c-'confirmation_mode','persistent_file_mode','persistent_native_file_v1'))) where id=d;
  -- New policy can only be prepared in the existing owner-authorized flow,
  -- against the current native advertisement. Preparation alone grants nothing.
  if tool='create_directory' then
   pending_id:=gen_random_uuid();
   selected:=jsonb_build_array(jsonb_build_object('tool',tool,'authorized_roots','[]'::jsonb,'constraints',c));
   select capabilities into current_caps from public.mcp_devices where id=d;
   update public.mcp_devices set capabilities=caps where id=d;
   begin perform public.mcp_commander_toolset_prepare(u,os,uc,d,pending_id,client,resource,'https://chatgpt.com/connector_platform_oauth_redirect','persistent',repeat('3',64),repeat('A',43),selected);raise exception 'unadvertised native mode accepted';exception when insufficient_privilege then null;end;
   update public.mcp_devices set capabilities=current_caps where id=d;
   begin perform public.mcp_commander_toolset_prepare(u,os,uc,d,pending_id,client,resource,'https://chatgpt.com/connector_platform_oauth_redirect','lease',repeat('3',64),repeat('A',43),selected);raise exception 'temporary grant widened';exception when insufficient_privilege then null;end;
   v:=public.mcp_commander_toolset_prepare(u,os,uc,d,pending_id,client,resource,'https://chatgpt.com/connector_platform_oauth_redirect','persistent',repeat('3',64),repeat('A',43),selected);
   if v->>'decision' is distinct from 'pending' or exists(select 1 from centraldark_private.commander_mcp_grants where id=pending_id) or exists(select 1 from centraldark_private.commander_tool_grants where oauth_grant_id=pending_id) then raise exception 'preparation auto-granted';end if;
   passes:=passes+3;
  end if;
  insert into centraldark_private.commander_tool_grants(id,oauth_grant_id,user_id,device_id,client_id,tool_name,authorized_roots,constraints,policy_digest,owner_consent_at,native_consent_at)
  values(tid,g,u,d,client,tool,'{}',c,pd,now(),now());
  res.tool_grant_id:=tid;res.oauth_grant_id:=g;res.user_id:=u;res.device_id:=d;res.tool_name:=tool;res.policy_digest:=pd;
  if not centraldark_private.commander_native_file_authority(res) then raise exception 'positive exact authority failed %',tool;end if;
  passes:=passes+1;
  update centraldark_private.commander_tool_grants set revoked_at=now() where id=tid;
  if centraldark_private.commander_native_file_authority(res) then raise exception 'revoked grant accepted';end if;
  update centraldark_private.commander_tool_grants set revoked_at=null where id=tid;
  update centraldark_private.commander_mcp_grants set access_expires_at=now()-interval '1 second' where id=g;
  if centraldark_private.commander_native_file_authority(res) then raise exception 'expired access accepted';end if;
  update centraldark_private.commander_mcp_grants set access_expires_at=now()+interval '1 hour' where id=g;
  update centraldark_private.commander_toolsets set decision='denied',oauth_grant_id=null where id=g;
  if centraldark_private.commander_native_file_authority(res) then raise exception 'denied toolset accepted';end if;
  update centraldark_private.commander_toolsets set decision='approved',oauth_grant_id=g where id=g;
  update public.mcp_devices set capabilities=caps where id=d;
  if centraldark_private.commander_native_file_authority(res) then raise exception 'missing current native capability accepted';end if;
  update public.mcp_devices set capabilities=jsonb_set(caps,'{exact_native,policies}',jsonb_build_array(jsonb_build_object('tool',tool,'schema_digest',sd,'guard',guard,'authorized_roots','[]'::jsonb,'constraints',c-'confirmation_mode','persistent_file_mode','persistent_native_file_v1'))) where id=d;
  res.user_id:=uc;
  if centraldark_private.commander_native_file_authority(res) then raise exception 'foreign owner accepted';end if;
  res.user_id:=u;res.policy_digest:=repeat('0',64);
  if centraldark_private.commander_native_file_authority(res) then raise exception 'changed digest accepted';end if;
  res.policy_digest:=pd;
  passes:=passes+6;
  -- Exercise the actual patched decide/claim RPCs, not a fake approval.
  rid:=gen_random_uuid();args:='{"path":"C:/fixture/synthetic"}';ad:=centraldark_private.commander_args_digest(args);
  insert into centraldark_private.commander_tool_reservations(id,tool_grant_id,oauth_grant_id,user_id,device_id,tool_name,request_key,args,args_digest,policy_digest,deadline)
  values(rid,tid,g,u,d,tool,centraldark_private.commander_args_digest(to_jsonb(rid)),args,ad,pd,now()+interval '30 seconds');
  v:=public.mcp_commander_tool_preflight(repeat('c',64),rid);
  if v->'requires_confirmation' is distinct from 'true'::jsonb then raise exception 'effect classification changed';end if;
  begin perform public.mcp_commander_tool_decide(repeat('c',64),rid,ad,pd,true,false,false);raise exception 'missing native guard accepted';exception when insufficient_privilege then null;end;
  begin perform public.mcp_commander_tool_decide(repeat('c',64),rid,ad,pd,true,true,true);raise exception 'synthetic local confirmation accepted';exception when insufficient_privilege then null;end;
  v:=public.mcp_commander_tool_decide(repeat('c',64),rid,ad,pd,true,true,false);
  if v->>'decision' is distinct from 'approved' then raise exception 'persistent decision failed';end if;
  v:=public.mcp_commander_tool_claim(repeat('c',64),rid,ad,pd);
  if v->>'authorization_source' is distinct from 'persistent_scoped_grant' or v->>'tool' is distinct from tool then raise exception 'claim provenance missing';end if;
  if public.mcp_commander_tool_claim(repeat('c',64),rid,ad,pd) is not null then raise exception 'duplicate claim accepted';end if;
  if (select count(*) from public.mcp_remote_calls where id=rid)<>1 then raise exception 'duplicate call row';end if;
  passes:=passes+7;
  -- Old exact consent remains a per-effect decision, even on a new agent.
  old_c:=c-'confirmation_mode';old_policy:=jsonb_set(policy,'{constraints}',old_c);
  old_pd:=centraldark_private.commander_args_digest(old_policy);
  update centraldark_private.commander_tool_grants set constraints=old_c,policy_digest=old_pd where id=tid;
  update centraldark_private.commander_toolsets set policies=jsonb_build_array(old_policy||jsonb_build_object('policy_digest',old_pd,'requires_confirmation',true)) where id=g;
  rid:=gen_random_uuid();
  insert into centraldark_private.commander_tool_reservations(id,tool_grant_id,oauth_grant_id,user_id,device_id,tool_name,request_key,args,args_digest,policy_digest,deadline)
  values(rid,tid,g,u,d,tool,centraldark_private.commander_args_digest(to_jsonb(rid)),args,ad,old_pd,now()+interval '30 seconds');
  begin perform public.mcp_commander_tool_decide(repeat('c',64),rid,ad,old_pd,true,true,false);raise exception 'legacy grant widened';exception when insufficient_privilege then null;end;
  v:=public.mcp_commander_tool_decide(repeat('c',64),rid,ad,old_pd,true,true,true);
  if v->>'decision' is distinct from 'approved' then raise exception 'legacy decision regressed';end if;
  passes:=passes+2;
 end loop;
 if passes<>81 then raise exception 'unexpected test count %',passes;end if;
 raise warning 'NATIVE_FILE_SQL_AUTHORITY_AND_RPC_PASS % cases',passes;
end $test$;
