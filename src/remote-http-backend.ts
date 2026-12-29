import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const PUBLIC_ORIGIN = 'https://mcp.centralldark.com';
const SUPABASE_ORIGIN = 'https://supabase.centralldark.com';
const PROTOCOL = 'centraldark-device-v1';
const CLIENT_ID = 'd8ba9ce9-38f1-4c0f-bd81-208fb15a52aa';
const DEVICE_TTL_MS = 10 * 60 * 1000;
const opaque = /^[A-Za-z0-9_-]{32,128}$/;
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
};

type BackendOptions = {
    fetchImpl?: typeof fetch;
    now?: () => number;
    publicOrigin?: string;
    supabaseUrl?: string;
    publishableKey?: string;
    serviceRoleKey?: string;
    clientId?: string;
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
        const payload = tokenPayload(tokens.access_token);
        if (!payload?.sub || !payload.session_id || !uuid.test(payload.sub) || !uuid.test(payload.session_id)) throw new Error('oauth_session_claims_invalid');
        item.accessToken = tokens.access_token;
        item.refreshToken = tokens.refresh_token;
        item.userId = payload.sub;
        item.sessionId = payload.session_id;
        await this.bindDevice(item);
    }

    private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
        this.prune();
        const url = new URL(req.url || '/', this.publicOrigin);
        if (req.method === 'GET' && url.pathname === '/api/mcp-info') {
            if (!this.publishableKey) return json(res, 503, { ok: false, error: 'publishable_key_not_configured' });
            return json(res, 200, { protocol: PROTOCOL, supabaseUrl: this.supabaseUrl, supabasePublishableKey: this.publishableKey, pairingOnly: true });
        }
        if (req.method === 'POST' && url.pathname === '/device/start') {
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
            try { await this.exchangeCode(item, code, item.codeChallenge); return json(res, 200, { ok: true, device_id: item.deviceId }); }
            catch (error) { return json(res, 400, { error: error instanceof Error ? error.message : 'oauth_callback_failed' }); }
        }
        if (req.method === 'POST' && url.pathname === '/device/poll') {
            const body = await readBody(req);
            const item = this.pending.get(String(body.device_code || ''));
            if (!item || item.expiresAt <= this.now()) return json(res, 400, { error: 'expired_token' });
            if (typeof body.code_verifier !== 'string' || createHash('sha256').update(body.code_verifier).digest('base64url') !== item.codeChallenge) {
                return json(res, 400, { error: 'invalid_grant' });
            }
            if (!item.accessToken) return json(res, 400, { error: 'authorization_pending' });
            this.pending.delete(item.deviceCode);
            return json(res, 200, { access_token: item.accessToken, refresh_token: item.refreshToken, token_type: 'bearer', expires_in: Math.floor((item.expiresAt - this.now()) / 1000), device_id: item.deviceId });
        }
        if (req.method === 'POST' && url.pathname === '/device/revoke') {
            const auth = String(req.headers.authorization || '');
            const token = /^Bearer\s+(.+)$/i.exec(auth)?.[1];
            const payload = token ? tokenPayload(token) : null;
            if (!this.admin || !payload?.sub || !payload.session_id || !token) return json(res, 401, { error: 'unauthorized' });
            const body = await readBody(req);
            const { data, error } = await this.admin.rpc('mcp_commander_revoke', { p_user: payload.sub, p_session: payload.session_id, p_device: body.device_id });
            return error ? json(res, 403, { error: 'revoke_denied' }) : json(res, 200, { ok: data === true, device_id: body.device_id });
        }
        return json(res, 404, { error: 'not_found' });
    }

    listen(port = Number(process.env.COMMANDERMCP_HTTP_PORT || 9100), host = process.env.COMMANDERMCP_HTTP_HOST || '127.0.0.1') {
        return createServer((req, res) => { void this.handle(req, res).catch(() => json(res, 500, { error: 'internal_error' })); }).listen(port, host);
    }
}
