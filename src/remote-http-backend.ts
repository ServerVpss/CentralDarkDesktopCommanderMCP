import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { CommanderResourceOAuth, type ExactToolsetOptions } from './commander-resource-oauth.js';
import {CommanderExactPublicTools} from './commander-exact-public-tools.js';
import {createSupabaseExactToolAdapter} from './commander-supabase-exact-tool-adapter.js';
import {createNativeReadiness} from "./commander-native-readiness.js";
import {handleNativeToolRoutes} from "./commander-native-tool-routes.js";
import { PublicCommanderMcpTransport, createSupabaseCommanderMcpQueue } from './mcp-public-transport.js';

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
    nativeMotorManifestSha256?:string;
};

function json(res: ServerResponse, status: number, body: unknown): void {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(body));
}

function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
    return new Promise((resolve, reject) => {
        const chunks: Buffer[] = [];
        req.on('data', chunk => chunks.push(Buffer.from(chunk)));
        req.on('end', () => {
            try {
                const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
                resolve(parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {});
            } catch { reject(new Error('invalid_json')); }
        });
        req.on('error', reject);
    });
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
    private readonly admin: SupabaseClient | null;
    private readonly resourceOAuth: CommanderResourceOAuth;
    private readonly publicMcp: PublicCommanderMcpTransport | null;
    private readonly exactNativeEnabled:boolean;

    constructor(options: BackendOptions = {}) {
        this.fetchImpl = options.fetchImpl ?? fetch;
        this.now = options.now ?? Date.now;
        this.publicOrigin = options.publicOrigin ?? PUBLIC_ORIGIN;
        this.supabaseUrl = options.supabaseUrl ?? SUPABASE_ORIGIN;
        this.publishableKey = options.publishableKey ?? process.env.SUPABASE_PUBLISHABLE_KEY ?? '';
        this.serviceRoleKey = options.serviceRoleKey ?? process.env.SERVICE_ROLE_KEY
            ?? (() => { try { return readFileSync('/run/secrets/commandermcp_service_role_key', 'utf8').trim(); } catch { return ''; } })();
        this.clientId = options.clientId ?? CLIENT_ID;
        this.admin = this.serviceRoleKey ? createClient(this.supabaseUrl, this.serviceRoleKey, {
            auth: { persistSession: false, autoRefreshToken: false },
        }) : null;
        const releasePin=options.nativeMotorManifestSha256??process.env.CENTRALDARK_NATIVE_MOTOR_MANIFEST_SHA256;
        const pinnedNative=this.admin&&releasePin?createNativeReadiness(this.admin,releasePin,this.now):undefined;
        const explicit=!!options.exactReadiness&&!!options.exactToolsets;
        const exactToolsets:ExactToolsetOptions|undefined=explicit?options.exactToolsets:pinnedNative?.exactToolsets;
        const exactReadiness=explicit?options.exactReadiness:pinnedNative?.exactReadiness;
        const exactEnabled=!!this.admin&&!!exactReadiness&&!!exactToolsets;
        this.exactNativeEnabled=exactEnabled;
        this.resourceOAuth = new CommanderResourceOAuth({ admin: this.admin, publicOrigin: this.publicOrigin, exactToolsets:exactEnabled?exactToolsets:undefined,
            supabaseUrl: this.supabaseUrl, publishableKey: this.publishableKey, upstreamClientId: this.clientId, fetchImpl: this.fetchImpl, now: this.now });
        this.publicMcp = this.admin && this.publishableKey ? new PublicCommanderMcpTransport({
            authenticate: token => this.resourceOAuth.authenticate(token), queue: createSupabaseCommanderMcpQueue(this.admin),
            resource: this.resourceOAuth.resource,
            exactTools: exactEnabled ? new CommanderExactPublicTools({authenticate:token=>this.resourceOAuth.authenticate(token),...createSupabaseExactToolAdapter(this.admin,exactReadiness)}) : undefined,
            stepUpAvailable: exactEnabled&&exactToolsets ? async p=>{const set=await exactToolsets.resolvePolicySet({ownerId:p.ownerId,sessionId:p.sessionId,deviceId:p.deviceId,upstreamClientId:this.clientId});return Array.isArray(set)&&set.length>0;} : undefined,
        }) : null;
    }

    private prune(): void {
        const now = this.now();
        for (const [key, value] of this.pending) if (value.expiresAt <= now) this.pending.delete(key);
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

    private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
        this.prune();
        const url = new URL(req.url || '/', this.publicOrigin);
        if (await handleNativeToolRoutes(req,res,url,this.admin,this.exactNativeEnabled)) return;
        if (await this.resourceOAuth.handle(req, res, url)) return;
        if (url.pathname === '/api/mcp') {
            if (!this.publicMcp) return json(res, 503, { error: 'temporarily_unavailable' });
            await this.publicMcp.handle(req, res);
            return;
        }
        if (req.method === 'GET' && url.pathname === '/api/mcp-info') {
            if (!this.publishableKey) return json(res, 503, { ok: false, error: 'publishable_key_not_configured' });
            return json(res, 200, { protocol: PROTOCOL, supabaseUrl: this.supabaseUrl, supabasePublishableKey: this.publishableKey, pairingOnly: !this.publicMcp, deviceQueue: true });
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
            const ready=caps.runtime==='tauri-rust' && caps.motor_handshake_verified===true &&
                caps.tools_list_verified===true && caps.queue_consumer_ready===true &&
                caps.granted_tool==='list_processes';
            const r=await this.admin.rpc('mcp_commander_heartbeat',{...args,p_ready:ready,p_capabilities:caps});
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
            if (!item || !code || item.expiresAt <= this.now()) return json(res, 400, { error: 'authorization_expired' });
            // The callback only receives the authorization code. The original
            // PKCE verifier remains with the device and arrives during polling.
            if (item.authorizationCode || item.exchanging || item.accessToken)
                return json(res, 409, { error: 'authorization_already_received' });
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
        const server = createServer((req, res) => { void this.handle(req, res).catch(() => { if (!res.headersSent) json(res, 500, { error: 'internal_error' }); else res.end(); }); });
        server.once('close', () => { void this.publicMcp?.close(); });
        return server.listen(port, host);
    }
}
