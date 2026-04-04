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

export class RedisPlugin implements Plugin {
  name = 'redis';
  description = 'Upstash Redis REST API — get, set, delete keys and work with hashes and lists';
  version = '1.0.0';

  private keychain: Keychain | null = null;
  private configDir = '';
  private conductor: Conductor | null = null;

  configSchema: PluginConfigSchema = {
    setupInstructions: 'Create a Redis database at https://console.upstash.com/ and copy the REST URL and REST Token.',
    fields: [
      { key: 'url', label: 'REST URL', type: 'string', required: true, description: 'Upstash Redis REST URL (e.g. https://your-db.upstash.io)' },
      { key: 'token', label: 'REST Token', type: 'password', required: true, secret: true, service: 'redis', description: 'Upstash Redis REST Token' },
    ],
  };

  async initialize(conductor: Conductor): Promise<void> {
    this.configDir = conductor.getConfig().getConfigDir();
    this.keychain = new Keychain(this.configDir);
    this.conductor = conductor;
  }

  isConfigured(): boolean {
    return !!(process.env['CONDUCTOR_REDIS_TOKEN']);
  }

  private async getCredentials(): Promise<{ url: string; token: string }> {
    const token = await this.keychain!.get('redis', 'token');
    if (!token) throw new Error('Redis token not configured');
    const url = this.conductor!.getConfig().get('redis.url') ?? '';
    if (!url) throw new Error('Redis URL not configured');
    return { url: url.replace(/\/$/, ''), token };
  }

  private async command(...args: (string | number)[]): Promise<unknown> {
    const { url, token } = await this.getCredentials();
    const path = args.map(a => encodeURIComponent(String(a))).join('/');
    const res = await fetch(`${url}/${path}`, {
      method: 'GET',
      headers: { 'Authorization': `Bearer ${token}` },
    });
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Redis error ${res.status}: ${err}`);
    }
    return res.json();
  }

  private async post(body: unknown): Promise<unknown> {
    const { url, token } = await this.getCredentials();
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Redis error ${res.status}: ${err}`);
    }
    return res.json();
  }

  getTools(): PluginTool[] {
    return [
      {
        name: 'redis_get',
        description: 'Get the value of a Redis key',
        inputSchema: {
          type: 'object',
          properties: { key: { type: 'string', description: 'Redis key to get' } },
          required: ['key'],
        },
        handler: async (input) => {
          const { key } = input as { key: string };
          return this.command('get', key);
        },
      },
      {
        name: 'redis_set',
        description: 'Set a Redis key to a value, with optional expiry',
        inputSchema: {
          type: 'object',
          properties: {
            key: { type: 'string', description: 'Redis key' },
            value: { type: 'string', description: 'Value to set' },
            ex: { type: 'number', description: 'Expiry in seconds (optional)' },
          },
          required: ['key', 'value'],
        },
        requiresApproval: true,
        handler: async (input) => {
          const { key, value, ex } = input as { key: string; value: string; ex?: number };
          const args: (string | number)[] = ['set', key, value];
          if (ex) { args.push('ex', ex); }
          return this.command(...args);
        },
      },
      {
        name: 'redis_del',
        description: 'Delete a Redis key',
        inputSchema: {
          type: 'object',
          properties: { key: { type: 'string', description: 'Redis key to delete' } },
          required: ['key'],
        },
        requiresApproval: true,
        handler: async (input) => {
          const { key } = input as { key: string };
          return this.command('del', key);
        },
      },
      {
        name: 'redis_keys',
        description: 'List Redis keys matching a pattern',
        inputSchema: {
          type: 'object',
          properties: { pattern: { type: 'string', description: 'Key pattern (e.g. user:*, defaults to *)', default: '*' } },
          required: [],
        },
        handler: async (input) => {
          const { pattern = '*' } = input as { pattern?: string };
          return this.command('keys', pattern);
        },
      },
      {
        name: 'redis_hget',
        description: 'Get a field value from a Redis hash',
        inputSchema: {
          type: 'object',
          properties: {
            key: { type: 'string', description: 'Hash key' },
            field: { type: 'string', description: 'Field name' },
          },
          required: ['key', 'field'],
        },
        handler: async (input) => {
          const { key, field } = input as { key: string; field: string };
          return this.command('hget', key, field);
        },
      },
      {
        name: 'redis_hset',
        description: 'Set a field in a Redis hash',
        inputSchema: {
          type: 'object',
          properties: {
            key: { type: 'string', description: 'Hash key' },
            field: { type: 'string', description: 'Field name' },
            value: { type: 'string', description: 'Field value' },
          },
          required: ['key', 'field', 'value'],
        },
        requiresApproval: true,
        handler: async (input) => {
          const { key, field, value } = input as { key: string; field: string; value: string };
          return this.command('hset', key, field, value);
        },
      },
      {
        name: 'redis_hgetall',
        description: 'Get all fields and values from a Redis hash',
        inputSchema: {
          type: 'object',
          properties: { key: { type: 'string', description: 'Hash key' } },
          required: ['key'],
        },
        handler: async (input) => {
          const { key } = input as { key: string };
          return this.command('hgetall', key);
        },
      },
      {
        name: 'redis_lpush',
        description: 'Push values to the head of a Redis list',
        inputSchema: {
          type: 'object',
          properties: {
            key: { type: 'string', description: 'List key' },
            values: { type: 'array', items: { type: 'string' }, description: 'Values to push' },
          },
          required: ['key', 'values'],
        },
        requiresApproval: true,
        handler: async (input) => {
          const { key, values } = input as { key: string; values: string[] };
          return this.command('lpush', key, ...values);
        },
      },
      {
        name: 'redis_lrange',
        description: 'Get a range of elements from a Redis list',
        inputSchema: {
          type: 'object',
          properties: {
            key: { type: 'string', description: 'List key' },
            start: { type: 'number', description: 'Start index (0-based)', default: 0 },
            stop: { type: 'number', description: 'Stop index (-1 for last element)', default: -1 },
          },
          required: ['key'],
        },
        handler: async (input) => {
          const { key, start = 0, stop = -1 } = input as { key: string; start?: number; stop?: number };
          return this.command('lrange', key, start, stop);
        },
      },
      {
        name: 'redis_incr',
        description: 'Increment a Redis integer key by 1',
        inputSchema: {
          type: 'object',
          properties: { key: { type: 'string', description: 'Redis key to increment' } },
          required: ['key'],
        },
        requiresApproval: true,
        handler: async (input) => {
          const { key } = input as { key: string };
          return this.command('incr', key);
        },
      },
    ];
  }
}

export default new RedisPlugin();
