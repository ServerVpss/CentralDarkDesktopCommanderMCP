import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { buildReceiptHelper } from "../build-notepad-receipts.mjs";

test("build fora do Windows não invoca compilador",()=>{
  assert.deepEqual(buildReceiptHelper({platform:"linux",run:()=>{throw Error("unexpected");}}),{status:"NOT_APPLICABLE"});
});
test("build Windows encaminha fonte e saída temporária ao PowerShell fixo",()=>{
  const dir=mkdtempSync(join(tmpdir(),"receipt-build-test-"));
  try {
    const result=buildReceiptHelper({platform:"win32",directory:dir,env:{SystemRoot:"C:\\Windows"},run:(exe,args,options)=>{
      assert.equal(exe,"C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe");
      assert.ok(args.includes("-EncodedCommand"));
      assert.equal(options.env.CD_RECEIPT_SOURCE,join(dir,"notepad-receipts-win32.cs"));
      writeFileSync(options.env.CD_RECEIPT_OUTPUT,"synthetic exe");
      return {status:0};
    }});
    assert.equal(result.status,"BUILT");
    assert.equal(readFileSync(join(dir,"notepad-receipts-win32.exe"),"utf8"),"synthetic exe");
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
test("falha do compilador não substitui executável anterior",()=>{
  const dir=mkdtempSync(join(tmpdir(),"receipt-build-fail-"));
  try {
    const target=join(dir,"notepad-receipts-win32.exe");
    writeFileSync(target,"previous");
    assert.throws(()=>buildReceiptHelper({platform:"win32",directory:dir,env:{SystemRoot:"C:\\Windows"},run:(_e,_a,o)=>{
      writeFileSync(o.env.CD_RECEIPT_OUTPUT,"partial");
      return {status:1};
    }}),/RECEIPT_HELPER_BUILD_FAILED/);
    assert.equal(readFileSync(target,"utf8"),"previous");
    assert.deepEqual(readdirSync(dir),["notepad-receipts-win32.exe"]);
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
