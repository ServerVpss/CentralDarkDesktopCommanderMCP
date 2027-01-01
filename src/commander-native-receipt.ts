// Versioned native dispatch evidence. This is a wire validator, not an
// execution grant or a regression classifier; SQL owns persisted evidence.
const terminalByOutcome = Object.freeze({
 verified_result:'completed',unverified_result:'completed',
 input_rejected:'failed',target_unavailable:'failed',authorization_rejected:'failed',
 platform_unsupported:'failed',device_unavailable:'failed',transport_uncertain:'failed',
 tool_internal_failure:'failed',unclassified_failure:'failed',local_policy_rejected:'failed',os_permission_denied:'failed'
} as const);
export type NativeDispatchOutcome=keyof typeof terminalByOutcome;
export function nativeOutcomeTerminal(value:unknown):'completed'|'failed'|null {
 return typeof value==='string'&&Object.prototype.hasOwnProperty.call(terminalByOutcome,value)
  ?terminalByOutcome[value as NativeDispatchOutcome]:null;
}
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const exact=(v:Record<string,unknown>,keys:readonly string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(v,k));
const elapsed=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<=45000;
export function nativeDispatchReceipt(v:unknown,status:unknown,result:unknown,enabledV2:boolean):boolean {
 if((status!=='completed'&&status!=='failed')||!object(v)||v.terminal!==status)return false;
 if(v.version==='native_dispatch_v1')return exact(v,['version','native_dispatch_elapsed_ms','terminal'])&&elapsed(v.native_dispatch_elapsed_ms);
 if(!enabledV2||v.version!=='native_dispatch_v2'||!exact(v,['version','native_dispatch_elapsed_ms','terminal','outcome'])||
    !(v.native_dispatch_elapsed_ms===null||elapsed(v.native_dispatch_elapsed_ms))||nativeOutcomeTerminal(v.outcome)!==status)return false;
 // A reported verified result may not contradict the returned MCP envelope.
 // This is not sufficient proof of tool correctness; the receipt owner checks
 // exact reservation/claim and typed result semantics independently.
 return v.outcome!=='verified_result'||object(result)&&result.isError!==true;
}
