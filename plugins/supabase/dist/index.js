class Keychain {
    dir;
    constructor(dir) {
        this.dir = dir;
    }
    async get(service, account) {
        const k = `CONDUCTOR_${service.toUpperCase()}_${account.toUpperCase().replace(/-/g, '_')}`;
        return process.env[k] ?? null;
    }
    async set(_s, _a, _v) { }
    async delete(_s, _a) { }
}
export class SupabasePlugin {
    name = 'supabase';
    description = 'Supabase database integration — query tables, insert/update/delete rows, and call RPC functions';
    version = '1.0.0';
    keychain = null;
    configDir = '';
    conductor = null;
    configSchema = {
        setupInstructions: 'Find your Project URL and anon key in your Supabase project at Settings > API.',
        fields: [
            { key: 'project_url', label: 'Project URL', type: 'string', required: true, description: 'Supabase project URL (e.g. https://xxx.supabase.co)' },
            { key: 'anon_key', label: 'Anon Key', type: 'password', required: true, secret: true, service: 'supabase', description: 'Supabase anonymous/public API key' },
        ],
    };
    async initialize(conductor) {
        this.configDir = conductor.getConfig().getConfigDir();
        this.keychain = new Keychain(this.configDir);
        this.conductor = conductor;
    }
    isConfigured() {
        return !!(process.env['CONDUCTOR_SUPABASE_ANON_KEY']);
    }
    async getCredentials() {
        const anonKey = await this.keychain.get('supabase', 'anon_key');
        if (!anonKey)
            throw new Error('Supabase anon key not configured');
        const projectUrl = (this.conductor.getConfig().get('supabase.project_url') ?? '').replace(/\/$/, '');
        if (!projectUrl)
            throw new Error('Supabase project URL not configured');
        return { projectUrl, anonKey };
    }
    async request(path, method = 'GET', body, extraHeaders) {
        const { projectUrl, anonKey } = await this.getCredentials();
        const res = await fetch(`${projectUrl}/rest/v1${path}`, {
            method,
            headers: {
                'apikey': anonKey,
                'Authorization': `Bearer ${anonKey}`,
                'Content-Type': 'application/json',
                'Prefer': method === 'POST' ? 'return=representation' : 'return=minimal',
                ...extraHeaders,
            },
            body: body ? JSON.stringify(body) : undefined,
        });
        if (res.status === 204)
            return { success: true };
        if (!res.ok) {
            const err = await res.text();
            throw new Error(`Supabase API error ${res.status}: ${err}`);
        }
        return res.json();
    }
    getTools() {
        return [
            {
                name: 'supabase_query',
                description: 'Query a Supabase table with optional PostgREST filters',
                inputSchema: {
                    type: 'object',
                    properties: {
                        table: { type: 'string', description: 'Table name' },
                        select: { type: 'string', description: 'Column selection (default: *)', default: '*' },
                        filters: { type: 'string', description: 'Query string filters (e.g. age=gte.18&status=eq.active)' },
                        limit: { type: 'number', description: 'Max rows to return', default: 100 },
                        order: { type: 'string', description: 'Order clause (e.g. created_at.desc)' },
                    },
                    required: ['table'],
                },
                handler: async (input) => {
                    const { table, select = '*', filters, limit = 100, order } = input;
                    const params = new URLSearchParams({ select, limit: String(limit) });
                    if (order)
                        params.set('order', order);
                    if (filters) {
                        for (const [k, v] of new URLSearchParams(filters))
                            params.set(k, v);
                    }
                    return this.request(`/${table}?${params}`);
                },
            },
            {
                name: 'supabase_insert',
                description: 'Insert row(s) into a Supabase table',
                inputSchema: {
                    type: 'object',
                    properties: {
                        table: { type: 'string', description: 'Table name' },
                        data: { type: 'object', description: 'Row data object or array of objects to insert' },
                    },
                    required: ['table', 'data'],
                },
                requiresApproval: true,
                handler: async (input) => {
                    const { table, data } = input;
                    return this.request(`/${table}`, 'POST', data, { 'Prefer': 'return=representation' });
                },
            },
            {
                name: 'supabase_update',
                description: 'Update rows in a Supabase table matching a filter',
                inputSchema: {
                    type: 'object',
                    properties: {
                        table: { type: 'string', description: 'Table name' },
                        filter: { type: 'string', description: 'Filter query string (e.g. id=eq.123)' },
                        data: { type: 'object', description: 'Fields to update' },
                    },
                    required: ['table', 'filter', 'data'],
                },
                requiresApproval: true,
                handler: async (input) => {
                    const { table, filter, data } = input;
                    return this.request(`/${table}?${filter}`, 'PATCH', data, { 'Prefer': 'return=representation' });
                },
            },
            {
                name: 'supabase_delete',
                description: 'Delete rows from a Supabase table matching a filter',
                inputSchema: {
                    type: 'object',
                    properties: {
                        table: { type: 'string', description: 'Table name' },
                        filter: { type: 'string', description: 'Filter query string (e.g. id=eq.123)' },
                    },
                    required: ['table', 'filter'],
                },
                requiresApproval: true,
                handler: async (input) => {
                    const { table, filter } = input;
                    return this.request(`/${table}?${filter}`, 'DELETE');
                },
            },
            {
                name: 'supabase_rpc',
                description: 'Call a Supabase Postgres RPC function',
                inputSchema: {
                    type: 'object',
                    properties: {
                        function_name: { type: 'string', description: 'Name of the Postgres function' },
                        params: { type: 'object', description: 'Function parameters (optional)' },
                    },
                    required: ['function_name'],
                },
                handler: async (input) => {
                    const { function_name, params } = input;
                    return this.request(`/rpc/${function_name}`, 'POST', params ?? {});
                },
            },
            {
                name: 'supabase_tables',
                description: 'List tables in the Supabase public schema',
                inputSchema: { type: 'object', properties: {}, required: [] },
                handler: async (_input) => {
                    return this.request('/information_schema.tables?select=table_name,table_type&table_schema=eq.public');
                },
            },
            {
                name: 'supabase_count',
                description: 'Count rows in a Supabase table, with optional filter',
                inputSchema: {
                    type: 'object',
                    properties: {
                        table: { type: 'string', description: 'Table name' },
                        filter: { type: 'string', description: 'Optional filter query string' },
                    },
                    required: ['table'],
                },
                handler: async (input) => {
                    const { table, filter } = input;
                    const query = filter ? `${table}?${filter}&select=count` : `${table}?select=count`;
                    return this.request(`/${query}`, 'GET', undefined, {
                        'Prefer': 'count=exact',
                        'Range-Unit': 'items',
                    });
                },
            },
        ];
    }
}
export default new SupabasePlugin();
