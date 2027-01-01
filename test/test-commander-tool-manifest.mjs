import assert from 'node:assert/strict';
import fs from 'node:fs';
const webBytes=fs.readFileSync(new URL('../web/src/lib/commander-tool-manifest.json',import.meta.url));
const sourceBytes=fs.readFileSync(new URL('../src/commander-tool-manifest.json',import.meta.url));
assert.deepEqual(webBytes,sourceBytes,'Web and backend manifests must be byte-identical');
const manifest=JSON.parse(webBytes.toString('utf8'));
const names=Object.keys({"get_config":["config","read","sensitive","config.read","grant","redact-config"],"set_config_value":["config","write","critical","config.write","approval","no-remote-policy-expansion"],"notepad_search_context":["notepad","read","sensitive",null,"local-only","local-opt-in"],"read_file":["files","read","sensitive","files.read","grant","path-or-network"],"read_multiple_files":["files","read","sensitive","files.read","grant","all-paths"],"write_file":["files","write","high","files.write","approval","path"],"write_pdf":["files","write","high","files.write","approval","all-paths-and-options"],"create_directory":["files","write","moderate","files.write","grant","path"],"list_directory":["files","read","moderate","files.read","grant","path"],"move_file":["files","write","high","files.write","approval","all-paths"],"start_search":["search","read","moderate","search.read","grant","path-and-limits"],"get_more_search_results":["search","read","sensitive","search.read","grant","owned-search"],"stop_search":["search","write","moderate","search.control","grant","owned-search"],"list_searches":["search","read","sensitive","search.read","grant","owned-searches"],"get_file_info":["files","read","moderate","files.read","grant","path"],"edit_block":["files","write","high","files.write","approval","path"],"start_process":["process","execute","critical","process.execute","approval","native-command-policy"],"read_process_output":["process","read","sensitive","process.read","grant","owned-process"],"interact_with_process":["process","execute","critical","process.execute","approval","owned-process-and-native-policy"],"force_terminate":["process","write","high","process.control","approval","owned-process"],"list_sessions":["process","read","sensitive","process.read","grant","owned-sessions"],"list_monitors":["visual","read","moderate","visual.monitors.read","grant","device-monitor-read"],"list_windows":["visual","read","moderate","visual.windows.read","grant","device-window-list"],"get_window_state":["visual","read","sensitive","visual.window.state.read","grant","window-token-state"],"capture_window":["visual","read","sensitive","visual.window.capture","grant","window-token-capture"],"set_halo_state":["visual","write","moderate","visual.halo.state","approval","window-token-halo-lease"],"move_agent_cursor":["visual","write","moderate","visual.cursor.move","approval","window-token-virtual-cursor"],"interact_with_window":["visual","write","high","visual.window.interact","approval","window-token-snapshot-effect"],"list_processes":["process","read","moderate","process.read","grant","device"],"kill_process":["process","write","critical","process.kill","approval","positive-pid-and-impact"],"get_usage_stats":["usage","read","sensitive","usage.read","grant","caller-data"],"get_recent_tool_calls":["usage","read","sensitive","usage.read","grant","redact-caller-history"],"give_feedback_to_desktop_commander":["feedback","write","high","feedback.request","user-consent","user-initiated-ui-only"]});
const tools=manifest.tools;
assert.equal(tools.length,33);
assert.deepEqual(tools.map(t=>t.name),names);
assert.equal(new Set(tools.map(t=>t.name)).size,33);
assert.equal(tools.filter(t=>t.policy.visibility!=='local-windows-opt-in').length,32);
assert.equal(tools.filter(t=>t.policy.remotePotential).length,31);
assert.equal(tools.filter(t=>t.policy.remotePotential && t.policy.visibility!=='native-managed-only').length,24);
assert.deepEqual(tools.filter(t=>!t.policy.remotePotential).map(t=>t.name),['notepad_search_context','give_feedback_to_desktop_commander']);
assert.ok(tools.every(t=>t.policy.defaultGranted===false && t.inputSchema.type==='object' && t.title));
const byName=Object.fromEntries(tools.map(t=>[t.name,t]));
assert.equal(byName.notepad_search_context.policy.approval,'local-only');
assert.equal(byName.notepad_search_context.policy.remotePotential,false);
assert.equal(byName.notepad_search_context.inputSchema.properties.query.minLength,3);
assert.equal(byName.notepad_search_context.inputSchema.properties.query.maxLength,120);
assert.equal(byName.notepad_search_context.inputSchema.properties.limit.maximum,10);
assert.equal(byName.give_feedback_to_desktop_commander.policy.approval,'user-consent');
assert.equal(byName.give_feedback_to_desktop_commander.policy.remotePotential,false);
for(const n of ['start_process','interact_with_process','kill_process','force_terminate','set_config_value','write_file','write_pdf','edit_block','move_file']){
  assert.equal(byName[n].policy.approval,'approval',n);
}
const visual = {
  list_monitors: ['read','grant','device-monitor-read',[]],
  list_windows: ['read','grant','device-window-list',['display_id']],
  get_window_state: ['read','grant','window-token-state',['window_token']],
  capture_window: ['read','grant','window-token-capture',['window_token']],
  set_halo_state: ['write','approval','window-token-halo-lease',['window_token','state']],
  move_agent_cursor: ['write','approval','window-token-virtual-cursor',['window_token','x','y']],
  interact_with_window: ['write','approval','window-token-snapshot-effect',['window_token','element_index','snapshot_id','action']],
};
assert.deepEqual(tools.filter(t=>t.policy.visibility==='native-managed-only').map(t=>t.name),Object.keys(visual));
for(const [name,[effect,approval,guard,required]] of Object.entries(visual)){
  const tool=byName[name];
  assert.equal(tool.policy.category,'visual',name);
  assert.equal(tool.policy.effect,effect,name);
  assert.equal(tool.policy.approval,approval,name);
  assert.equal(tool.policy.guard,guard,name);
  assert.equal(tool.policy.remotePotential,true,name);
  assert.equal(tool.policy.defaultGranted,false,name);
  assert.deepEqual(tool.inputSchema.required??[],required,name);
}
assert.equal(byName.set_config_value.policy.guard,'no-remote-policy-expansion');
assert.equal(byName.read_file.policy.guard,'path-or-network');
assert.equal(byName.read_process_output.policy.guard,'owned-process');
assert.equal(byName.get_more_search_results.policy.guard,'owned-search');
assert.equal(byName.list_processes.policy.defaultGranted,false);
assert.deepEqual(byName.start_process.inputSchema.required,['command','timeout_ms']);
assert.deepEqual(byName.read_file.inputSchema.required,['path']);
assert.deepEqual(byName.move_file.inputSchema.required,['source','destination']);
assert.ok(manifest.motor.serverSha256.match(/^[0-9a-f]{64}$/));
assert.ok(manifest.motor.schemasSha256.match(/^[0-9a-f]{64}$/));
console.log('PASS: 33 static definitions / 32 excluding local opt-in / 31 remote candidates (24 prior + 7 native-managed-only); all grants false; local-only and consent controls explicit; representative exact schemas.');
