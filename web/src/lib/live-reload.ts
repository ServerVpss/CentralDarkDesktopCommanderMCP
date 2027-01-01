// Explicit per-tab development convenience. No auth token, no background reload by default.
const KEY = "centraldark.commander.liveReload";
const DIGEST = /^[a-f0-9]{64}$/;
export type LiveStorage = Pick<Storage,"getItem"|"setItem"|"removeItem">;
export function liveReloadOptIn(search:string,storage:LiveStorage):boolean {
  const choice=new URLSearchParams(search).get("live");
  try { if(choice==="1"){storage.setItem(KEY,"1");return true;} if(choice==="0"){storage.removeItem(KEY);return false;} return storage.getItem(KEY)==="1"; }
  catch { return choice==="1"; }
}
export function createBuildReloadCheck(options:{readDigest:()=>Promise<unknown>;visible:()=>boolean;blocked:()=>boolean;reload:()=>void}) {
  let baseline:string|undefined; let inFlight=false; let reloading=false;
  return async()=>{
    if(!options.visible()||inFlight||reloading)return;
    inFlight=true;
    try {
      const digest=await options.readDigest();
      if(typeof digest!=="string"||!DIGEST.test(digest)||!options.visible())return;
      if(!baseline){baseline=digest;return;}
      if(digest!==baseline&&!options.blocked()){reloading=true;options.reload();}
    } catch { /* A failed version check never reloads or claims a build. */ }
    finally { inFlight=false; }
  };
}
export function installBuildLiveReload() {
  if(import.meta.env.DEV||location.hostname!=="mcp.centralldark.com")return;
  let enabled=false;
  try { enabled=liveReloadOptIn(location.search,sessionStorage); }
  catch { enabled=new URLSearchParams(location.search).get("live")==="1"; }
  if(!enabled)return;
  const visible=()=>document.visibilityState==="visible";
  const blocked=()=>!!document.querySelector('dialog[open], form, [aria-busy="true"], [data-centraldark-pending-action="true"]')||!!document.activeElement?.matches('input, textarea, select, [contenteditable="true"]');
  const check=createBuildReloadCheck({visible,blocked,reload:()=>location.reload(),readDigest:async()=>{
    const r=await fetch('/_centraldark/build-version.json',{method:'GET',cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(2000)});
    if(!r.ok||!r.headers.get('content-type')?.includes('application/json'))return null;
    return (await r.json())?.digest;
  }});
  let timer:number|undefined;
  function sync(){if(timer!==undefined){window.clearInterval(timer);timer=undefined;}if(visible()){void check();timer=window.setInterval(()=>void check(),2000);}}
  document.addEventListener('visibilitychange',sync);sync();
}
