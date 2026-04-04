/**
 * Airtable Plugin — Conductor
 * Read and write Airtable bases, tables, and records.
 */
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
const AIRTABLE_API = 'https://api.airtable.com/v0';
const AIRTABLE_META = 'https://api.airtable.com/v0/meta';
export class AirtablePlugin {
    name = 'airtable';
    description = 'Airtable database — read, search, create, update, and delete records';
    version = '1.0.0';
    keychain;
    config;
    configSchema = {
        fields: [
            { key: 'api_key', label: 'Airtable Personal Access Token', type: 'password', required: true, secret: true, service: 'airtable', description: 'Personal access token from https://airtable.com/create/tokens' },
            { key: 'base_id', label: 'Default Base ID (optional)', type: 'string', required: false, service: 'airtable', description: 'Default base ID (appXXXXXX) — can be overridden per tool call' },
        ],
        setupInstructions: 'Create a Personal Access Token at https://airtable.com/create/tokens with data.records:read and data.records:write scopes.',
    };
    async initialize(conductor) {
        this.keychain = new Keychain(conductor.getConfig().getConfigDir());
        this.config = conductor.getConfig();
    }
    isConfigured() { return true; }
    async getToken() {
        const token = await this.keychain.get('airtable', 'api_key');
        if (!token)
            throw new Error('Airtable API key not configured. Run: conductor airtable setup');
        return token;
    }
    async atFetch(path, options = {}) {
        const token = await this.getToken();
        const res = await fetch(path, {
            ...options,
            headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
                ...(options.headers ?? {}),
            },
        });
        const text = await res.text();
        if (!res.ok)
            throw new Error(`Airtable HTTP ${res.status}: ${text}`);
        return JSON.parse(text);
    }
    resolveBase(base_id) {
        const b = base_id ?? this.config.get('airtable.base_id');
        if (!b)
            throw new Error('No base_id provided. Pass base_id parameter or configure a default.');
        return b;
    }
    getTools() {
        return [
            {
                name: 'airtable_bases',
                description: 'List all accessible Airtable bases',
                inputSchema: { type: 'object', properties: {} },
                handler: async () => {
                    const data = await this.atFetch(`${AIRTABLE_META}/bases`);
                    return { count: data.bases.length, bases: data.bases.map((b) => ({ id: b.id, name: b.name, permissionLevel: b.permissionLevel })) };
                },
            },
            {
                name: 'airtable_tables',
                description: 'List all tables in an Airtable base',
                inputSchema: {
                    type: 'object',
                    properties: { base_id: { type: 'string', description: 'Base ID (appXXXXXX)' } },
                },
                handler: async ({ base_id }) => {
                    const bid = this.resolveBase(base_id);
                    const data = await this.atFetch(`${AIRTABLE_META}/bases/${bid}/tables`);
                    return {
                        count: data.tables.length,
                        tables: data.tables.map((t) => ({
                            id: t.id, name: t.name, description: t.description ?? null,
                            fields: t.fields.map((f) => ({ id: f.id, name: f.name, type: f.type })),
                        })),
                    };
                },
            },
            {
                name: 'airtable_records',
                description: 'List records from an Airtable table',
                inputSchema: {
                    type: 'object',
                    properties: {
                        base_id: { type: 'string', description: 'Base ID (optional if default configured)' },
                        table: { type: 'string', description: 'Table name or ID' },
                        max_records: { type: 'number', description: 'Max records to return (default 50)' },
                        view: { type: 'string', description: 'View name or ID (optional)' },
                        fields: { type: 'array', items: { type: 'string' }, description: 'Field names to return (optional, returns all if omitted)' },
                    },
                    required: ['table'],
                },
                handler: async ({ base_id, table, max_records = 50, view, fields }) => {
                    const bid = this.resolveBase(base_id);
                    const params = new URLSearchParams({ maxRecords: String(max_records) });
                    if (view)
                        params.set('view', view);
                    if (fields?.length)
                        fields.forEach((f) => params.append('fields[]', f));
                    const data = await this.atFetch(`${AIRTABLE_API}/${bid}/${encodeURIComponent(table)}?${params}`);
                    return { count: data.records.length, records: data.records };
                },
            },
            {
                name: 'airtable_record',
                description: 'Get a single Airtable record by ID',
                inputSchema: {
                    type: 'object',
                    properties: {
                        base_id: { type: 'string', description: 'Base ID (optional if default configured)' },
                        table: { type: 'string', description: 'Table name or ID' },
                        record_id: { type: 'string', description: 'Record ID (recXXXXXX)' },
                    },
                    required: ['table', 'record_id'],
                },
                handler: async ({ base_id, table, record_id }) => {
                    const bid = this.resolveBase(base_id);
                    return await this.atFetch(`${AIRTABLE_API}/${bid}/${encodeURIComponent(table)}/${record_id}`);
                },
            },
            {
                name: 'airtable_create_record',
                description: 'Create a new record in an Airtable table',
                inputSchema: {
                    type: 'object',
                    properties: {
                        base_id: { type: 'string', description: 'Base ID (optional if default configured)' },
                        table: { type: 'string', description: 'Table name or ID' },
                        fields: { type: 'object', description: 'Field name → value mapping' },
                    },
                    required: ['table', 'fields'],
                },
                handler: async ({ base_id, table, fields }) => {
                    const bid = this.resolveBase(base_id);
                    return await this.atFetch(`${AIRTABLE_API}/${bid}/${encodeURIComponent(table)}`, {
                        method: 'POST',
                        body: JSON.stringify({ fields }),
                    });
                },
            },
            {
                name: 'airtable_update_record',
                description: 'Update fields on an existing Airtable record (PATCH — only provided fields are updated)',
                inputSchema: {
                    type: 'object',
                    properties: {
                        base_id: { type: 'string', description: 'Base ID (optional if default configured)' },
                        table: { type: 'string', description: 'Table name or ID' },
                        record_id: { type: 'string', description: 'Record ID (recXXXXXX)' },
                        fields: { type: 'object', description: 'Fields to update' },
                    },
                    required: ['table', 'record_id', 'fields'],
                },
                handler: async ({ base_id, table, record_id, fields }) => {
                    const bid = this.resolveBase(base_id);
                    return await this.atFetch(`${AIRTABLE_API}/${bid}/${encodeURIComponent(table)}/${record_id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ fields }),
                    });
                },
            },
            {
                name: 'airtable_delete_record',
                description: 'Delete a record from an Airtable table',
                inputSchema: {
                    type: 'object',
                    properties: {
                        base_id: { type: 'string', description: 'Base ID (optional if default configured)' },
                        table: { type: 'string', description: 'Table name or ID' },
                        record_id: { type: 'string', description: 'Record ID (recXXXXXX)' },
                    },
                    required: ['table', 'record_id'],
                },
                requiresApproval: true,
                handler: async ({ base_id, table, record_id }) => {
                    const bid = this.resolveBase(base_id);
                    const data = await this.atFetch(`${AIRTABLE_API}/${bid}/${encodeURIComponent(table)}/${record_id}`, { method: 'DELETE' });
                    return { deleted: data.deleted, id: data.id };
                },
            },
            {
                name: 'airtable_search',
                description: 'Search records in an Airtable table using a filter formula',
                inputSchema: {
                    type: 'object',
                    properties: {
                        base_id: { type: 'string', description: 'Base ID (optional if default configured)' },
                        table: { type: 'string', description: 'Table name or ID' },
                        formula: { type: 'string', description: 'Airtable filter formula e.g. {Status}="Done" or SEARCH("keyword",{Name})' },
                        max_records: { type: 'number', description: 'Max records to return (default 25)' },
                    },
                    required: ['table', 'formula'],
                },
                handler: async ({ base_id, table, formula, max_records = 25 }) => {
                    const bid = this.resolveBase(base_id);
                    const params = new URLSearchParams({
                        filterByFormula: formula,
                        maxRecords: String(max_records),
                    });
                    const data = await this.atFetch(`${AIRTABLE_API}/${bid}/${encodeURIComponent(table)}?${params}`);
                    return { count: data.records.length, records: data.records };
                },
            },
        ];
    }
}
