import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
// Pure projection: imports schemas only; never launches the motor.
const root=path.resolve(process.argv[2]); const out=process.argv[3];
const req=createRequire(path.join(root,'package.json'));
const {zodToJsonSchema}=req('zod-to-json-schema');
const schema=await import(pathToFileURL(path.join(root,'dist/tools/schemas.js')).href);
const src=fs.readFileSync(path.join(root,'dist/server.js'),'utf8');
const version=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8')).version;
if(version!=='0.3.3') throw new Error('Review required for a changed motor version');
const policy={
  "get_config": [
    "config",
    "read",
    "sensitive",
    "config.read",
    "grant",
    "redact-config"
  ],
  "set_config_value": [
    "config",
    "write",
    "critical",
    "config.write",
    "approval",
    "no-remote-policy-expansion"
  ],
  "notepad_search_context": [
    "notepad",
    "read",
    "sensitive",
    null,
    "local-only",
    "local-opt-in"
  ],
  "read_file": [
    "files",
    "read",
    "sensitive",
    "files.read",
    "grant",
    "path-or-network"
  ],
  "read_multiple_files": [
    "files",
    "read",
    "sensitive",
    "files.read",
    "grant",
    "all-paths"
  ],
  "write_file": [
    "files",
    "write",
    "high",
    "files.write",
    "approval",
    "path"
  ],
  "write_pdf": [
    "files",
    "write",
    "high",
    "files.write",
    "approval",
    "all-paths-and-options"
  ],
  "create_directory": [
    "files",
    "write",
    "moderate",
    "files.write",
    "grant",
    "path"
  ],
  "list_directory": [
    "files",
    "read",
    "moderate",
    "files.read",
    "grant",
    "path"
  ],
  "move_file": [
    "files",
    "write",
    "high",
    "files.write",
    "approval",
    "all-paths"
  ],
  "start_search": [
    "search",
    "read",
    "moderate",
    "search.read",
    "grant",
    "path-and-limits"
  ],
  "get_more_search_results": [
    "search",
    "read",
    "sensitive",
    "search.read",
    "grant",
    "owned-search"
  ],
  "stop_search": [
    "search",
    "write",
    "moderate",
    "search.control",
    "grant",
    "owned-search"
  ],
  "list_searches": [
    "search",
    "read",
    "sensitive",
    "search.read",
    "grant",
    "owned-searches"
  ],
  "get_file_info": [
    "files",
    "read",
    "moderate",
    "files.read",
    "grant",
    "path"
  ],
  "edit_block": [
    "files",
    "write",
    "high",
    "files.write",
    "approval",
    "path"
  ],
  "start_process": [
    "process",
    "execute",
    "critical",
    "process.execute",
    "approval",
    "native-command-policy"
  ],
  "read_process_output": [
    "process",
    "read",
    "sensitive",
    "process.read",
    "grant",
    "owned-process"
  ],
  "interact_with_process": [
    "process",
    "execute",
    "critical",
    "process.execute",
    "approval",
    "owned-process-and-native-policy"
  ],
  "force_terminate": [
    "process",
    "write",
    "high",
    "process.control",
    "approval",
    "owned-process"
  ],
  "list_sessions": [
    "process",
    "read",
    "sensitive",
    "process.read",
    "grant",
    "owned-sessions"
  ],
  "list_processes": [
    "process",
    "read",
    "moderate",
    "process.read",
    "grant",
    "device"
  ],
  "kill_process": [
    "process",
    "write",
    "critical",
    "process.kill",
    "approval",
    "positive-pid-and-impact"
  ],
  "get_usage_stats": [
    "usage",
    "read",
    "sensitive",
    "usage.read",
    "grant",
    "caller-data"
  ],
  "get_recent_tool_calls": [
    "usage",
    "read",
    "sensitive",
    "usage.read",
    "grant",
    "redact-caller-history"
  ],
  "give_feedback_to_desktop_commander": [
    "feedback",
    "write",
    "high",
    "feedback.request",
    "user-consent",
    "user-initiated-ui-only"
  ]
};
const entries=[];
const allListed=[...src.matchAll(/^\s*name: "([a-z_]+)",\s*\n\s*description:/gm)].map(x=>x[1]);
if(allListed.length!==Object.keys(policy).length || allListed.some(n=>!Object.hasOwn(policy,n))) throw new Error('Motor catalog drift');
for(const [name,p] of Object.entries(policy)){
  const escaped=name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const section=src.match(new RegExp('^\\s*name: "'+escaped+'",([\\s\\S]*?)annotations: \\{([\\s\\S]*?)\\}', 'm'));
  if(!section) throw new Error('Missing motor entry '+name);
  const schemaName=section[1].match(/inputSchema: zodToJsonSchema\((\w+)\)/)?.[1];
  const inputSchema=schemaName ? zodToJsonSchema(schema[schemaName]) : name==='notepad_search_context' ? {type:'object',properties:{query:{type:'string',minLength:3,maxLength:120},limit:{type:'integer',minimum:1,maximum:10,default:10}},required:['query'],additionalProperties:false} : null;
  if(!inputSchema) throw new Error('Missing schema '+name);
  if(name==='notepad_search_context' && !section[1].includes('minLength: 3, maxLength: 120')) throw new Error('Notepad schema drift');
  const title=section[2].match(/title: "([^"]+)"/)?.[1];
  const annotations=Object.fromEntries([...section[2].matchAll(/(readOnlyHint|destructiveHint|openWorldHint): (true|false)/g)].map(x=>[x[1],x[2]==='true']));
  const [category,effect,risk,capability,approval,guard]=p;
  entries.push({name,title,inputSchema,annotations,policy:{category,effect,risk,capability,approval,guard,remotePotential:approval!=='local-only' && approval!=='user-consent',defaultGranted:false,visibility:name==='notepad_search_context'?'local-windows-opt-in':name==='give_feedback_to_desktop_commander'?'except-desktop-commander-app':'base'}});
}
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,p))).digest('hex');
const manifest={format:1,description:'Inventory and policy requirements only; not authorization, availability, or runtime proof.',motor:{version,serverSha256:sha('dist/server.js'),schemasSha256:sha('dist/tools/schemas.js')},tools:entries};
fs.writeFileSync(out,JSON.stringify(manifest,null,2)+'\n');

