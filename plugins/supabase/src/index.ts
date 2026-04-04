// ── Inlined types ────────────────────────────────────────────────────────────
interface PluginConfigField {
  key: string; label: string; type: 'string' | 'password' | 'boolean' | 'select';
  required?: boolean; secret?: boolean; service?: string; description?: string; options?: string[];
}
interface PluginConfigSchema { fields: PluginConfigField[]; setupInstructions?: string; }
interface PluginTool {
  name: string; description: string; inputSchema: Record<string, unknown>;
  handler: (input: Record<string, unknown>) => Promise<unknown>; requiresApproval?: boolean;
}
interface Plugin {
  name: string; description: string; version: string; configSchema?: PluginConfigSchema;
  initialize(conductor: Conductor): Promise<void>; isConfigured(): boolean;
  getTools(): PluginTool[]; getContext?(): Promise<string | null>;
}
interface ConfigManagerLike {
  get<T = string>(key: string): T | undefined; set(key: string, value: unknown): Promise<void>;
  getConfigDir(): string;
}
interface Conductor { getConfig(): ConfigManagerLike; }
class Keychain {
  constructor(private dir: string) {}
  async get(service: string, account: string): Promise<string | null> {
    const k = `CONDUCTOR_${service.toUpperCase()}_${account.toUpperCase().replace(/-/g, '_')}`;
    return process.env[k] ?? null;
  }
  async set(_s: string, _a: string, _v: string): Promise<void> {}
  async delete(_s: string, _a: string): Promise<void> {}
}

export class SupabasePlugin implements Plugin {
  name = 'supabase';
  description = 'Supabase database integration — query tables, insert/update/delete rows, and call RPC functions';
  version = '1.0.0';

  private keychain: Keychain | null = null;
  private configDir = '';
  private conductor: Conductor | null = null;

  configSchema: PluginConfigSchema = {
    setupInstructions: 'Find your Project URL and anon key in your Supabase project at Settings > API.',
    fields: [
      { key: 'project_url', label: 'Project URL', type: 'string', required: true, description: 'Supabase project URL (e.g. https://xxx.supabase.co)' },
      { key: 'anon_key', label: 'Anon Key', type: 'password', required: true, secret: true, service: 'supabase', description: 'Supabase anonymous/public API key' },
    ],
  };

  async initialize(conductor: Conductor): Promise<void> {
    this.configDir = conductor.getConfig().getConfigDir();
    this.keychain = new Keychain(this.configDir);
    this.conductor = conductor;
  }

  isConfigured(): boolean {
    return !!(process.env['CONDUCTOR_SUPABASE_ANON_KEY']);
  }

  private async getCredentials(): Promise<{ projectUrl: string; anonKey: string }> {
    const anonKey = await this.keychain!.get('supabase', 'anon_key');
    if (!anonKey) throw new Error('Supabase anon key not configured');
    const projectUrl = (this.conductor!.getConfig().get('supabase.project_url') ?? '').replace(/\/$/, '');
    if (!projectUrl) throw new Error('Supabase project URL not configured');
    return { projectUrl, anonKey };
  }

  private async request(path: string, method = 'GET', body?: unknown, extraHeaders?: Record<string, string>): Promise<unknown> {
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
    if (res.status === 204) return { success: true };
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Supabase API error ${res.status}: ${err}`);
    }
    return res.json();
  }

  getTools(): PluginTool[] {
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
          const { table, select = '*', filters, limit = 100, order } = input as { table: string; select?: string; filters?: string; limit?: number; order?: string };
          const params = new URLSearchParams({ select, limit: String(limit) });
          if (order) params.set('order', order);
          if (filters) {
            for (const [k, v] of new URLSearchParams(filters)) params.set(k, v);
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
          const { table, data } = input as { table: string; data: unknown };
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
          const { table, filter, data } = input as { table: string; filter: string; data: unknown };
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
          const { table, filter } = input as { table: string; filter: string };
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
          const { function_name, params } = input as { function_name: string; params?: Record<string, unknown> };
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
          const { table, filter } = input as { table: string; filter?: string };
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
