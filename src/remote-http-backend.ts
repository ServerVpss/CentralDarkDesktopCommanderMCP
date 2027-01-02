import {CommanderObservability} from './commander-observability.js';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { CommanderResourceOAuth, type ExactToolsetOptions, wantsOAuthHtml, sendOAuthRecoveryPage } from './commander-resource-oauth.js';
import {CommanderExactPublicTools} from './commander-exact-public-tools.js';
import {createSupabaseExactToolAdapter} from './commander-supabase-exact-tool-adapter.js';
import {createNativeReadiness,linuxHeadlessSnapshot} from "./commander-native-readiness.js";
import {handleNativeToolRoutes} from "./commander-native-tool-routes.js";
import { PublicCommanderMcpTransport, createSupabaseCommanderMcpQueue } from './mcp-public-transport.js';
import { COMMANDER_PLAN_ROUTES, handleCommanderPlanRoute } from './commander-metering-admin.js';
import { projectAccountCatalog } from './commander-account-catalog.js';

const PUBLIC_ORIGIN = 'https://mcp.centralldark.com';
const SUPABASE_ORIGIN = 'https://supabase.centralldark.com';
const PROTOCOL = 'centraldark-device-v1';
const CLIENT_ID = 'd8ba9ce9-38f1-4c0f-bd81-208fb15a52aa';
const DEVICE_TTL_MS = 10 * 60 * 1000;
const opaque = /^[A-Za-z0-9_-]{32,128}$/;
const PAIR_TTL_MS = 2 * 60_000;
const MAX_PENDING = 256;
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const uuid = /^[a-f0-9-]{36}$/i;

type PendingDevice = {
    deviceCode: string;
    userCode: string;
    codeChallenge: string;
    deviceName: string;
    createdAt: number;
    expiresAt: number;
    accessToken?: string;
    refreshToken?: string;
    deviceId?: string;
    userId?: string;
    sessionId?: string;
    authorizationCode?: string;
    exchanging?: boolean;
};

type HeadlessPair = {
    id: string;
    deviceCode: string;
    code: string;
    name: string;
    expiresAt: number;
    nextPollAt: number;
    attempts: number;
    approving: boolean;
    approved?: {
        owner: string; session: string; device: string; access: string; refresh: string;
        mode: 'lease' | 'persistent'; expiresAt: string;
    };
};

type BackendOptions = {
    fetchImpl?: typeof fetch;
    now?: () => number;
    publicOrigin?: string;
    supabaseUrl?: string;
    publishableKey?: string;
    serviceRoleKey?: string;
    clientId?: string;
    exactToolsets?: ExactToolsetOptions;
    exactReadiness?: Parameters<typeof createSupabaseExactToolAdapter>[1];
    nativeReceiptV2Enabled?:boolean;
    nativeMotorManifestSha256?:string;
    headlessMotorManifestSha256?:string;
    headlessPairingEnabled?:boolean;
};

function json(res: ServerResponse, status: number, body: unknown): void {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(body));
}

function readBody(req: IncomingMessage, maxBytes = Infinity): Promise<Record<string, unknown>> {
    return new Promise((resolve, reject) => {
        const chunks: Buffer[] = [];
        let size = 0;
        req.on('data', chunk => { size += Buffer.byteLength(chunk); if (size <= maxBytes) chunks.push(Buffer.from(chunk)); });
        req.on('end', () => {
            if (size > maxBytes) { reject(new Error('body_too_large')); return; }
            try {
                const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
                resolve(parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {});
            } catch { reject(new Error('invalid_json')); }
        });
        req.on('error', reject);
    });
}

type MeteringReference = {
    enabled: boolean;
    reference_calls: number;
    reference_rate_micros: number;
    currency: 'USD'|'BRL';
    version: number;
    updated_at: string;
};
const boundedInteger = (v:unknown,min:number,max:number):v is number =>
    typeof v==='number' && Number.isSafeInteger(v) && v>=min && v<=max;
function meteringReference(value:unknown):MeteringReference|null|undefined {
    if (value===null) return null;
    if (!value || typeof value!=='object' || Array.isArray(value)) return undefined;
    const r = value as Record<string,unknown>;
    if (typeof r.enabled!=='boolean' || !boundedInteger(r.reference_calls,1,10000000) ||
        !boundedInteger(r.reference_rate_micros,0,1000000000) || (r.currency!=='USD'&&r.currency!=='BRL') ||
        !boundedInteger(r.version,1,2147483647) || typeof r.updated_at!=='string' || !Number.isFinite(Date.parse(r.updated_at)))
        return undefined;
    return {enabled:r.enabled,reference_calls:r.reference_calls,reference_rate_micros:r.reference_rate_micros,
        currency:r.currency,version:r.version,updated_at:new Date(r.updated_at).toISOString()};
}

function tokenPayload(token: string): { sub?: string; session_id?: string } | null {
    try {
        const part = token.split('.')[1];
        if (!part) return null;
        return JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as { sub?: string; session_id?: string };
    } catch { return null; }
}

function makeUserCode(): string {
    const value = randomBytes(4).toString('hex').toUpperCase();
    return `${value.slice(0, 4)}-${value.slice(4)}`;
}

export class RemoteHttpBackend {
    private readonly fetchImpl: typeof fetch;
    private readonly now: () => number;
    private readonly publicOrigin: string;
    private readonly supabaseUrl: string;
    private readonly publishableKey: string;
    private readonly serviceRoleKey: string;
    private readonly clientId: string;
    private readonly pending = new Map<string, PendingDevice>();
    private readonly headlessPairs = new Map<string, HeadlessPair>();
    private readonly admin: SupabaseClient | null;
    private readonly resourceOAuth: CommanderResourceOAuth;
    private readonly publicMcp: PublicCommanderMcpTransport | null;
    private readonly observability?:CommanderObservability;
    private readonly exactNativeEnabled:boolean;
    private readonly nativeReceiptV2Enabled:boolean;
    private readonly headlessPairingEnabled:boolean;
    private readonly headlessReleasePin?:string;

    constructor(options: BackendOptions = {}) {
        this.fetchImpl = options.fetchImpl ?? fetch;
        this.now = options.now ?? Date.now;
        this.publicOrigin = options.publicOrigin ?? PUBLIC_ORIGIN;
        this.supabaseUrl = options.supabaseUrl ?? SUPABASE_ORIGIN;
        this.publishableKey = options.publishableKey ?? process.env.SUPABASE_PUBLISHABLE_KEY ?? '';
        this.serviceRoleKey = options.serviceRoleKey ?? process.env.SERVICE_ROLE_KEY
            ?? (() => { try { return readFileSync('/run/secrets/commandermcp_service_role_key', 'utf8').trim(); } catch { return ''; } })();
        this.clientId = options.clientId ?? CLIENT_ID;
        this.headlessPairingEnabled = options.headlessPairingEnabled ?? process.env.CENTRALDARK_HEADLESS_PAIRING_ENABLED === 'true';
        const linuxPin=options.headlessMotorManifestSha256??process.env.CENTRALDARK_HEADLESS_MOTOR_MANIFEST_SHA256;
        if(this.headlessPairingEnabled&&linuxPin&&/^[a-f0-9]{64}$/.test(linuxPin))this.headlessReleasePin=linuxPin;
        this.admin = this.serviceRoleKey ? createClient(this.supabaseUrl, this.serviceRoleKey, {
            auth: { persistSession: false, autoRefreshToken: false },
        }) : null;
        this.observability=this.admin?new CommanderObservability(this.admin):undefined;
        const releasePin=options.nativeMotorManifestSha256??process.env.CENTRALDARK_NATIVE_MOTOR_MANIFEST_SHA256;
        const pinnedNative=this.admin&&(releasePin||this.headlessReleasePin)?createNativeReadiness(this.admin,releasePin??'',this.now,this.headlessReleasePin):undefined;
        const explicit=!!options.exactReadiness&&!!options.exactToolsets;
        const exactToolsets:ExactToolsetOptions|undefined=explicit?options.exactToolsets:pinnedNative?.exactToolsets;
        const exactReadiness=explicit?options.exactReadiness:pinnedNative?.exactReadiness;
        const exactEnabled=!!this.admin&&!!exactReadiness&&!!exactToolsets;
        this.exactNativeEnabled=exactEnabled;
        this.nativeReceiptV2Enabled=options.nativeReceiptV2Enabled??process.env.CENTRALDARK_NATIVE_RECEIPT_V2_ENABLED==='true';
        this.resourceOAuth = new CommanderResourceOAuth({ admin: this.admin, publicOrigin: this.publicOrigin, exactToolsets:exactEnabled?exactToolsets:undefined,
            supabaseUrl: this.supabaseUrl, publishableKey: this.publishableKey, upstreamClientId: this.clientId, fetchImpl: this.fetchImpl, now: this.now });
        this.publicMcp = this.admin && this.publishableKey ? new PublicCommanderMcpTransport({
            authenticate: token => this.resourceOAuth.authenticate(token), queue: createSupabaseCommanderMcpQueue(this.admin,!!this.headlessReleasePin),
            resource: this.resourceOAuth.resource,
            observability:this.observability,
            exactTools: exactEnabled ? new CommanderExactPublicTools({authenticate:token=>this.resourceOAuth.authenticate(token),...createSupabaseExactToolAdapter(this.admin,exactReadiness)}) : undefined,
            stepUpPolicies: exactEnabled&&exactToolsets ? async p=>{const set=await exactToolsets.resolvePolicySet({ownerId:p.ownerId,sessionId:p.sessionId,deviceId:p.deviceId,upstreamClientId:this.clientId});return set?.map(t=>({tool:t.tool,...(t.linuxProfile?{linuxProfile:t.linuxProfile}:{})}))??null;} : undefined,
        }) : null;
    }

    private prune(): void {
        const now = this.now();
        for (const [key, value] of this.pending) if (value.expiresAt <= now) this.pending.delete(key);
        for (const [key, value] of this.headlessPairs) if (value.expiresAt <= now) this.headlessPairs.delete(key);
    }

    // Browser authorization and device credential delivery are separate. The
    // unauthenticated device never receives the owner's Supabase credential.
    private async handleHeadlessPair(req: IncomingMessage, res: ServerResponse, path: string): Promise<void> {
        if (req.method !== 'POST') return json(res, 405, {error:'method_not_allowed'});
        const admin = this.admin;
        if (!this.headlessPairingEnabled || !admin || !this.publicMcp)
            return json(res, 503, {error:'headless_pairing_unavailable'});
        const body = await readBody(req, 2048).catch(() => null);
        if (!body) return json(res, 400, {error:'invalid_request'});
        const now = this.now();
        if (path === '/device/headless/code') {
            const name = typeof body.device_name === 'string' ? body.device_name.trim() : '';
            if (!name || name.length > 160 || /[\u0000-\u001f\u007f]/.test(name))
                return json(res, 400, {error:'invalid_device_name'});
            if (this.headlessPairs.size >= MAX_PENDING) return json(res, 429, {error:'slow_down'});
            const pair: HeadlessPair = {
                id:randomUUID(), deviceCode:randomBytes(32).toString('base64url'), code:makeUserCode(),
                name, expiresAt:now+PAIR_TTL_MS, nextPollAt:now+2000, attempts:0, approving:false,
            };
            this.headlessPairs.set(pair.id, pair);
            const uri = new URL('/mcp-autorizar', this.publicOrigin);
            uri.searchParams.set('headless_pair', pair.id);
            return json(res, 200, {pair_id:pair.id, device_code:pair.deviceCode, user_code:pair.code,
                verification_uri:uri.href, expires_in:PAIR_TTL_MS/1000, interval:2});
        }
        const pair = typeof body.pair_id === 'string' ? this.headlessPairs.get(body.pair_id) : undefined;
        if (path === '/device/headless/token') {
            if (!pair || body.device_code !== pair.deviceCode || pair.expiresAt <= now)
                return json(res, 400, {error:'expired_token'});
            if (now < pair.nextPollAt) return json(res, 400, {error:'slow_down'});
            pair.nextPollAt = now + 2000;
            const grant = pair.approved;
            if (!grant) return json(res, 400, {error:'authorization_pending'});
            const identity = await admin.rpc('mcp_commander_native_device_identity', {p_access_digest:digest(grant.access)});
            if (identity.error || identity.data?.device_id !== grant.device ||
                identity.data?.user_id !== grant.owner || identity.data?.session_id !== grant.session ||
                identity.data?.executor_kind !== 'linux-headless')
                return json(res, 403, {error:'access_denied'});
            return json(res, 200, {token_type:'Bearer',access_token:grant.access,refresh_token:grant.refresh,
                device_id:grant.device,owner_user_id:grant.owner,binding_mode:grant.mode,token_expires_at:grant.expiresAt});
        }

        const bearer = /^Bearer\s+(.+)$/i.exec(String(req.headers.authorization || ''))?.[1];
        const owner = bearer ? await this.verifiedIdentity(bearer) : null;
        if (!owner) return json(res, 401, {error:'unauthorized'});
        if (!pair || pair.expiresAt <= this.now() || pair.attempts >= 5)
            return json(res, 403, {error:'access_denied'});
        if (path === '/device/headless/inspect') return json(res, 200, {device_name:pair.name});
        const mode = body.binding_mode;
        if (mode !== 'lease' && mode !== 'persistent') return json(res, 400, {error:'invalid_binding_mode'});
        if (pair.approving || pair.approved) return json(res, 409, {error:'already_submitted'});
        pair.attempts++;
        if (body.user_code !== pair.code) return json(res, 403, {error:'invalid_user_code'});
        pair.approving = true;
        // Same owner/session checks, restricted initial grant and revocation
        // rules as native pairing. No new credential store or privilege tier.
        const proof = {p_user:owner.sub,p_session:owner.session_id,p_pair:pair.id,p_secret_digest:digest(pair.deviceCode)};
        const start = await admin.rpc('mcp_commander_native_pair_start', {...proof,p_name:pair.name,
            p_code_digest:digest(pair.code),p_expires:new Date(pair.expiresAt).toISOString()});
        if (start.error || start.data !== pair.id) return json(res, 403, {error:'pairing_denied'});
        const access = randomBytes(32).toString('base64url');
        const refresh = randomBytes(32).toString('base64url');
        const approval = await admin.rpc('mcp_commander_headless_pair_approve', {...proof,
            p_binding_mode:mode,p_code_digest:digest(pair.code),p_device:randomUUID(),
            p_access_digest:digest(access),p_refresh_digest:digest(refresh)});
        const data = approval.data;
        if (approval.error || !data?.ok || data.owner_binding !== 'matched' || !uuid.test(data.device_id || '') ||
            !Number.isFinite(Date.parse(data.token_expires_at))) return json(res, 403, {error:'pairing_denied'});
        pair.approved = {owner:owner.sub,session:owner.session_id,device:data.device_id,access,refresh,mode,expiresAt:data.token_expires_at};
        return json(res, 200, {ok:true,device_id:data.device_id});
    }

    private async bindDevice(item: PendingDevice): Promise<void> {
        if (!this.admin || !item.userId || !item.sessionId) throw new Error('backend_supabase_service_not_configured');
        const deviceId = randomUUID();
        const { data, error } = await this.admin.rpc('mcp_commander_bind', {
            p_user: item.userId,
            p_session: item.sessionId,
            p_device: deviceId,
            p_name: item.deviceName,
            p_expires: new Date(item.expiresAt).toISOString(),
            p_tools: ['list_processes', 'list_directory', 'read_file'],
        });
        if (error || data !== deviceId) throw new Error('device_bind_failed');
        item.deviceId = deviceId;
    }

    // Validate at the configured Supabase authority before trusting any claims.
    private async verifiedIdentity(token: string): Promise<{ sub: string; session_id: string } | null> {
        if (!this.publishableKey || token.length > 16384) return null;
        const claims = tokenPayload(token);
        if (!claims?.sub || !claims.session_id || !uuid.test(claims.sub) || !uuid.test(claims.session_id)) return null;
        try {
            const response = await this.fetchImpl(`${this.supabaseUrl}/auth/v1/user`, {
                headers: { apikey: this.publishableKey, Authorization: `Bearer ${token}` },
                redirect: 'error',
            });
            const user = await response.json().catch(() => null) as { id?: string } | null;
            return response.ok && user?.id === claims.sub
                ? { sub: claims.sub, session_id: claims.session_id } : null;
        } catch { return null; }
    }

    private async exchangeCode(item: PendingDevice, code: string, verifier: string): Promise<void> {
        const response = await this.fetchImpl(`${this.supabaseUrl}/auth/v1/oauth/token`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded', apikey: this.publishableKey },
            body: new URLSearchParams({
                grant_type: 'authorization_code', code, client_id: this.clientId,
                redirect_uri: `${this.publicOrigin}/oauth/callback`, code_verifier: verifier,
            }),
        });
        const tokens = await response.json().catch(() => null) as { access_token?: string; refresh_token?: string } | null;
        if (!response.ok || !tokens?.access_token || !tokens.refresh_token) throw new Error('oauth_code_exchange_failed');
        const payload = await this.verifiedIdentity(tokens.access_token);
        if (!payload) throw new Error('oauth_session_claims_invalid');
        if (item.expiresAt <= this.now()) throw new Error('authorization_expired');
        item.accessToken = tokens.access_token;
        item.refreshToken = tokens.refresh_token;
        item.userId = payload.sub;
        item.sessionId = payload.session_id;
        await this.bindDevice(item);
    }

    // Account usage is a projection of retained remote queue rows, never a billing gate.
    private async accountUsage(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
        if (!this.admin || !this.publishableKey) return json(res,503,{ok:false,error:'account_backend_not_configured'});
        if (url.search) return json(res,400,{ok:false,error:'unexpected_account_filter'});
        const bearer = /^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization || ''))?.[1];
        const owner = bearer ? await this.verifiedIdentity(bearer) : null;
        if (!owner) return json(res,401,{ok:false,error:'unauthorized'});
        try {
            const result = await this.admin.rpc('mcp_commander_account_usage', {
                p_user:owner.sub,p_session:owner.session_id,
            }).abortSignal(AbortSignal.timeout(4000));
            if (result.error) return json(res,result.error.code==='42501'?401:503,{ok:false,error:result.error.code==='42501'?'unauthorized':'account_usage_unavailable'});
            const row = result.data as Record<string,unknown> | null;
            if (!row || row.ok!==true || row.user_id!==owner.sub || row.session_id!==owner.session_id ||
                (row.role!==null && typeof row.role!=='string') || typeof row.as_of!=='string' ||
                !Number.isFinite(Date.parse(row.as_of)) || !Array.isArray(row.history) || row.history.length!==6)
                return json(res,503,{ok:false,error:'account_usage_unavailable'});
            const asOf = new Date(row.as_of);
            const parts = new Intl.DateTimeFormat('en-US',{timeZone:'America/Bahia',year:'numeric',month:'2-digit'}).formatToParts(asOf);
            const year = Number(parts.find(p=>p.type==='year')?.value);
            const month = Number(parts.find(p=>p.type==='month')?.value);
            const months = Array.from({length:6},(_,i)=>new Date(Date.UTC(year,month-6+i,1)).toISOString().slice(0,7));
            const isCount = (v:unknown):v is number => typeof v==='number' && Number.isSafeInteger(v) && v>=0;
            const history: {month:string;calls:number;completed:number}[] = [];
            for (let i=0;i<months.length;i++) {
                const item = row.history[i] as Record<string,unknown> | null;
                if (!item || item.month!==months[i] || !isCount(item.calls) || !isCount(item.completed) || item.completed>item.calls)
                    return json(res,503,{ok:false,error:'account_usage_unavailable'});
                history.push({month:months[i],calls:item.calls,completed:item.completed});
            }
            if (!Array.isArray(row.comparison_history) || row.comparison_history.length!==6)
                return json(res,503,{ok:false,error:'account_usage_unavailable'});
            const utcMonths=Array.from({length:6},(_,i)=>new Date(Date.UTC(asOf.getUTCFullYear(),asOf.getUTCMonth()-5+i,1)).toISOString().slice(0,7));
            const comparisonHistory:{month:string;calls:number;unclassified_failed:number}[]=[];
            for(let i=0;i<utcMonths.length;i++) {
                const item=row.comparison_history[i] as Record<string,unknown>|null;
                if(!item || item.month!==utcMonths[i] || !isCount(item.calls) || !isCount(item.unclassified_failed))
                    return json(res,503,{ok:false,error:'account_usage_unavailable'});
                comparisonHistory.push({month:utcMonths[i],calls:item.calls,unclassified_failed:item.unclassified_failed});
            }
            const current = history[history.length-1], comparisonCurrent=comparisonHistory[comparisonHistory.length-1];
            const simulation = meteringReference(row.simulation);
            if (simulation===undefined) return json(res,503,{ok:false,error:'account_usage_unavailable'});
            return json(res,200,{ok:true,scope:'remote_tool_calls',history_basis:'retained_records',timezone:'America/Bahia',
                as_of:asOf.toISOString(),current_month:current.month,monthly_calls:current.calls,monthly_completed:current.completed,
                quota:{mode:row.role==='admin'?'unlimited':'unknown',limit:null},history,simulation,
                comparison:{scope:'confirmed_returned_results',coverage:'confirmed_subset',timezone:'UTC',
                    current_month:comparisonCurrent.month,monthly_calls:comparisonCurrent.calls,
                    monthly_unclassified_failed:comparisonCurrent.unclassified_failed,history:comparisonHistory}});
        } catch { return json(res,503,{ok:false,error:'account_usage_unavailable'}); }
    }

    private async adminMetering(req:IncomingMessage,res:ServerResponse,url:URL):Promise<void> {
        if (!this.admin || !this.publishableKey) return json(res,503,{ok:false,error:'account_backend_not_configured'});
        if (url.search) return json(res,400,{ok:false,error:'unexpected_account_filter'});
        const bearer = /^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization || ''))?.[1];
        const owner = bearer ? await this.verifiedIdentity(bearer) : null;
        if (!owner) return json(res,401,{ok:false,error:'unauthorized'});
        let input:Record<string,unknown>|null = null;
        let args:Record<string,unknown> = {p_user:owner.sub,p_session:owner.session_id};
        if (req.method==='POST') {
            if (!/^application\/json(?:\s*;|$)/i.test(String(req.headers['content-type']||'')))
                return json(res,415,{ok:false,error:'json_required'});
            if (Number(req.headers['content-length'])>2048) { req.resume(); return json(res,413,{ok:false,error:'body_too_large'}); }
            try { input=await readBody(req,2048); }
            catch (e) { return json(res,e instanceof Error&&e.message==='body_too_large'?413:400,{ok:false,error:'invalid_metering_config'}); }
            if (Object.keys(input).sort().join(',')!=='currency,enabled,expected_version,reference_calls,reference_rate_micros' ||
                !boundedInteger(input.expected_version,0,2147483646) || typeof input.enabled!=='boolean' ||
                !boundedInteger(input.reference_calls,1,10000000) || !boundedInteger(input.reference_rate_micros,0,1000000000) ||
                (input.currency!=='USD'&&input.currency!=='BRL'))
                return json(res,400,{ok:false,error:'invalid_metering_config'});
            args = {...args,p_expected_version:input.expected_version,p_enabled:input.enabled,p_reference_calls:input.reference_calls,
                p_reference_rate_micros:input.reference_rate_micros,p_currency:input.currency};
        }
        try {
            const r=await this.admin.rpc(input?'mcp_commander_metering_save':'mcp_commander_metering_get',args).abortSignal(AbortSignal.timeout(4000));
            if (r.error) {
                if (r.error.code==='42501') return json(res,403,{ok:false,error:'admin_required'});
                if (r.error.code==='40001') return json(res,409,{ok:false,error:'version_conflict'});
                if (r.error.code==='22023') return json(res,400,{ok:false,error:'invalid_metering_config'});
                return json(res,503,{ok:false,error:input?'metering_save_unconfirmed':'metering_config_unavailable'});
            }
            const row=r.data as Record<string,unknown>|null;
            const simulation=meteringReference(row?.simulation);
            if (!row || row.ok!==true || row.user_id!==owner.sub || row.session_id!==owner.session_id ||
                simulation===undefined || (input && (!simulation || simulation.version!==(input.expected_version as number)+1 ||
                    simulation.enabled!==input.enabled || simulation.reference_calls!==input.reference_calls ||
                    simulation.reference_rate_micros!==input.reference_rate_micros || simulation.currency!==input.currency)))
                return json(res,503,{ok:false,error:input?'metering_save_unconfirmed':'metering_config_unavailable'});
            return json(res,200,{ok:true,simulation});
        } catch { return json(res,503,{ok:false,error:input?'metering_save_unconfirmed':'metering_config_unavailable'}); }
    }

    // Owner-scoped, read-only catalogue snapshot. No MCP execution or grant mutation.
    private async accountCatalog(req:IncomingMessage,res:ServerResponse):Promise<void> {
        if (!this.admin || !this.publishableKey) return json(res,503,{ok:false,error:'account_backend_not_configured'});
        const bearer=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization||''))?.[1];
        const owner=bearer?await this.verifiedIdentity(bearer):null;
        if (!owner) return json(res,401,{ok:false,error:'unauthorized'});
        try {
            const result=await this.admin.rpc('mcp_commander_account_catalog',{p_user:owner.sub,p_session:owner.session_id})
                .abortSignal(AbortSignal.timeout(4000));
            if (result.error) return json(res,result.error.code==='42501'?401:503,{ok:false,error:result.error.code==='42501'?'unauthorized':'account_catalog_unavailable'});
            const projected=projectAccountCatalog(result.data,owner,this.nativeReceiptV2Enabled);
            return projected?json(res,200,projected):json(res,503,{ok:false,error:'account_catalog_unavailable'});
        } catch { return json(res,503,{ok:false,error:'account_catalog_unavailable'}); }
    }

    private accountMeteringOptions(req:IncomingMessage,res:ServerResponse,methods:string):void {
        const origin=req.headers.origin;
        if (origin!==undefined && origin!==this.publicOrigin) return json(res,403,{ok:false,error:'invalid_origin'});
        if (origin) { res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin'); }
        res.setHeader('Allow',methods);res.setHeader('Access-Control-Allow-Methods',methods);
        res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type, Accept');
        res.setHeader('Cache-Control','no-store');res.statusCode=204;res.end();
    }

    private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
        this.prune();
        const url = new URL(req.url || '/', this.publicOrigin);
        if (await handleNativeToolRoutes(req,res,url,this.admin,this.exactNativeEnabled,this.nativeReceiptV2Enabled,this.observability)) return;
        if (await this.resourceOAuth.handle(req, res, url)) return;
        if (url.pathname === '/api/mcp') {
            if (!this.publicMcp) return json(res, 503, { error: 'temporarily_unavailable' });
            await this.publicMcp.handle(req, res);
            return;
        }
        if (req.method === 'GET' && url.pathname === '/api/mcp-info') {
            if (!this.publishableKey) return json(res, 503, { ok: false, error: 'publishable_key_not_configured' });
            return json(res, 200, { protocol: PROTOCOL, supabaseUrl: this.supabaseUrl, supabasePublishableKey: this.publishableKey, pairingOnly: !this.publicMcp, deviceQueue: true, ...(this.publicMcp && this.headlessPairingEnabled ? {headlessPairing:true} : {}) });
        }
        if (['/device/headless/code','/device/headless/token','/device/headless/inspect','/device/headless/approve'].includes(url.pathname))
            return this.handleHeadlessPair(req,res,url.pathname);
        // Commercial plan metadata routes remain separate from technical tool grants.
        if (Object.prototype.hasOwnProperty.call(COMMANDER_PLAN_ROUTES,url.pathname)) {
            const methods:readonly string[]=COMMANDER_PLAN_ROUTES[url.pathname as keyof typeof COMMANDER_PLAN_ROUTES];
            if (url.search) return json(res,400,{ok:false,error:'unexpected_account_filter'});
            if (req.method==='OPTIONS') return this.accountMeteringOptions(req,res,methods.join(', '));
            if (!req.method || !methods.includes(req.method)) {
                res.setHeader('Allow',methods.join(', '));return json(res,405,{ok:false,error:'method_not_allowed'});
            }
            if (!this.admin || !this.publishableKey) return json(res,503,{ok:false,error:'account_backend_not_configured'});
            const bearer=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization||''))?.[1];
            const owner=bearer?await this.verifiedIdentity(bearer):null;
            const rpc=(name:string,args:Record<string,unknown>)=>this.admin!.rpc(name,args).abortSignal(AbortSignal.timeout(4000));
            const result=await handleCommanderPlanRoute(req,url,owner,rpc);
            if (!result) return json(res,404,{ok:false,error:'not_found'});
            return json(res,result.status,result.body);
        }
        if (url.pathname === '/device/account/usage' || url.pathname === '/admin/commander/metering') {
            const adminRoute=url.pathname==='/admin/commander/metering';
            if (url.search) return json(res,400,{ok:false,error:'unexpected_account_filter'});
            if (req.method==='OPTIONS') return this.accountMeteringOptions(req,res,adminRoute?'GET, POST, OPTIONS':'GET, OPTIONS');
            if (req.method==='GET' || (adminRoute && req.method==='POST'))
                return adminRoute?this.adminMetering(req,res,url):this.accountUsage(req,res,url);
            res.setHeader('Allow',adminRoute?'GET, POST, OPTIONS':'GET, OPTIONS');
            return json(res,405,{ok:false,error:'method_not_allowed'});
        }
        if (url.pathname==='/device/account/catalog') {
            if (url.search) return json(res,400,{ok:false,error:'unexpected_account_filter'});
            if (req.method==='OPTIONS') return this.accountMeteringOptions(req,res,'GET, OPTIONS');
            if (req.method==='GET') return this.accountCatalog(req,res);
            res.setHeader('Allow','GET, OPTIONS');
            return json(res,405,{ok:false,error:'method_not_allowed'});
        }
        // Account portal: read only the verified account's existing paired devices.
        // This endpoint never accepts an owner supplied by the caller and never uses MCP/device grants as account authentication.
        if (req.method === 'GET' && url.pathname === '/device/account/devices') {
            if (!this.admin || !this.publishableKey) return json(res, 503, { ok: false, error: 'account_backend_not_configured' });
            if (url.search) return json(res, 400, { ok: false, error: 'unexpected_account_filter' });
            const bearer = /^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization || ''))?.[1];
            const owner = bearer ? await this.verifiedIdentity(bearer) : null;
            if (!owner) return json(res, 401, { ok: false, error: 'unauthorized' });
            const matches = (data: unknown, session: string, requireAdmin = false): boolean => {
                if (!data || typeof data !== 'object') return false;
                const row = data as Record<string, unknown>;
                return row.valid === true && row.user_id === owner.sub && row.session_id === session
                    && (!requireAdmin || row.role === 'admin');
            };
            try {
                const session = await this.admin.rpc('mcp_validate_session_binding', {p_user_id: owner.sub, p_session_id: owner.session_id})
                    .abortSignal(AbortSignal.timeout(4000));
                if (session.error) return json(res, 503, {ok: false, error:'account_identity_unavailable'});
                if (!matches(session.data, owner.session_id)) return json(res, 401, {ok:false,error:'unauthorized'});
                const rows = await this.admin.from('mcp_devices')
                    .select('id,user_id,device_name,status,created_at,last_seen,grant_expires_at,binding_mode,bound_session_id')
                    .eq('user_id', owner.sub).is('revoked_at', null).not('bound_session_id','is',null)
                    .order('created_at',{ascending:false}).order('id',{ascending:true}).limit(201)
                    .abortSignal(AbortSignal.timeout(4000));
                if (rows.error || !Array.isArray(rows.data) || rows.data.length > 200 ||
                    !rows.data.every(d => d.user_id === owner.sub && typeof d.id === 'string' && uuid.test(d.id) &&
                    typeof d.bound_session_id === 'string' && uuid.test(d.bound_session_id) &&
                    typeof d.device_name === 'string' && typeof d.created_at === 'string' && Number.isFinite(Date.parse(d.created_at))))
                    return json(res, 503, {ok:false,error:'account_devices_unavailable'});
                const now = this.now();
                const boundSessions = new Map<string, Promise<'valid'|'invalid'|'unknown'>>();
                const liveSession = (deviceSession: string): Promise<'valid'|'invalid'|'unknown'> => {
                    if (deviceSession === owner.session_id && matches(session.data, deviceSession, true))
                        return Promise.resolve('valid');
                    let check = boundSessions.get(deviceSession);
                    if (!check) {
                        const admin = this.admin!;
                        check = (async () => {
                            try {
                                const v = await admin.rpc('mcp_validate_session_binding',{p_user_id:owner.sub,p_session_id:deviceSession})
                                    .abortSignal(AbortSignal.timeout(4000));
                                return v.error ? 'unknown' : matches(v.data,deviceSession,true) ? 'valid' : 'invalid';
                            } catch { return 'unknown'; }
                        })();
                        boundSessions.set(deviceSession,check);
                    }
                    return check;
                };
                const bindingActive = (d: {binding_mode?: unknown; grant_expires_at?: unknown}) => d.binding_mode === 'persistent' ? d.grant_expires_at === null : d.binding_mode === 'lease' && typeof d.grant_expires_at === 'string' && Number.isFinite(Date.parse(d.grant_expires_at)) && Date.parse(d.grant_expires_at) > now;
                const candidates = rows.data.filter(d => d.status === 'online' && bindingActive(d) &&
                    Date.parse(d.last_seen) <= now && Date.parse(d.last_seen) > now - 15 * 60_000);
                // Bound independent session checks; never turn a failed check into a green device.
                if (new Set(candidates.map(d => d.bound_session_id)).size > 8)
                    return json(res,503,{ok:false,error:'account_presence_unavailable'});
                await Promise.all(candidates.map(d => liveSession(d.bound_session_id)));
                const devices = await Promise.all(rows.data.map(async d => {
                    const last = Date.parse(d.last_seen), expires = Date.parse(d.grant_expires_at);
                    let status: 'online'|'offline'|'unknown' = 'unknown';
                    if (d.status === 'offline' || (d.binding_mode === 'lease' && Number.isFinite(expires) && expires <= now) ||
                        (Number.isFinite(last) && last <= now - 15 * 60_000)) status = 'offline';
                    else if (d.status === 'online' && Number.isFinite(last) && last <= now &&
                        bindingActive(d)) {
                        const verified = await liveSession(d.bound_session_id);
                        status = verified === 'valid' ? 'online' : verified === 'invalid' ? 'offline' : 'unknown';
                    }
                    return { device_id: d.id, device_name: d.device_name.slice(0,160),
                        surface: 'unknown', last_heartbeat: Number.isFinite(last) && last <= now ? d.last_seen : null,
                        paired_at: d.created_at, binding_mode: d.binding_mode === 'persistent' || d.binding_mode === 'lease' ? d.binding_mode : 'unknown', status };
                }));
                return json(res, 200, {ok:true,devices});
            } catch { return json(res, 503, {ok:false,error:'account_devices_unavailable'}); }
        }
        if (url.pathname === '/device/account/applications/revoke') {
            if (url.search) return json(res,400,{ok:false,error:'unexpected_account_filter'});
            if (req.method === 'OPTIONS') return this.accountMeteringOptions(req,res,'POST, OPTIONS');
            if (req.method !== 'POST') { res.setHeader('Allow','POST, OPTIONS'); return json(res,405,{ok:false,error:'method_not_allowed'}); }
            if (!this.admin || !this.publishableKey) return json(res,503,{ok:false,error:'account_backend_not_configured'});
            const bearer = /^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization || ''))?.[1];
            const owner = bearer ? await this.verifiedIdentity(bearer) : null;
            if (!owner) return json(res,401,{ok:false,error:'unauthorized'});
            const body = await readBody(req);
            if (Object.keys(body).length !== 2 || typeof body.device_id !== 'string' || !uuid.test(body.device_id) ||
                typeof body.client_id !== 'string' || !body.client_id.length || Buffer.byteLength(body.client_id)>2048)
                return json(res,400,{ok:false,error:'invalid_revoke_selection'});
            try {
                const r = await this.admin.rpc('mcp_commander_account_app_revoke',{
                    p_user:owner.sub,p_session:owner.session_id,p_device:body.device_id,p_client:body.client_id,
                }).abortSignal(AbortSignal.timeout(4000));
                if (r.error) return json(res,r.error.code==='42501'?403:503,{ok:false,error:'account_revoke_denied'});
                if (r.data?.ok !== true || !Number.isSafeInteger(r.data.revoked_count) || r.data.revoked_count < 0)
                    return json(res,503,{ok:false,error:'account_revoke_unconfirmed'});
                return json(res,200,{ok:true,revoked_count:r.data.revoked_count});
            } catch { return json(res,503,{ok:false,error:'account_revoke_unconfirmed'}); }
        }
        // Explicit account-level revoke; the caller's browser session is validated separately
        // from the device's native session. The RPC checks account ownership and revokes atomically.
        if (req.method === 'POST' && url.pathname === '/device/account/devices/revoke') {
            if (!this.admin || !this.publishableKey) return json(res,503,{ok:false,error:'account_backend_not_configured'});
            if (url.search) return json(res,400,{ok:false,error:'unexpected_account_filter'});
            const bearer = /^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization || ''))?.[1];
            const owner = bearer ? await this.verifiedIdentity(bearer) : null;
            if (!owner) return json(res,401,{ok:false,error:'unauthorized'});
            const body = await readBody(req);
            const keys = Object.keys(body);
            const all = keys.length === 1 && body.all === true;
            const one = keys.length === 1 && typeof body.device_id === 'string' && uuid.test(body.device_id);
            if (all === one) return json(res,400,{ok:false,error:'invalid_revoke_selection'});
            try {
                const r = await this.admin.rpc('mcp_commander_account_revoke',{
                    p_user:owner.sub,p_session:owner.session_id,p_device:one ? body.device_id : null,p_all:all,
                }).abortSignal(AbortSignal.timeout(4000));
                if (r.error) return json(res,r.error.code==='42501'?403:503,{ok:false,error:'account_revoke_denied'});
                if (r.data?.ok !== true || !Number.isSafeInteger(r.data.revoked_count) || r.data.revoked_count < 0)
                    return json(res,503,{ok:false,error:'account_revoke_unconfirmed'});
                return json(res,200,{ok:true,revoked_count:r.data.revoked_count});
            } catch { return json(res,503,{ok:false,error:'account_revoke_unconfirmed'}); }
        }
        // Native appliance consent uses the authenticated Supabase session in its vault.
        // Pairing/credential digests and account/session binding live in the existing database.
        if (req.method === 'POST' && ['/device/pair/start','/device/pair/status','/device/pair/approve'].includes(url.pathname)) {
            if (!this.admin || !this.publishableKey) return json(res, 503, { ok: false, error: 'scoped_device_backend_not_configured' });
            const bearer = /^Bearer\s+(.+)$/i.exec(String(req.headers.authorization || ''))?.[1];
            const owner = bearer ? await this.verifiedIdentity(bearer) : null;
            if (!owner) return json(res, 401, { ok: false, error: 'unauthorized' });
            const body = await readBody(req);
            if (body.expected_owner_user_id && body.expected_owner_user_id !== owner.sub)
                return json(res, 403, { ok: false, error: 'device_owner_mismatch' });
            const rpcOwner = { p_user: owner.sub, p_session: owner.session_id };
            if (url.pathname === '/device/pair/start') {
                if (body.executor !== 'remote-bridge' || body.surface !== 'tauri-windows-tray')
                    return json(res, 400, { ok: false, error: 'unsupported_surface' });
                const id = randomUUID(), secret = randomBytes(32).toString('base64url'), code = makeUserCode();
                const expires = new Date(this.now() + PAIR_TTL_MS).toISOString();
                const { data, error } = await this.admin.rpc('mcp_commander_native_pair_start', {
                    ...rpcOwner, p_pair: id, p_name: String(body.device_name || 'SEGREDO').slice(0,160),
                    p_secret_digest: digest(secret), p_code_digest: digest(code), p_expires: expires,
                });
                if (error || data !== id) return json(res, error?.code === '54000' ? 429 : 403, { ok: false, error: 'pairing_admin_required' });
                return json(res, 201, { ok: true, pair_id: id, pair_secret: secret, code, expires_at: expires });
            }
            if (typeof body.secret !== 'string' || !opaque.test(body.secret) || typeof body.id !== 'string' || !uuid.test(body.id))
                return json(res, 400, { ok: false, error: 'invalid_challenge' });
            const proof = { ...rpcOwner, p_pair: body.id, p_secret_digest: digest(body.secret) };
            // Deterministic domain-separated credentials from the high-entropy challenge secret
            // enable replay-safe delivery after a lost approval response. Never store plaintext.
            const token = createHash('sha256').update('centraldark-native-access:').update(body.secret).digest('base64url');
            const refresh = createHash('sha256').update('centraldark-native-refresh:').update(body.secret).digest('base64url');
            if (url.pathname === '/device/pair/status') {
                const { data, error } = await this.admin.rpc('mcp_commander_native_pair_status', proof);
                if (error) return json(res, 403, { status: 'denied' });
                if (data?.status !== 'approved') return json(res, 200, { status: data?.status === 'pending' ? 'pending' : 'denied' });
                const verified = await this.admin.rpc('mcp_commander_native_device_identity', {p_access_digest:digest(token)});
                if (verified.error || !verified.data || verified.data.user_id !== owner.sub || verified.data.session_id !== owner.session_id || verified.data.device_id !== data.device_id)
                    return json(res, 403, { status: 'denied' });
                return json(res, 200, { status: 'approved', token, refresh_token: refresh, device_id: data.device_id,
                    token_expires_at: data.token_expires_at, binding_mode: data.binding_mode ?? 'lease', owner_binding: 'matched' });
            }
            if (typeof body.code !== 'string' || !/^[A-F0-9]{4}-[A-F0-9]{4}$/.test(body.code))
                return json(res, 400, { ok: false, error: 'invalid_pairing_code' });
            if (body.binding_mode !== undefined && body.binding_mode !== 'lease' && body.binding_mode !== 'persistent')
                return json(res, 400, {ok:false,error:'invalid_binding_mode'});
            const approveRpc = body.binding_mode === 'persistent' ? 'mcp_commander_native_pair_approve_persistent' : 'mcp_commander_native_pair_approve';
            const { data, error } = await this.admin.rpc(approveRpc, {
                ...proof, p_code_digest: digest(body.code), p_device: randomUUID(),
                p_access_digest: digest(token), p_refresh_digest: digest(refresh),
            });
            if (error || !data?.ok || data.owner_binding !== 'matched') return json(res, 403, { ok: false, error: 'pairing_denied' });
            return json(res, 200, { ...data, status:'approved', token, refresh_token:refresh });
        }
        // Only a paired opaque device credential can receive or complete a claimed call.
        const resultRoute = /^\/device\/calls\/([a-f0-9-]{36})\/result$/i.exec(url.pathname);
        if ((req.method === 'GET' && url.pathname === '/device/calls/pending') ||
            (req.method === 'POST' && resultRoute)) {
            if (!this.admin) return json(res,503,{ok:false,error:'scoped_device_backend_not_configured'});
            const token=/^Bearer\s+(.+)$/i.exec(String(req.headers.authorization || ''))?.[1];
            if (!token || !opaque.test(token)) return json(res,401,{ok:false,error:'unauthorized'});
            const {data:identity,error}=await this.admin.rpc('mcp_commander_native_device_identity',{p_access_digest:digest(token)});
            if (error || !identity) return json(res,401,{ok:false,error:'unauthorized'});
            const args={p_user:identity.user_id,p_session:identity.session_id,p_device:identity.device_id};
            if (req.method==='GET') {
                const pending=await this.admin.rpc('mcp_commander_pending',args);
                if (pending.error) return json(res,403,{ok:false,error:'device_not_ready'});
                const rows=Array.isArray(pending.data)?pending.data:[];
                if (!rows.length) return json(res,200,{ok:true,calls:[]});
                const claimed=await this.admin.rpc('mcp_commander_claim',{...args,p_call:rows[0].call_id});
                if (claimed.error) return json(res,403,{ok:false,error:'claim_denied'});
                if (!claimed.data) return json(res,200,{ok:true,calls:[]});
                const c=claimed.data;
                if (c.device_id!==identity.device_id || c.tool_name!=='list_processes' || JSON.stringify(c.tool_args)!=='{}')
                    return json(res,403,{ok:false,error:'claim_scope_mismatch'});
                const deadline=Date.parse(c.timeout_at);
                if (!Number.isFinite(deadline) || deadline<=this.now()) return json(res,409,{ok:false,error:'claim_expired'});
                return json(res,200,{ok:true,calls:[{id:c.call_id,device_id:c.device_id,claim_id:c.claim_id,
                    tool_name:c.tool_name,tool_args:c.tool_args,timeout_at:c.timeout_at,timeout_epoch_ms:deadline}]});
            }
            const body=await readBody(req);
            if (!resultRoute || typeof body.claim_id!=='string' || !uuid.test(body.claim_id) ||
                (body.status!=='completed' && body.status!=='failed'))
                return json(res,400,{ok:false,error:'invalid_terminal_receipt'});
            const result=body.status==='completed'?body.result:null;
            if (body.status==='completed' && (result===null || result===undefined || JSON.stringify(result).length>524288))
                return json(res,400,{ok:false,error:'invalid_result'});
            const terminalError=body.status==='failed' ? 'MOTOR_EXECUTION_FAILED' : null;
            const done=await this.admin.rpc('mcp_commander_finish_once',{...args,p_call:resultRoute[1],p_claim:body.claim_id,
                p_status:body.status,p_result:result,p_error:terminalError});
            if (done.error || done.data!==true) return json(res,409,{ok:false,error:'terminal_receipt_conflict'});
            return json(res,200,{ok:true});
        }
        if (req.method === 'POST' && ['/device/heartbeat','/device/token/refresh','/device/devices/self/revoke'].includes(url.pathname)) {
            if (!this.admin) return json(res, 503, {ok:false,error:'scoped_device_backend_not_configured'});
            const token = /^Bearer\s+(.+)$/i.exec(String(req.headers.authorization || ''))?.[1];
            if (!token || !opaque.test(token)) return json(res, 401, {ok:false,error:'unauthorized'});
            const body = await readBody(req);
            if (typeof body.device_id !== 'string' || !uuid.test(body.device_id) ||
                typeof body.expected_owner_user_id !== 'string' || !uuid.test(body.expected_owner_user_id))
                return json(res, 400, {ok:false,error:'invalid_device'});
            if (url.pathname === '/device/token/refresh') {
                const next = randomBytes(32).toString('base64url'), refresh = randomBytes(32).toString('base64url');
                const {data,error} = await this.admin.rpc('mcp_commander_native_device_rotate', {
                    p_refresh_digest:digest(token),p_user:body.expected_owner_user_id,p_device:body.device_id,
                    p_new_access_digest:digest(next),p_new_refresh_digest:digest(refresh),
                });
                if (error && error.code!=='42501') return json(res,503,{ok:false,error:'refresh_unavailable'});
                if (error || !data?.ok) return json(res,401,{ok:false,error:'invalid_refresh_token'});
                return json(res,200,{...data,token:next,refresh_token:refresh});
            }
            const { data: identity, error } = await this.admin.rpc('mcp_commander_native_device_identity',{p_access_digest:digest(token)});
            if (error || !identity) return json(res,401,{ok:false,error:'unauthorized'});
            if (identity.user_id!==body.expected_owner_user_id || identity.device_id!==body.device_id)
                return json(res,403,{ok:false,error:'device_owner_mismatch'});
            const args={p_user:identity.user_id,p_session:identity.session_id,p_device:identity.device_id};
            if (url.pathname === '/device/devices/self/revoke') {
                const r=await this.admin.rpc('mcp_commander_revoke',args);
                return r.error?json(res,403,{ok:false,error:'revoke_denied'}):json(res,200,{ok:r.data===true,device_id:identity.device_id,owner_binding:'matched'});
            }
            const caps=body.capabilities && typeof body.capabilities==='object' && !Array.isArray(body.capabilities)?body.capabilities as Record<string,unknown>:{};
            // Only a verified local motor and registered native queue loop may advertise availability.
            // That is not proof a remote call has actually executed.
            const linux=identity.executor_kind==='linux-headless';
            // Linux cannot borrow a Windows readiness claim. The trusted pairing
            // record decides the platform, and the release pin is server-owned.
            const ready=linux ? !!linuxHeadlessSnapshot(caps,identity.session_id,this.headlessReleasePin) :
                caps.runtime==='tauri-rust' && caps.motor_handshake_verified===true &&
                caps.tools_list_verified===true && caps.queue_consumer_ready===true &&
                caps.granted_tool==='list_processes';
            const r=await this.admin.rpc('mcp_commander_heartbeat',{...args,p_ready:ready,p_capabilities:linux&&!ready?{runtime:'node-linux-headless'}:caps});
            return r.error||r.data!==true?json(res,403,{ok:false,error:'heartbeat_denied'}):json(res,200,{ok:true,device_id:identity.device_id,native_session_id:identity.session_id,owner_binding:'matched',queue_ready:ready,execution_ready:false});
        }
        if (req.method === 'POST' && url.pathname === '/authorize')
            return json(res, 503, { ok: false, error: 'scoped_device_grant_not_ready' });
        if (req.method === 'POST' && url.pathname === '/device/start') {
            if (this.pending.size >= MAX_PENDING) return json(res, 429, { error: 'pair_rate_limited' });
            const body = await readBody(req);
            const challenge = String(body.code_challenge || '');
            if (!opaque.test(challenge) || body.code_challenge_method !== 'S256') return json(res, 400, { error: 'invalid_pkce' });
            const item: PendingDevice = {
                deviceCode: randomBytes(32).toString('base64url'), userCode: makeUserCode(), codeChallenge: challenge,
                deviceName: String(body.device_name || 'SEGREDO').slice(0, 160), createdAt: this.now(), expiresAt: this.now() + DEVICE_TTL_MS,
            };
            this.pending.set(item.deviceCode, item);
            const authorize = new URL(`${this.supabaseUrl}/auth/v1/oauth/authorize`);
            authorize.search = new URLSearchParams({
                response_type: 'code', client_id: this.clientId, redirect_uri: `${this.publicOrigin}/oauth/callback`,
                scope: 'email', code_challenge: challenge, code_challenge_method: 'S256', state: item.deviceCode,
            }).toString();
            return json(res, 200, { device_code: item.deviceCode, user_code: item.userCode, verification_uri: authorize.origin + '/auth/v1/oauth/authorize', verification_uri_complete: authorize.href, expires_in: Math.floor(DEVICE_TTL_MS / 1000), interval: 2 });
        }
        if (req.method === 'GET' && url.pathname === '/oauth/callback') {
            const item = this.pending.get(url.searchParams.get('state') || '');
            const code = url.searchParams.get('code');
            if (!item || !code || item.expiresAt <= this.now()) {
                if (wantsOAuthHtml(req)) return sendOAuthRecoveryPage(res,400);
                return json(res, 400, { error: 'authorization_expired' });
            }
            // The callback only receives the authorization code. The original
            // PKCE verifier remains with the device and arrives during polling.
            if (item.authorizationCode || item.exchanging || item.accessToken) {
                if (wantsOAuthHtml(req)) return sendOAuthRecoveryPage(res,409);
                return json(res, 409, { error: 'authorization_already_received' });
            }
            item.authorizationCode = code;
            return json(res, 200, { ok: true, status: 'authorization_received' });
        }
        if (req.method === 'POST' && url.pathname === '/device/poll') {
            const body = await readBody(req);
            const item = this.pending.get(String(body.device_code || ''));
            if (!item || item.expiresAt <= this.now()) return json(res, 400, { error: 'expired_token' });
            if (typeof body.code_verifier !== 'string' || createHash('sha256').update(body.code_verifier).digest('base64url') !== item.codeChallenge) {
                return json(res, 400, { error: 'invalid_grant' });
            }
            if (!item.authorizationCode || item.exchanging) return json(res, 400, { error: 'authorization_pending' });
            item.exchanging = true;
            try {
                await this.exchangeCode(item, item.authorizationCode, body.code_verifier);
                if (item.expiresAt <= this.now()) {
                    if (this.admin && item.deviceId && item.userId && item.sessionId)
                        await this.admin.rpc('mcp_commander_revoke', { p_user: item.userId, p_session: item.sessionId, p_device: item.deviceId });
                    return json(res, 400, { error: 'authorization_expired' });
                }
                return json(res, 200, { access_token: item.accessToken, refresh_token: item.refreshToken, token_type: 'bearer', expires_in: Math.floor((item.expiresAt - this.now()) / 1000), device_id: item.deviceId });
            } catch {
                return json(res, 400, { error: 'oauth_exchange_or_binding_failed' });
            } finally { this.pending.delete(item.deviceCode); }
        }
        if (req.method === 'POST' && url.pathname === '/device/revoke') {
            const auth = String(req.headers.authorization || '');
            const token = /^Bearer\s+(.+)$/i.exec(auth)?.[1];
            const payload = token ? await this.verifiedIdentity(token) : null;
            if (!this.admin || !payload?.sub || !payload.session_id || !token) return json(res, 401, { error: 'unauthorized' });
            const body = await readBody(req);
            const { data, error } = await this.admin.rpc('mcp_commander_revoke', { p_user: payload.sub, p_session: payload.session_id, p_device: body.device_id });
            return error ? json(res, 403, { error: 'revoke_denied' }) : json(res, 200, { ok: data === true, device_id: body.device_id });
        }
        return json(res, 404, { error: 'not_found' });
    }

    listen(port = Number(process.env.COMMANDERMCP_HTTP_PORT || 9100), host = process.env.COMMANDERMCP_HTTP_HOST || '127.0.0.1') {
        const server = createServer((req, res) => {
            const began=Date.now();
            // Observe transport errors without retaining URL/query, headers, body or credentials.
            let path='';try{path=new URL(req.url||'/',this.publicOrigin).pathname;}catch{/* invalid URL */}
            const nativeExact=/^\/device\/(?:toolsets\/(?:pending|[^/]+\/(?:preflight|confirm))|calls\/(?:approvals|[^/]+\/(?:preflight|decide|claim|finish)))$/.test(path);
            const routeStage=path==='/api/mcp'?'transport':path==='/device/heartbeat'?'heartbeat':path==='/device/token/refresh'?'refresh':/^\/device\/(?:pair|headless)\//.test(path)?'pairing':/^\/device\/calls\//.test(path)?'queue':null;
            if(this.observability&&!nativeExact&&routeStage)res.once('finish',()=>{
                if(res.statusCode>=400)void this.observability!.error('http_gateway',{stage:routeStage,code:'HTTP_'+res.statusCode,severity:res.statusCode>=500?'error':'warning'},null,null,null,res.statusCode,Date.now()-began);
            });
            void this.handle(req,res).catch(()=>{if(!res.headersSent)json(res,500,{error:'internal_error'});else res.end();});
        });
        server.once('close', () => { void this.publicMcp?.close(); });
        return server.listen(port, host);
    }
}
