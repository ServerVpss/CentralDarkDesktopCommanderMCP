import type { IncomingMessage } from 'node:http';

type Row = Record<string, unknown>;
export type CommanderPlanOwner = { sub: string; session_id: string };
export type CommanderPlanRpc = (name: string, args: Row) => PromiseLike<{ data: unknown; error: { code?: string } | null }>;
export type CommanderPlanResponse = { status: number; body: Row };

export const COMMANDER_PLAN_ROUTES = {
    '/device/account/plan': ['GET', 'OPTIONS'],
    '/admin/commander/plans': ['GET', 'OPTIONS'],
    '/admin/commander/plans/save': ['POST', 'OPTIONS'],
    '/admin/commander/assignments': ['POST', 'OPTIONS'],
    '/admin/commander/assignments/save': ['POST', 'OPTIONS'],
    '/admin/commander/history': ['POST', 'OPTIONS'],
} as const;
type Route = keyof typeof COMMANDER_PLAN_ROUTES;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const slug = /^[a-z0-9][a-z0-9-]{0,62}$/;
const sha256 = /^[a-f0-9]{64}$/i;
const MAX_INT = 2147483647;
const MAX_BODY_BYTES = 65536;
const MAX_TOOL_ENTRIES = 1000;

const row = (value: unknown): value is Row => value !== null && typeof value === 'object' && !Array.isArray(value);
const exact = (value: unknown, keys: string[]): value is Row => row(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.prototype.hasOwnProperty.call(value, key));
const id = (value: unknown): value is string => typeof value === 'string' && uuid.test(value);
const nullableId = (value: unknown): boolean => value === null || id(value);
const integer = (value: unknown, min = 1, max = MAX_INT): value is number =>
    typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
const nullableInteger = (value: unknown): boolean => value === null || integer(value);
const string = (value: unknown, max: number, min = 0): value is string =>
    typeof value === 'string' && value.length >= min && value.length <= max && !value.includes('\0');
const enumValue = (value: unknown, allowed: string[]): boolean => typeof value === 'string' && allowed.includes(value);
const date = (value: unknown): boolean => typeof value === 'string' && value.length <= 64 && Number.isFinite(Date.parse(value));
const toolNames = (value: unknown): boolean => Array.isArray(value) && value.length <= MAX_TOOL_ENTRIES &&
    value.every(name => string(name, 128, 1)) && new Set(value).size === value.length;

const docKeys = ['slug', 'name', 'description', 'active', 'currency', 'price_minor', 'renewal', 'monthly_limit_mode', 'monthly_call_limit', 'tool_names'];
const planKeys = ['plan_id', 'revision', ...docKeys, 'changed_at'];
const assignmentKeys = ['user_id', 'revision', 'plan_id', 'plan_revision', 'changed_at'];
const toolKeys = ['tool_name', 'effect', 'guard', 'schema_digest'];

function validDocument(value: unknown): value is Row {
    if (!exact(value, docKeys)) return false;
    const v = value;
    return typeof v.slug === 'string' && slug.test(v.slug) && string(v.name, 120, 1) && v.name.trim() === v.name &&
        string(v.description, 2000) && typeof v.active === 'boolean' && enumValue(v.currency, ['USD', 'BRL']) &&
        (v.price_minor === null || integer(v.price_minor, 0)) &&
        enumValue(v.renewal, ['month', 'year', 'lifetime', 'none']) &&
        enumValue(v.monthly_limit_mode, ['unknown', 'limited', 'unlimited']) &&
        (v.monthly_limit_mode === 'limited' ? integer(v.monthly_call_limit) : v.monthly_call_limit === null) &&
        toolNames(v.tool_names);
}

function projectPlan(value: unknown): Row | null {
    if (!row(value) || !planKeys.every(k => Object.prototype.hasOwnProperty.call(value, k)) ||
        !id(value.plan_id) || !integer(value.revision) || !date(value.changed_at)) return null;
    const document = Object.fromEntries(docKeys.map(k => [k, value[k]]));
    if (!validDocument(document)) return null;
    return Object.fromEntries(planKeys.map(k => [k, value[k]]));
}

function projectAssignment(value: unknown): Row | null {
    if (!row(value) || !assignmentKeys.every(k => Object.prototype.hasOwnProperty.call(value, k)) ||
        !id(value.user_id) || !integer(value.revision) || !date(value.changed_at) ||
        !(value.plan_id === null && value.plan_revision === null || id(value.plan_id) && integer(value.plan_revision))) return null;
    return Object.fromEntries(assignmentKeys.map(k => [k, value[k]]));
}

function projectTool(value: unknown): Row | null {
    if (!row(value) || !toolKeys.every(k => Object.prototype.hasOwnProperty.call(value, k)) ||
        !string(value.tool_name, 128, 1) || !enumValue(value.effect, ['read', 'write', 'execute']) || !string(value.guard, 128, 1) ||
        typeof value.schema_digest !== 'string' || !sha256.test(value.schema_digest)) return null;
    return Object.fromEntries(toolKeys.map(k => [k, value[k]]));
}

function projectList(value: unknown, project: (v: unknown) => Row | null, max: number): Row[] | null {
    if (!Array.isArray(value) || value.length > max) return null;
    const result: Row[] = [];
    for (const item of value) {
        const projected = project(item);
        if (!projected) return null;
        result.push(projected);
    }
    return result;
}

type RequestBody = { body: Row } | { error: CommanderPlanResponse };
const fail = (status: number, error: string): CommanderPlanResponse => ({ status, body: { ok: false, error } });
const success = (body: Row): CommanderPlanResponse => ({ status: 200, body: { ok: true, ...body } });

async function readStrictBody(req: IncomingMessage): Promise<RequestBody> {
    const type = req.headers['content-type'];
    if (typeof type !== 'string' || !/^application\/json(?:\s*;\s*charset\s*=\s*utf-8)?$/i.test(type)) {
        req.resume();
        return { error: fail(415, 'unsupported_media_type') };
    }
    const length = req.headers['content-length'];
    if (typeof length === 'string' && Number(length) > MAX_BODY_BYTES) {
        req.resume();
        return { error: fail(413, 'request_body_too_large') };
    }
    const chunks: Buffer[] = [];
    let size = 0;
    try {
        for await (const chunk of req.iterator({ destroyOnReturn: false })) {
            const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
            size += bytes.length;
            if (size > MAX_BODY_BYTES) {
                req.resume();
                return { error: fail(413, 'request_body_too_large') };
            }
            chunks.push(bytes);
        }
        const body: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks, size)));
        return row(body) ? { body } : { error: fail(400, 'invalid_json') };
    } catch {
        return { error: fail(400, 'invalid_json') };
    }
}

type RpcArgs = { name: string; args: Row; mode: 'catalog' | 'save_plan' | 'assignments' | 'save_assignment' | 'history' | 'config_history' | 'account'; limit?: number; target?: string; plan?: string };
function requestArgs(route: Route, body: Row, owner: CommanderPlanOwner): RpcArgs | null {
    const actor = { p_user_id: owner.sub, p_session_id: owner.session_id };
    switch (route) {
    case '/device/account/plan':
        return { name: 'mcp_commander_account_plan', args: actor, mode: 'account' };
    case '/admin/commander/plans':
        return { name: 'mcp_commander_admin_plan_catalog', args: actor, mode: 'catalog' };
    case '/admin/commander/plans/save': {
        if (!exact(body, ['plan_id', 'expected_revision', 'document']) || !nullableId(body.plan_id) ||
            !(body.plan_id === null ? body.expected_revision === 0 : integer(body.expected_revision)) ||
            !validDocument(body.document)) return null;
        return { name: 'mcp_commander_admin_save_plan',
            args: { ...actor, p_plan_id: body.plan_id, p_expected_revision: body.expected_revision, p_document: body.document },
            mode: 'save_plan', ...(id(body.plan_id) ? { plan: body.plan_id } : {}) };
    }
    case '/admin/commander/assignments': {
        if (!exact(body, ['after_user_id', 'limit']) || !nullableId(body.after_user_id) || !integer(body.limit, 1, 100)) return null;
        return { name: 'mcp_commander_admin_plan_assignments',
            args: { ...actor, p_after_user_id: body.after_user_id, p_limit: body.limit }, mode: 'assignments', limit: body.limit };
    }
    case '/admin/commander/assignments/save': {
        if (!exact(body, ['target_user_id', 'expected_revision', 'plan_id', 'plan_revision']) ||
            !id(body.target_user_id) || !integer(body.expected_revision, 0) ||
            !(body.plan_id === null && body.plan_revision === null || id(body.plan_id) && integer(body.plan_revision))) return null;
        return { name: 'mcp_commander_admin_save_assignment',
            args: { ...actor, p_target_user_id: body.target_user_id, p_expected_revision: body.expected_revision,
                p_plan_id: body.plan_id, p_plan_revision: body.plan_revision }, mode: 'save_assignment', target: body.target_user_id };
    }
    case '/admin/commander/history': {
        if (exact(body, ['config', 'plan_id', 'target_user_id', 'before_revision', 'limit']) &&
            body.config === true && body.plan_id === null && body.target_user_id === null &&
            nullableInteger(body.before_revision) && integer(body.limit, 1, 100)) {
            return { name: 'mcp_commander_admin_metering_history',
                args: { ...actor, p_before_revision: body.before_revision, p_limit: body.limit },
                mode: 'config_history', limit: body.limit };
        }
        if (!exact(body, ['plan_id', 'target_user_id', 'before_revision', 'limit']) ||
            !(id(body.plan_id) && body.target_user_id === null || body.plan_id === null && id(body.target_user_id)) ||
            !nullableInteger(body.before_revision) || !integer(body.limit, 1, 100)) return null;
        return { name: 'mcp_commander_admin_plan_history',
            args: { ...actor, p_plan_id: body.plan_id, p_target_user_id: body.target_user_id,
                p_before_revision: body.before_revision, p_limit: body.limit }, mode: 'history', limit: body.limit,
            ...(id(body.plan_id) ? { plan: body.plan_id } : { target: body.target_user_id as string }) };
    }
    }
}

function projectResponse(value: unknown, request: RpcArgs, owner: CommanderPlanOwner, role: unknown): Row | null {
    if (!row(value)) return null;
    switch (request.mode) {
    case 'catalog': {
        const plans = projectList(value.plans, projectPlan, 1000);
        const tools = projectList(value.tools, projectTool, MAX_TOOL_ENTRIES);
        return plans && tools ? { plans, tools } : null;
    }
    case 'save_plan': {
        const plan = projectPlan(value.plan);
        return plan && (!request.plan || plan.plan_id === request.plan) ? { plan } : null;
    }
    case 'assignments': {
        const assignments = projectList(value.assignments, projectAssignment, request.limit!);
        return assignments && typeof value.has_more === 'boolean' ? { assignments, has_more: value.has_more } : null;
    }
    case 'save_assignment': {
        const assignment = projectAssignment(value.assignment);
        return assignment && assignment.user_id === request.target ? { assignment } : null;
    }
    case 'history': {
        const history = projectList(value.history, request.plan ? projectPlan : projectAssignment, request.limit!);
        // Only the requested plan/account is returned; actor UUID is deliberately not exposed.
        return history && history.every(item => request.plan ? item.plan_id === request.plan : item.user_id === request.target)
            ? { history } : null;
    }
    case 'config_history': {
        const keys = ['version', 'enabled', 'reference_calls', 'reference_rate_micros', 'currency', 'updated_at'];
        if (value.ok !== true || value.user_id !== owner.sub || value.session_id !== owner.session_id ||
            !nullableInteger(value.next_before_revision)) return null;
        const history = projectList(value.history, candidate => {
            if (!row(candidate) || !keys.every(key => Object.prototype.hasOwnProperty.call(candidate, key)) ||
                !integer(candidate.version) || typeof candidate.enabled !== 'boolean' ||
                !integer(candidate.reference_calls, 1, 10_000_000) || !integer(candidate.reference_rate_micros, 0, 1_000_000_000) ||
                !enumValue(candidate.currency, ['USD', 'BRL']) || !date(candidate.updated_at)) return null;
            return Object.fromEntries(keys.map(key => [key, candidate[key]]));
        }, request.limit!);
        if (!history || history.some((item, i) => i > 0 && Number(history[i - 1].version) <= Number(item.version)) ||
            value.next_before_revision !== null && history.at(-1)?.version !== value.next_before_revision) return null;
        return { history, next_before_revision: value.next_before_revision };
    }
    case 'account': {
        const assignment = value.assignment === null ? null : projectAssignment(value.assignment);
        const plan = value.plan === null ? null : projectPlan(value.plan);
        if (value.assignment !== null && !assignment || value.plan !== null && !plan ||
            assignment && assignment.user_id !== owner.sub ||
            plan && (!assignment || assignment.plan_id !== plan.plan_id || assignment.plan_revision !== plan.revision) ||
            assignment?.plan_id && !plan ||
            value.role !== role || !enumValue(value.limit_mode, ['unknown', 'limited', 'unlimited']) ||
            role === 'admin' && value.limit_mode !== 'unlimited') return null;
        return { assignment, plan, role: value.role, limit_mode: value.limit_mode };
    }
    }
}

export async function handleCommanderPlanRoute(
    req: IncomingMessage, url: URL, owner: CommanderPlanOwner | null, rpc: CommanderPlanRpc | null,
): Promise<CommanderPlanResponse | null> {
    if (!Object.prototype.hasOwnProperty.call(COMMANDER_PLAN_ROUTES, url.pathname)) return null;
    const route = url.pathname as Route;
    if (url.search) return fail(400, 'unexpected_account_filter');
    if (req.method === 'OPTIONS') return { status: 204, body: {} };
    if (req.method !== COMMANDER_PLAN_ROUTES[route][0]) return fail(405, 'method_not_allowed');
    if (!rpc) return fail(503, 'account_backend_not_configured');
    if (!owner || !id(owner.sub) || !id(owner.session_id)) return fail(401, 'unauthorized');
    try {
        const binding = await rpc('mcp_validate_session_binding', { p_user_id: owner.sub, p_session_id: owner.session_id });
        if (binding.error || !row(binding.data)) return fail(503, 'account_identity_unavailable');
        if (binding.data.valid !== true || binding.data.user_id !== owner.sub || binding.data.session_id !== owner.session_id)
            return fail(401, 'unauthorized');
        const role = binding.data.role;
        if (!enumValue(role, ['admin', 'moderator', 'user'])) return fail(503, 'account_identity_unavailable');
        if (route !== '/device/account/plan' && role !== 'admin') return fail(403, 'admin_required');
        let body: Row = {};
        if (req.method === 'POST') {
            const result = await readStrictBody(req);
            if ('error' in result) return result.error;
            body = result.body;
        }
        const request = requestArgs(route, body, owner);
        if (!request) return fail(400, 'invalid_plan_request');
        const result = await rpc(request.name, request.args);
        if (result.error) {
            switch (result.error.code) {
            case '42501': return fail(403, 'forbidden');
            case '22023': return fail(400, 'invalid_plan_request');
            case '40001': return fail(409, 'revision_conflict');
            default: return fail(503, 'plan_backend_unavailable');
            }
        }
        const projected = projectResponse(result.data, request, owner, role);
        return projected ? success(projected) : fail(503, 'plan_backend_unavailable');
    } catch {
        return fail(503, 'plan_backend_unavailable');
    }
}
