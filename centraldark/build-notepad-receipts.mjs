// #OBSERVACOES# @owner: cliente manual | @doc_ref: centraldark/README.md
// @last_updated: 2026-12-18T23:32:39Z | @implementado: compilação local do helper Windows.
// @pendente: validar build e pacote resultante no Windows físico.
import { spawnSync } from "node:child_process";
import { existsSync, renameSync, unlinkSync } from "node:fs";
import { dirname, join, win32 } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";

const script = String.raw`$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition (Get-Content -LiteralPath $env:CD_RECEIPT_SOURCE -Raw) -Language CSharp -OutputAssembly $env:CD_RECEIPT_OUTPUT -OutputType ConsoleApplication -ErrorAction Stop`;

export function buildReceiptHelper({platform=process.platform, env=process.env, run=spawnSync,
  directory=dirname(fileURLToPath(import.meta.url))}={}) {
  if(platform!=="win32") return {status:"NOT_APPLICABLE"};
  const root=env.SystemRoot;
  if(typeof root!=="string" || !/^[A-Za-z]:\\/.test(root) || root.split(/[\\/]/).includes(".."))
    throw new Error("WINDOWS_ROOT_INVALID");
  const source=join(directory,"notepad-receipts-win32.cs");
  const target=join(directory,"notepad-receipts-win32.exe");
  const temp=join(directory,"notepad-receipts-win32."+randomUUID()+".exe");
  const exe=win32.join(root,"System32","WindowsPowerShell","v1.0","powershell.exe");
  try {
    const result=run(exe,["-NoLogo","-NoProfile","-NonInteractive","-EncodedCommand",
      Buffer.from(script,"utf16le").toString("base64")],{
      env:{...env,CD_RECEIPT_SOURCE:source,CD_RECEIPT_OUTPUT:temp},
      windowsHide:true,encoding:"utf8",timeout:120000,
    });
    if(result.error || result.status!==0 || !existsSync(temp)) throw new Error("RECEIPT_HELPER_BUILD_FAILED");
    renameSync(temp,target);
    return {status:"BUILT"};
  } finally {
    try { unlinkSync(temp); } catch(e) { if(e.code!=="ENOENT") throw e; }
  }
}

if(process.argv[1] && fileURLToPath(import.meta.url)===process.argv[1]) {
  try {
    if(process.argv.includes("--package") && process.platform!=="win32")
      throw new Error("RECEIPT_PACKAGE_REQUIRES_WINDOWS_BUILD");
    console.log("Notepad receipt helper: "+buildReceiptHelper().status);
  }
  catch(e) { console.error(e.message); process.exitCode=1; }
}
