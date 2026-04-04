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

export class FigmaPlugin implements Plugin {
  name = 'figma';
  description = 'Figma design tool integration — browse files, comments, and export assets';
  version = '1.0.0';

  private keychain: Keychain | null = null;
  private configDir = '';

  configSchema: PluginConfigSchema = {
    setupInstructions: 'Get your Figma access token from https://www.figma.com/settings under Personal access tokens.',
    fields: [
      { key: 'access_token', label: 'Figma Access Token', type: 'password', required: true, secret: true, service: 'figma', description: 'Personal access token from Figma settings' },
      { key: 'team_id', label: 'Team ID', type: 'string', required: false, description: 'Your Figma team ID (optional, for listing projects)' },
    ],
  };

  async initialize(conductor: Conductor): Promise<void> {
    this.configDir = conductor.getConfig().getConfigDir();
    this.keychain = new Keychain(this.configDir);
  }

  isConfigured(): boolean {
    return !!(process.env['CONDUCTOR_FIGMA_ACCESS_TOKEN']);
  }

  private async getToken(): Promise<string> {
    const token = await this.keychain!.get('figma', 'access_token');
    if (!token) throw new Error('Figma access token not configured');
    return token;
  }

  private async request(path: string, method = 'GET', body?: unknown): Promise<unknown> {
    const token = await this.getToken();
    const res = await fetch(`https://api.figma.com/v1${path}`, {
      method,
      headers: {
        'X-Figma-Token': token,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Figma API error ${res.status}: ${err}`);
    }
    return res.json();
  }

  getTools(): PluginTool[] {
    return [
      {
        name: 'figma_me',
        description: 'Get the authenticated Figma user profile',
        inputSchema: { type: 'object', properties: {}, required: [] },
        handler: async (_input) => this.request('/me'),
      },
      {
        name: 'figma_file',
        description: 'Get Figma file metadata, pages, and components by file key',
        inputSchema: {
          type: 'object',
          properties: { file_key: { type: 'string', description: 'The Figma file key (from URL)' } },
          required: ['file_key'],
        },
        handler: async (input) => {
          const { file_key } = input as { file_key: string };
          return this.request(`/files/${file_key}`);
        },
      },
      {
        name: 'figma_file_nodes',
        description: 'Get specific node details from a Figma file',
        inputSchema: {
          type: 'object',
          properties: {
            file_key: { type: 'string', description: 'The Figma file key' },
            ids: { type: 'string', description: 'Comma-separated node IDs' },
          },
          required: ['file_key', 'ids'],
        },
        handler: async (input) => {
          const { file_key, ids } = input as { file_key: string; ids: string };
          return this.request(`/files/${file_key}/nodes?ids=${encodeURIComponent(ids)}`);
        },
      },
      {
        name: 'figma_comments',
        description: 'List comments on a Figma file',
        inputSchema: {
          type: 'object',
          properties: { file_key: { type: 'string', description: 'The Figma file key' } },
          required: ['file_key'],
        },
        handler: async (input) => {
          const { file_key } = input as { file_key: string };
          return this.request(`/files/${file_key}/comments`);
        },
      },
      {
        name: 'figma_add_comment',
        description: 'Add a comment to a Figma file',
        inputSchema: {
          type: 'object',
          properties: {
            file_key: { type: 'string', description: 'The Figma file key' },
            message: { type: 'string', description: 'Comment text' },
            client_meta: { type: 'object', description: 'Optional position metadata' },
          },
          required: ['file_key', 'message'],
        },
        requiresApproval: true,
        handler: async (input) => {
          const { file_key, message, client_meta } = input as { file_key: string; message: string; client_meta?: unknown };
          return this.request(`/files/${file_key}/comments`, 'POST', { message, client_meta });
        },
      },
      {
        name: 'figma_projects',
        description: 'List projects in a Figma team',
        inputSchema: {
          type: 'object',
          properties: { team_id: { type: 'string', description: 'Figma team ID' } },
          required: ['team_id'],
        },
        handler: async (input) => {
          const { team_id } = input as { team_id: string };
          return this.request(`/teams/${team_id}/projects`);
        },
      },
      {
        name: 'figma_image',
        description: 'Export Figma nodes as images (PNG by default)',
        inputSchema: {
          type: 'object',
          properties: {
            file_key: { type: 'string', description: 'The Figma file key' },
            ids: { type: 'string', description: 'Comma-separated node IDs to export' },
            format: { type: 'string', description: 'Export format: png, jpg, svg, pdf', default: 'png' },
            scale: { type: 'number', description: 'Export scale (1-4)', default: 1 },
          },
          required: ['file_key', 'ids'],
        },
        handler: async (input) => {
          const { file_key, ids, format = 'png', scale = 1 } = input as { file_key: string; ids: string; format?: string; scale?: number };
          return this.request(`/images/${file_key}?ids=${encodeURIComponent(ids)}&format=${format}&scale=${scale}`);
        },
      },
    ];
  }
}

export default new FigmaPlugin();
