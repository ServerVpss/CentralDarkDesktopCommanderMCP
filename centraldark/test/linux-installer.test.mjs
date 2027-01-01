import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const installer = readFileSync(new URL("../../scripts/remote/install-centraldark-linux.sh", import.meta.url), "utf8");
const packager = readFileSync(new URL("../../scripts/remote/build-centraldark-linux-release.sh", import.meta.url), "utf8");

test("installer fails closed until an immutable release and trusted public key are rendered", () => {
  assert.match(installer, /@CENTRALDARK_RELEASE_VERSION@/);
  assert.match(installer, /@CENTRALDARK_RELEASE_BASE@/);
  assert.match(installer, /@CENTRALDARK_TRUSTED_PUBLIC_KEY_B64@/);
  assert.match(installer, /Instalador sem versão, origem e chave confiável/);
  assert.doesNotMatch(installer, /0\.3\.8-alpha\.0/);
});

test("default one-line targets the current user; root and system unit need explicit modes", () => {
  assert.match(installer, /MODE=user/);
  assert.match(installer, /--root\) MODE=root/);
  assert.match(installer, /--user-systemd\) MODE=user-systemd/);
  assert.match(installer, /remote --enroll/);
  assert.match(installer, /remote --resume/);
  assert.match(installer, /binding_mode==="persistent"/);
  assert.match(installer, /RestartPreventExitStatus=78/);
  assert.doesNotMatch(installer, /rm -rf "\$DEST"/);
});

test("manifest signature is validated before the bundle checksum and install", () => {
  const signatureCheck = installer.indexOf("openssl dgst -sha256 -verify");
  const checksumCheck = installer.indexOf("sha256sum --check");
  const extraction = installer.indexOf("tar -xzf");
  assert.ok(signatureCheck >= 0 && checksumCheck > signatureCheck && extraction > checksumCheck);
});

test("packager requires externally supplied matching PEM keys and signs a pinned release", () => {
  assert.match(packager, /--version/);
  assert.match(packager, /--signing-key/);
  assert.match(packager, /--trusted-public-key/);
  assert.match(packager, /cmp -s/);
  assert.match(packager, /openssl dgst -sha256 -sign/);
  assert.match(packager, /Motor manifest SHA-256/);
  assert.doesNotMatch(packager, /genpkey|genrsa/);
});

test("same-version staging retains the prior install until the new service is active", () => {
  assert.match(installer, /\.\$\{VERSION\}\.stage/);
  assert.match(installer, /previous-install/);
  assert.match(installer, /instalação e unidade anteriores foram restauradas/);
});

import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, symlinkSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { spawnSync } from "node:child_process";

const quote=x=>"'"+x.replaceAll("'","'\\''")+"'";
const runCommand=(file,args,options={})=>spawnSync(file,args,{encoding:"utf8",timeout:30000,...options});
const canRun=process.platform==="linux"&&runCommand("sh",["-c","command -v script && command -v openssl && command -v tar && command -v sha256sum"]).status===0;
function menuFixture(t,withoutPython=false){
  const root=mkdtempSync(join(tmpdir(),"centraldark installer menu "));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const bin=join(root,"bin"),home=join(root,"home"),data=join(root,"data"),stateHome=join(root,"state"),config=join(root,"config"),releases=join(root,"releases");
  for(const dir of [bin,home,data,stateHome,config,releases])mkdirSync(dir,{recursive:true});
  const base=join(data,"centraldark","desktop-commander"),state=join(stateHome,"centraldark","desktop-commander-device.json"),unit=join(config,"systemd","user","centraldark-device-agent.service");
  const log=join(root,"actions.log"),service=join(root,"service"),script=join(root,"install.sh");
  writeFileSync(log,"");writeFileSync(service,"inactive");
  const env={...process.env,HOME:home,XDG_DATA_HOME:data,XDG_STATE_HOME:stateHome,XDG_CONFIG_HOME:config,PATH:bin+":"+process.env.PATH,
    TERM:"xterm",CD_TEST_LOG:log,CD_TEST_SERVICE:service,CD_TEST_RELEASES:releases,CD_TEST_AGENT_ACTIVE:"0",CD_TEST_LOCKED:"0",CD_TEST_RACE:"0"};
  delete env.NO_COLOR;
  function executable(name,body){const p=join(bin,name);writeFileSync(p,"#!/usr/bin/env bash\nset -eu\n"+body+"\n",{mode:0o755});return p}
  const node=executable("node","exec "+quote(process.execPath)+' "$@"');
  executable("id",`case "$1" in -u) echo "\${CD_TEST_UID:-1001}";; -un|-gn) echo fixture;; *) exit 1;; esac`);
  executable("systemctl",`if [[ " $* " == *" is-active "* ]]; then v="$(cat "$CD_TEST_SERVICE")"; [[ " $* " == *" --quiet "* ]] || echo "$v"; [[ "$v" == active ]] && exit 0 || exit 3; fi
if [[ " $* " == *" show-environment "* ]]; then exit 0; fi
if [[ " $* " == *" show "* && " $* " == *" --property=MainPID "* ]]; then echo 12345; exit 0; fi
echo "systemctl $*" >> "$CD_TEST_LOG"
case " $* " in *" stop "*) echo inactive > "$CD_TEST_SERVICE";; *" start "*|*" enable "*) echo active > "$CD_TEST_SERVICE";; *" daemon-reload "*) :;; *) exit 90;; esac`);
  executable("ps",`[[ "$*" == "-o uid= -p 77777" ]] || exit 1; echo "1001"`);
  executable("getent",`[[ "$1" == passwd && ( "$2" == fixture || "$2" == 1001 ) ]] || exit 2; printf 'fixture:x:1001:1001::%s:/bin/bash\n' "$HOME"`);
  executable("runuser",`[[ "$1" == -u && "$2" == fixture && "$3" == -- ]] || exit 91
cat >/dev/null
printf 'runuser %s\n' "$*" >> "$CD_TEST_LOG"
printf 'verificação de fixture sem efeito\n'`);
  executable("pgrep",`if [[ "$1" == -f ]]; then [[ "\${CD_TEST_GLOBAL_ACTIVE:-0}" == 1 ]] && { echo 77777; exit 0; }; exit 1; fi
if [[ "$CD_TEST_AGENT_ACTIVE" == 1 || ( "$CD_TEST_RACE" == 1 && -n "$(grep -x npm "$CD_TEST_LOG" || true)" ) ]]; then echo 77777; exit 0; fi; exit 1`);
  executable("curl",`url=""; out=""
while (($#)); do case "$1" in https://*) url="$1";; -o) shift; out="$1";; esac; shift; done
[[ "$url" == https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/releases/download/v* && -n "$out" ]] || exit 91
echo "curl" >> "$CD_TEST_LOG"; cp "$CD_TEST_RELEASES/\${url##*/}" "$out"`);
  executable("npm",`echo npm >> "$CD_TEST_LOG"`);
  if(withoutPython)executable("python3","exit 127");
  const privateKey=join(root,"test-private.pem"),publicKey=join(root,"test-public.pem");
  assert.equal(runCommand("openssl",["genpkey","-algorithm","RSA","-pkeyopt","rsa_keygen_bits:2048","-out",privateKey]).status,0);
  assert.equal(runCommand("openssl",["pkey","-in",privateKey,"-pubout","-out",publicKey]).status,0);
  const publicB64=readFileSync(publicKey).toString("base64");
  function render(version){writeFileSync(script,installer.replace("@CENTRALDARK_RELEASE_VERSION@",version).replace("@CENTRALDARK_RELEASE_BASE@","https://github.com/ServerVpss/CentralDarkDesktopCommanderMCP/releases/download/v"+version).replace("@CENTRALDARK_TRUSTED_PUBLIC_KEY_B64@",publicB64));}
  function bundle(version){
    const src=join(root,"bundle-"+version,"centraldark-device");
    mkdirSync(join(src,"centraldark"),{recursive:true});mkdirSync(join(src,"dist"));
    writeFileSync(join(src,"centraldark","cli.mjs"),`import {appendFileSync,writeFileSync,mkdirSync,existsSync,readSync} from "node:fs";
import {dirname} from "node:path";
const action=process.argv[3];appendFileSync(process.env.CD_TEST_LOG,"cli "+action+"\\n");
if(action==="--continuous-access"||action==="--continuous-disable"){
  if(!process.stdin.isTTY)process.exit(91);
  const b=Buffer.alloc(1);let answer="";
  while(readSync(0,b,0,1,null)===1&&b[0]!==10){if(b[0]!==13)answer+=b.toString();}
  if(answer==="SIM")appendFileSync(process.env.CD_TEST_LOG,"consent fixture\\n");else process.exit(3);
}
if(action==="--enroll"){const file=process.env.CENTRALDARK_DEVICE_SESSION_FILE;if(existsSync(file))process.exit(92);mkdirSync(dirname(file),{recursive:true});writeFileSync(file,JSON.stringify({binding_mode:"persistent"}),{mode:0o600});}`);
    writeFileSync(join(src,"centraldark","linux-continuous-scope.mjs"),"// synthetic scope fixture\n");
    writeFileSync(join(src,"centraldark","device-session.mjs"),`import {existsSync,readFileSync} from "node:fs";
export function fileStorage(file){return {load:()=>existsSync(file)?JSON.parse(readFileSync(file,"utf8")):null,
acquire:async()=>{if(process.env.CD_TEST_LOCKED==="1")throw Error("fixture locked");return async()=>{};}}}`);
    writeFileSync(join(src,"dist","commander-tool-manifest.json"),"{}\n");
    const archive="centraldark-linux-device-"+version+".tar.gz";
    assert.equal(runCommand("tar",["-czf",join(releases,archive),"-C",dirname(src),"centraldark-device"]).status,0);
    const checksum=runCommand("sha256sum",[archive],{cwd:releases});assert.equal(checksum.status,0);
    writeFileSync(join(releases,archive+".sha256"),checksum.stdout);
    assert.equal(runCommand("openssl",["dgst","-sha256","-sign",privateKey,"-out",join(releases,archive+".sha256.sig"),join(releases,archive+".sha256")]).status,0);
  }
  function run(args=[],extra={}){return runCommand("bash",[script,"--node",node,...args],{env:{...env,...extra},cwd:home,input:""})}
  function pty(args=[],choice="",pipe=false,extra={}){
    const argumentString=["--node",node,...args].map(quote).join(" ");
    const stty=extra.CD_TEST_TTY_SIZE==="wide"?"stty rows 40 cols 100; ":extra.CD_TEST_TTY_SIZE==="narrow"?"stty rows 14 cols 40; ":"";
    const cmd=stty+(pipe?"cat "+quote(script)+" | bash -s -- "+argumentString:"bash "+quote(script)+" "+argumentString);
    if(extra.CD_TEST_TTY_SIZE){
      // Real PTY: wait for the visible menu, then send exact bytes; stdin EOF
      // must not be confused with a user's lone Esc or q.
      const driver=`import os,pty,termios,fcntl,struct,select,time,signal,sys
cmd,cols,rows=sys.argv[1:]; keys=sys.stdin.buffer.read()
pid,fd=pty.fork()
if pid==0: os.execl("/bin/bash","bash","-c",cmd)
fcntl.ioctl(fd,termios.TIOCSWINSZ,struct.pack("HHHH",int(rows),int(cols),0,0))
out=b"";sent=False;resized=False;end=time.monotonic()+8
try:
  while time.monotonic()<end:
    if select.select([fd],[],[],.05)[0]:
      try: chunk=os.read(fd,65536)
      except OSError: break
      if not chunk: break
      out+=chunk
      if os.environ.get("CD_TEST_RESIZE")=="1" and not resized and b"\\x1b[?1049h" in out:
        fcntl.ioctl(fd,termios.TIOCSWINSZ,struct.pack("HHHH",14,40,0,0));resized=True
      ready=(b"Escolha uma op" in out) if os.environ.get("CD_TEST_RESIZE")=="1" else (b"\\x1b[?1049h" in out or b"Escolha uma op" in out)
      if not sent and ready:
        os.write(fd,keys);sent=True
    if len(out)>250000: raise RuntimeError("fixture output cap")
  else: raise RuntimeError("fixture timeout")
  _,status=os.waitpid(pid,0)
  sys.stdout.buffer.write(out)
  code=os.waitstatus_to_exitcode(status);sys.exit(code if code>=0 else 128-code)
except BaseException as err:
  if isinstance(err,SystemExit): raise
  try: os.killpg(pid,signal.SIGTERM)
  except ProcessLookupError: pass
  try: os.waitpid(pid,0)
  except ChildProcessError: pass
  sys.stdout.buffer.write(out[-2000:])
  print(str(err),file=sys.stderr);sys.exit(99)
finally: os.close(fd)
`;
      const dim=extra.CD_TEST_TTY_SIZE==="wide"?["100","40"]:["40","14"];
      return runCommand(pythonPath,["-c",driver,cmd,...dim],{env:{...env,...extra},cwd:home,input:choice});
    }
    return runCommand("script",["-qefc",cmd,"/dev/null"],{env:{...env,...extra},cwd:home,input:choice});
  }
  const actions=()=>readFileSync(log,"utf8"),clear=()=>writeFileSync(log,"");
  return {root,base,state,unit,script,releases,service,env,render,bundle,run,pty,actions,clear};
}

test("unrendered help is readable from file and stdin; operations still fail closed", {skip:!canRun}, t=>{
  const f=menuFixture(t);writeFileSync(f.script,installer);
  const direct=f.run(["--help"]);assert.equal(direct.status,0);assert.match(direct.stdout,/--resume/);
  const piped=runCommand("bash",["-s","--","--help"],{input:installer,env:f.env});assert.equal(piped.status,0);assert.match(piped.stdout,/CentralDark Desktop Commander MCP/);
  const blocked=f.run();assert.equal(blocked.status,1);assert.match(blocked.stderr,/Instalador sem versão/);assert.equal(f.actions(),"");
});

test("signed clean install, native PTY menu, pipe/no-color/noninteractive and explicit update preserve session", {skip:!canRun}, t=>{
  const f=menuFixture(t);f.render("1.2.3");f.bundle("1.2.3");
  let r=f.run();assert.equal(r.status,1);assert.equal(f.actions(),"");assert.ok(!existsSync(f.state));
  r=f.pty([],"\n");assert.equal(r.status,0,r.stdout+r.stderr);assert.match(r.stdout,/Agente ativo/);
  assert.ok(existsSync(f.state)&&existsSync(f.unit));const saved=readFileSync(f.state);
  const userUnit=readFileSync(f.unit,"utf8");
  assert.equal((userUnit.match(/^NoNewPrivileges=true$/gm)||[]).length,1);
  assert.doesNotMatch(userUnit,/^(?:User|Group)=/m);
  assert.match(f.actions(),/cli --enroll/);assert.equal((f.actions().match(/^curl$/gm)||[]).length,3);f.clear();
  r=f.pty([],"0\n");assert.equal(r.status,0,r.stdout+r.stderr);assert.match(r.stdout,/CENTRALDARK  \/  DESKTOP COMMANDER MCP/);assert.match(r.stdout,/\x1b\[38;5;220m/);
  assert.match(r.stdout,/SALVO/);assert.match(r.stdout,/Agente: ATIVO/);
  r=f.pty([],"0\n",true,{NO_COLOR:"1"});assert.equal(r.status,0,r.stdout+r.stderr);assert.match(r.stdout,/Escolha uma opção/);assert.doesNotMatch(r.stdout,/\x1b\[38;5;220m/);
  r=f.run();assert.equal(r.status,0);assert.match(r.stdout,/Terminal não interativo/);assert.equal(f.actions(),"");assert.deepEqual(readFileSync(f.state),saved);
  r=f.run(["--enroll"]);assert.equal(r.status,1);assert.match(r.stderr,/sessão local/);assert.equal(f.actions(),"");
  r=f.run(["--resume"]);assert.equal(r.status,0);assert.match(r.stdout,/já ativo/);assert.equal(f.actions(),"");
  r=f.run(["--update"]);assert.equal(r.status,0);assert.match(r.stdout,/já instalada/);assert.equal(f.actions(),"");
  r=f.run(["--check"]);assert.equal(r.status,0);assert.equal(f.actions(),"cli --check\n");f.clear();
  r=f.run(["--node","../bin/node","--check"]);assert.equal(r.status,0,r.stdout+r.stderr);assert.equal(f.actions(),"cli --check\n");f.clear();
  assert.match(readFileSync(f.unit,"utf8"),/ExecStart="[^"]+ [^"]*" "[^"]+ [^"]*\/centraldark\/cli\.mjs" remote --resume/);
  writeFileSync(f.service,"inactive");r=f.run(["--resume"],{CD_TEST_AGENT_ACTIVE:"1"});assert.equal(r.status,1);assert.match(r.stderr,/Outro agente CentralDark/);assert.equal(f.actions(),"");
  r=f.run(["--resume"],{CD_TEST_LOCKED:"1"});assert.equal(r.status,1);assert.match(r.stderr,/Escritor da sessão/);assert.equal(f.actions(),"");
  r=f.run(["--resume"]);assert.equal(r.status,0);assert.match(f.actions(),/systemctl --user start/);assert.deepEqual(readFileSync(f.state),saved);f.clear();
  f.render("1.2.4");f.bundle("1.2.4");
  r=f.run();assert.equal(r.status,0);assert.match(r.stdout,/1\.2\.3/);assert.equal(f.actions(),"");
  const sig=join(f.releases,"centraldark-linux-device-1.2.4.tar.gz.sha256.sig"),validSig=readFileSync(sig);writeFileSync(sig,"invalid");
  r=f.run(["--update"]);assert.equal(r.status,1);assert.match(r.stderr,/Assinatura do manifesto/);assert.doesNotMatch(f.actions(),/systemctl --user stop|^npm$/m);assert.deepEqual(readFileSync(f.state),saved);writeFileSync(sig,validSig);f.clear();
  r=f.run(["--update"],{CD_TEST_RACE:"1"});assert.equal(r.status,1);assert.match(r.stderr,/Outro processo|Outro agente/);assert.doesNotMatch(f.actions(),/systemctl --user stop/);assert.deepEqual(readFileSync(f.state),saved);f.clear();
  r=f.run(["--update"]);assert.equal(r.status,0,r.stdout+r.stderr);assert.match(f.actions(),/systemctl --user stop/);assert.doesNotMatch(f.actions(),/cli --enroll/);assert.deepEqual(readFileSync(f.state),saved);
  assert.ok(existsSync(join(f.base,"1.2.3"))&&existsSync(join(f.base,"1.2.4")));
  const updatedUnit=readFileSync(f.unit,"utf8");
  assert.equal((updatedUnit.match(/^NoNewPrivileges=true$/gm)||[]).length,1);
  assert.doesNotMatch(updatedUnit,/^(?:User|Group)=/m);
});

test("active candidate without stable unit and legacy session stop before download", {skip:!canRun},t=>{
  const f=menuFixture(t);f.render("1.2.3");mkdirSync(dirname(f.state),{recursive:true});
  writeFileSync(f.state,'{"binding_mode":"persistent"}',{mode:0o600});const observed=readFileSync(f.state);
  const r=f.pty([],"\n",false,{CD_TEST_AGENT_ACTIVE:"1"});
  assert.equal(r.status,1,r.stdout+r.stderr);assert.match(r.stdout,/Outro agente CentralDark/);assert.equal(f.actions(),"");assert.deepEqual(readFileSync(f.state),observed);
  const legacy=join(f.root,"home",".centraldark");mkdirSync(legacy);writeFileSync(join(legacy,"desktop-commander-device.json"),"fixture",{mode:0o600});
  const denied=f.pty([],"\n");assert.equal(denied.status,1);assert.match(denied.stdout,/Sessão CentralDark anterior/);assert.equal(f.actions(),"");assert.deepEqual(readFileSync(f.state),observed);
});

test("real candidate process pattern recognizes relative and absolute paths, not RDC or check", {skip:!canRun},()=>{
  const pattern=installer.match(/pgrep -u "\$RUN_USER" -f '([^']+)'/)[1];
  for(const line of ["node centraldark/cli.mjs remote --resume","node ./centraldark/cli.mjs remote --resume","/usr/bin/node /tmp/candidate/centraldark/cli.mjs remote --resume","node /tmp/path with spaces/centraldark/cli.mjs remote","node centraldark/cli.mjs remote --enroll"]){
    assert.equal(runCommand("grep",["-Eq",pattern],{input:line+"\n"}).status,0,line);
  }
  for(const line of ["node /opt/rdc/node_modules/@wonderwhy-er/desktop-commander/dist/index.js","node centraldark/cli.mjs remote --check","node other/cli.mjs remote --resume"]){
    assert.equal(runCommand("grep",["-Eq",pattern],{input:line+"\n"}).status,1,line);
  }
});

test("configured owner path is absolute and rejects a child symlink escape before mutation", {skip:!canRun},t=>{
  const f=menuFixture(t);f.render("1.2.3");
  const relative=f.run(["--status"],{XDG_DATA_HOME:"relative/data"});assert.equal(relative.status,1);assert.match(relative.stderr,/Caminho local inválido/);
  const sibling=join(f.root,"outside");mkdirSync(sibling);
  symlinkSync(sibling,join(f.root,"data","centraldark"));
  const escaped=f.run(["--status"]);assert.equal(escaped.status,1);assert.match(escaped.stderr,/Caminho local inválido/);
  assert.equal(f.actions(),"");assert.deepEqual(readdirSync(sibling),[]);
});

test("root default selector is explicit, no-tty and cancellation never start or download", {skip:!canRun},t=>{
  const f=menuFixture(t);f.render("1.2.3");
  let r=f.run([],{CD_TEST_UID:"0"});assert.equal(r.status,2,r.stdout+r.stderr);assert.match(r.stderr,/Terminal root não interativo/);
  r=f.pty([],"0\n",false,{CD_TEST_UID:"0"});assert.equal(r.status,0,r.stdout+r.stderr);assert.match(r.stdout,/escolher usuário/);assert.match(r.stdout,/Administrador \(root\)/);
  r=f.pty([],"2\nnão\n",false,{CD_TEST_UID:"0"});assert.equal(r.status,0,r.stdout+r.stderr);assert.match(r.stdout,/Confirme root/);
  r=f.run(["--user"],{CD_TEST_UID:"0"});assert.equal(r.status,2);assert.match(r.stderr,/sem sudo/);
  assert.equal(f.actions(),"");assert.ok(!existsSync(f.state));
});
test("root active other user preserves binding, offers read-only status/check and no root install", {skip:!canRun},t=>{
  const f=menuFixture(t);f.render("1.2.3");
  const state=join(f.env.HOME,".local","state","centraldark","desktop-commander-device.json");
  mkdirSync(dirname(state),{recursive:true});writeFileSync(state,"fixture state",{mode:0o600});
  const extra={CD_TEST_UID:"0",CD_TEST_GLOBAL_ACTIVE:"1"};
  let r=f.pty([],"0\n",false,extra);assert.equal(r.status,0,r.stdout+r.stderr);
  assert.match(r.stdout,/execução · usuário fixture/);assert.match(r.stdout,/Vínculo salvo/);
  assert.match(r.stdout,/transição autorizada/);assert.doesNotMatch(r.stdout,/Administrador \(root\)/);
  r=f.pty([],"1\n",false,extra);assert.equal(r.status,0,r.stdout+r.stderr);assert.match(f.actions(),/runuser -u fixture -- .*\/bin\/bash -s -- --user .*--status/);
  f.clear();r=f.pty([],"2\n",false,extra);assert.equal(r.status,0,(r.stdout+r.stderr).slice(-2000));assert.match(f.actions(),/runuser -u fixture -- .*--check/);
  assert.doesNotMatch(f.actions(),/curl|npm|systemctl|--enroll|--resume/);assert.equal(readFileSync(state,"utf8"),"fixture state");
});
test("root clean selected nonroot passes downloaded bytes without shell interpolation", {skip:!canRun},t=>{
  const f=menuFixture(t);f.render("1.2.3");const extra={CD_TEST_UID:"0"};
  let r=f.pty([],"1\nfixture\n",false,extra);assert.equal(r.status,0,r.stdout+r.stderr);assert.match(f.actions(),/runuser -u fixture -- .*\/bin\/bash -s -- --user/);
  f.clear();r=f.pty([],"1\nfixture;id\n",false,extra);assert.equal(r.status,2,r.stdout+r.stderr);assert.match(r.stdout,/Nome de usuário inválido/);assert.equal(f.actions(),"");
  r=f.pty([],"1\nfixture\n",true,extra);assert.equal(r.status,2,r.stdout+r.stderr);assert.match(r.stdout,/salve o instalador em arquivo/);assert.equal(f.actions(),"");
});

test("root clean explicitly confirmed mode reuses signed install under root identity", {skip:!canRun},t=>{
  const f=menuFixture(t);f.render("1.2.3");f.bundle("1.2.3");
  // Relocate only the fixture's three root paths. Never touch /opt, /var/lib or /etc/systemd.
  const opt=join(f.root,"root-opt"),lib=join(f.root,"root-lib"),units=join(f.root,"root-units");
  for(const d of [opt,lib,units])mkdirSync(d);
  const rendered=readFileSync(f.script,"utf8")
    .replace("resolve_owned_path /opt centraldark/desktop-commander","resolve_owned_path "+quote(opt)+" centraldark/desktop-commander")
    .replace("resolve_owned_path /var/lib centraldark/desktop-commander-device.json","resolve_owned_path "+quote(lib)+" centraldark/desktop-commander-device.json")
    .replace("resolve_owned_path /etc/systemd/system centraldark-device-agent.service","resolve_owned_path "+quote(units)+" centraldark-device-agent.service");
  writeFileSync(f.script,rendered);
  const denied=f.pty(["--root"],"\n",false,{CD_TEST_UID:"0",CD_TEST_GLOBAL_ACTIVE:"1"});
  assert.equal(denied.status,1,denied.stdout+denied.stderr);assert.match(denied.stdout,/Outro agente apareceu/);
  assert.equal(f.actions(),"");assert.ok(!existsSync(join(lib,"centraldark","desktop-commander-device.json")));
  const r=f.pty([],"2\nroot\n",false,{CD_TEST_UID:"0"});assert.equal(r.status,0,r.stdout+r.stderr);
  assert.match(r.stdout,/Agente ativo como root/);assert.match(f.actions(),/cli --enroll/);
  assert.match(f.actions(),/systemctl enable --now centraldark-device-agent.service/);
  assert.doesNotMatch(f.actions(),/runuser|systemctl --user/);
  const unit=readFileSync(join(units,"centraldark-device-agent.service"),"utf8");
  assert.match(unit,/^User=root$/m);assert.match(unit,/^Group=root$/m);
  assert.equal((unit.match(/^NoNewPrivileges=true$/gm)||[]).length,1);
  assert.ok(existsSync(join(lib,"centraldark","desktop-commander-device.json")));
  assert.ok(!existsSync(f.state));
  f.clear();
  // The relocated fixture lives below world-writable /tmp. Root must refuse
  // the permission action before native CLI invocation, even with a session.
  const unsafe=f.pty(["--root","--permissions"],"",false,{CD_TEST_UID:"0",NO_COLOR:"1"});
  assert.equal(unsafe.status,1,unsafe.stdout+unsafe.stderr);
  assert.match(unsafe.stdout+unsafe.stderr,/Arquivos de administrador não confirmados como protegidos/);
  assert.equal(f.actions(),"");
});

test("explicit system unit for current nonroot retains UID, session and NoNewPrivileges", {skip:!canRun}, t=>{
  const f=menuFixture(t);f.render("1.2.3");f.bundle("1.2.3");
  const units=join(f.root,"system-user-units");mkdirSync(units);
  const unitPath=join(units,"centraldark-device-agent.service");
  const rendered=readFileSync(f.script,"utf8")
    .replace("resolve_owned_path /etc/systemd/system centraldark-device-agent.service","resolve_owned_path "+quote(units)+" centraldark-device-agent.service");
  // The first occurrence is root mode; relocate the second system-user path too.
  writeFileSync(f.script,rendered.replace("resolve_owned_path /etc/systemd/system centraldark-device-agent.service","resolve_owned_path "+quote(units)+" centraldark-device-agent.service"));
  writeFileSync(join(f.root,"bin","sudo"),'#!/usr/bin/env bash\nset -eu\ncase "$1" in -v) exit 0;; systemctl|install) exec "$@";; *) exit 93;; esac\n',{mode:0o755});
  const r=f.pty(["--user-systemd","--install"],"\n");assert.equal(r.status,0,r.stdout+r.stderr);
  const unit=readFileSync(unitPath,"utf8");
  assert.equal((unit.match(/^NoNewPrivileges=true$/gm)||[]).length,1);
  assert.match(unit,/^User=fixture$/m);assert.match(unit,/^Group=fixture$/m);
  assert.match(unit,/^ProtectSystem=full$/m);assert.match(unit,/^ProtectHome=read-only$/m);
  assert.ok(existsSync(f.state));assert.ok(!existsSync(f.unit));
  assert.doesNotMatch(f.actions(),/systemctl --user|runuser/);
  assert.match(f.actions(),/systemctl enable --now centraldark-device-agent.service/);
});

const pythonPath=runCommand("sh",["-c","command -v python3"]).stdout?.trim();
const pythonAvailable=Boolean(pythonPath);
test("shared visual menu restores tty and selects only on confirm, arrows wrap/numeric/escape", {skip:!canRun||!pythonAvailable},t=>{
  const f=menuFixture(t);f.render("1.2.3");f.bundle("1.2.3");
  let r=f.pty([],"\n");assert.equal(r.status,0,(r.stdout+r.stderr).slice(-2000));f.clear();
  const wide={CD_TEST_TTY_SIZE:"wide"};
  r=f.pty([],"\x1b[B\n",false,wide);assert.equal(r.status,0,((r.stdout+r.stderr).slice(-2000)).slice(-2000));
  assert.match(r.stdout,/\x1b\[\?1049h/);assert.match(r.stdout,/\x1b\[\?1049l/);
  assert.match(r.stdout,/\x1b\[\?25h/);assert.match(r.stdout,/\x1b\[\?2026h/);
  assert.match(r.stdout,/CENTRALDARK  \/  DESKTOP COMMANDER MCP/);
  assert.match(r.stdout,/ESTADO LOCAL/);assert.match(r.stdout,/AÇÕES/);
  assert.equal(f.actions(),"cli --check\n");f.clear();
  r=f.pty([],"\x1b[A\n",false,wide);assert.equal(r.status,0,(r.stdout+r.stderr).slice(-2000));assert.equal(f.actions(),"");
  r=f.pty([],"2\n",false,wide);assert.equal(r.status,0,(r.stdout+r.stderr).slice(-2000));assert.equal(f.actions(),"cli --check\n");f.clear();
  for(const input of ["\x1b[1;2A\n","\x1b[1;5A\n","\x1b[15~\n","\x1b[1;5\n","\x1b[200~5\n\x1b[201~"]){
    r=f.pty([],input,false,wide);assert.equal(r.status,0,(r.stdout+r.stderr).slice(-2000));
    assert.match(r.stdout,/\x1b\[\?1049l/);assert.equal(f.actions(),"");
  }

  for(const input of ["q","\x1b","2q"]){
    r=f.pty([],input,false,wide);assert.equal(r.status,0,(r.stdout+r.stderr).slice(-2000));
    assert.match(r.stdout,/\x1b\[\?1049l/);assert.equal(f.actions(),"");
  }
  r=f.pty([],"0\n",true,{...wide,NO_COLOR:"1"});assert.equal(r.status,0,(r.stdout+r.stderr).slice(-2000));assert.doesNotMatch(r.stdout,/\x1b\[/);assert.equal(f.actions(),"");
  r=f.pty([],"0\n",false,{CD_TEST_TTY_SIZE:"narrow"});assert.equal(r.status,0,(r.stdout+r.stderr).slice(-2000));assert.doesNotMatch(r.stdout,/\x1b\[\?1049h/);assert.match(r.stdout,/Escolha uma opção/);assert.equal(f.actions(),"");
  r=f.pty([],"0\n",false,{...wide,TERM:"dumb"});assert.equal(r.status,0,(r.stdout+r.stderr).slice(-2000));assert.doesNotMatch(r.stdout,/\x1b\[/);assert.equal(f.actions(),"");
  r=f.pty([],"0\n",false,{...wide,CD_TEST_RESIZE:"1"});assert.equal(r.status,0,(r.stdout+r.stderr).slice(-2000));assert.match(r.stdout,/\x1b\[\?1049l/);assert.match(r.stdout,/Escolha uma opção/);assert.equal(f.actions(),"");
  r=f.pty([],"\x03",false,wide);assert.ok([0,130].includes(r.status),(r.stdout+r.stderr).slice(-2000));assert.match(r.stdout,/\x1b\[\?1049l/);assert.match(r.stdout,/\x1b\[\?25h/);assert.equal(f.actions(),"");
});
test("root visual menu active foreign user retains only status/check actions", {skip:!canRun||!pythonAvailable},t=>{
  const f=menuFixture(t);f.render("1.2.3");
  const extra={CD_TEST_UID:"0",CD_TEST_GLOBAL_ACTIVE:"1",CD_TEST_TTY_SIZE:"wide"};
  let r=f.pty([],"q",false,extra);assert.equal(r.status,0,(r.stdout+r.stderr).slice(-2000));
  assert.match(r.stdout,/ESTADO LOCAL/);assert.match(r.stdout,/AÇÕES/);assert.match(r.stdout,/Estado do agente/);
  assert.doesNotMatch(r.stdout,/Administrador \(root\)/);assert.equal(f.actions(),"");
  r=f.pty([],"\x1b[B\n",false,extra);assert.equal(r.status,0,((r.stdout+r.stderr).slice(-2000)).slice(-2000));assert.match(f.actions(),/runuser -u fixture -- .*--check/);
  assert.doesNotMatch(f.actions(),/curl|npm|systemctl|--enroll|--resume/);
});

test("Python unavailable keeps the same safe static menu and no actions on exit", {skip:!canRun||!pythonAvailable},t=>{
  const f=menuFixture(t,true);f.render("1.2.3");
  const r=f.pty([],"0\n",false,{CD_TEST_UID:"0",CD_TEST_GLOBAL_ACTIVE:"1",CD_TEST_TTY_SIZE:"wide"});
  assert.equal(r.status,0,(r.stdout+r.stderr).slice(-2000));assert.doesNotMatch(r.stdout,/\x1b\[\?1049h/);
  assert.match(r.stdout,/Estado do agente/);assert.match(r.stdout,/Escolha uma opção/);assert.equal(f.actions(),"");
});

test("permissions menu invokes only installed owner's native CLI, preserving explicit terminal consent", {skip:!canRun},t=>{
  const f=menuFixture(t);f.render("1.2.3");f.bundle("1.2.3");
  let r=f.pty(["--install"],"",false,{NO_COLOR:"1"});assert.equal(r.status,0,r.stdout+r.stderr);
  const saved=readFileSync(f.state);f.clear();
  r=f.pty([],"7\n2\n",false,{NO_COLOR:"1"});assert.equal(r.status,0,r.stdout+r.stderr);assert.match(r.stdout,/Permissões do agente/);assert.equal(f.actions(),"cli --continuous-status\n");f.clear();
  r=f.pty(["--permissions"],"1\nSIM\n",false,{NO_COLOR:"1"});assert.equal(r.status,0,r.stdout+r.stderr);assert.equal(f.actions(),"cli --continuous-access\nconsent fixture\n");f.clear();
  r=f.pty(["--permissions"],"3\nNÃO\n",false,{NO_COLOR:"1"});assert.equal(r.status,3,r.stdout+r.stderr);assert.equal(f.actions(),"cli --continuous-disable\n");f.clear();
  r=f.pty(["--permissions"],"3\nSIM\n",false,{NO_COLOR:"1"});assert.equal(r.status,0,r.stdout+r.stderr);assert.equal(f.actions(),"cli --continuous-disable\nconsent fixture\n");f.clear();
  r=f.pty(["--permissions"],"0\n",false,{NO_COLOR:"1"});assert.equal(r.status,0,r.stdout+r.stderr);assert.equal(f.actions(),"");
  assert.deepEqual(readFileSync(f.state),saved);assert.equal(readFileSync(f.service,"utf8"),"active\n");
});

test("permissions menu rejects no terminal, unsupported or symlinked native helper, and missing persistent state", {skip:!canRun},t=>{
  const f=menuFixture(t);f.render("1.2.3");f.bundle("1.2.3");
  let r=f.pty(["--install"],"",false,{NO_COLOR:"1"});assert.equal(r.status,0,r.stdout+r.stderr);f.clear();
  const saved=readFileSync(f.state);const module=join(f.base,"1.2.3","centraldark","linux-continuous-scope.mjs");
  r=f.run(["--permissions"]);assert.equal(r.status,2,r.stdout+r.stderr);assert.match(r.stderr,/terminal interativo/);assert.equal(f.actions(),"");
  rmSync(module);r=f.pty(["--permissions"],"",false,{NO_COLOR:"1"});assert.equal(r.status,1,r.stdout+r.stderr);assert.match(r.stdout+r.stderr,/indisponível nesta instalação/);assert.equal(f.actions(),"");
  symlinkSync(join(f.base,"1.2.3","centraldark","device-session.mjs"),module);r=f.pty(["--permissions"],"",false,{NO_COLOR:"1"});assert.equal(r.status,1,r.stdout+r.stderr);assert.equal(f.actions(),"");rmSync(module);writeFileSync(module,"// synthetic scope fixture\n");
  writeFileSync(f.state,JSON.stringify({binding_mode:"temporary"}));r=f.pty(["--permissions"],"",false,{NO_COLOR:"1"});assert.equal(r.status,1,r.stdout+r.stderr);assert.match(r.stdout+r.stderr,/Vínculo local persistente não confirmado/);assert.equal(f.actions(),"");writeFileSync(f.state,saved);
});
