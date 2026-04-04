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

export class TrelloPlugin implements Plugin {
  name = 'trello';
  description = 'Trello board management — browse boards, lists, and cards, create and move cards';
  version = '1.0.0';

  private keychain: Keychain | null = null;
  private configDir = '';
  private conductor: Conductor | null = null;

  configSchema: PluginConfigSchema = {
    setupInstructions: 'Get your API key from https://trello.com/app-key and generate a token at the same page.',
    fields: [
      { key: 'api_key', label: 'API Key', type: 'string', required: true, description: 'Trello API key (public key from https://trello.com/app-key)' },
      { key: 'token', label: 'Token', type: 'password', required: true, secret: true, service: 'trello', description: 'Trello user token (generated from app-key page)' },
    ],
  };

  async initialize(conductor: Conductor): Promise<void> {
    this.configDir = conductor.getConfig().getConfigDir();
    this.keychain = new Keychain(this.configDir);
    this.conductor = conductor;
  }

  isConfigured(): boolean {
    return !!(process.env['CONDUCTOR_TRELLO_TOKEN']);
  }

  private async getCredentials(): Promise<{ apiKey: string; token: string }> {
    const token = await this.keychain!.get('trello', 'token');
    if (!token) throw new Error('Trello token not configured');
    const apiKey = this.conductor!.getConfig().get('trello.api_key') ?? '';
    if (!apiKey) throw new Error('Trello API key not configured');
    return { apiKey, token };
  }

  private async request(path: string, method = 'GET', body?: Record<string, string>): Promise<unknown> {
    const { apiKey, token } = await this.getCredentials();
    const url = new URL(`https://api.trello.com/1${path}`);
    url.searchParams.set('key', apiKey);
    url.searchParams.set('token', token);

    const options: RequestInit = { method };
    if (body && method !== 'GET') {
      const formData = new URLSearchParams(body);
      formData.set('key', apiKey);
      formData.set('token', token);
      options.body = formData.toString();
      options.headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
    }

    const res = await fetch(url.toString(), options);
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Trello API error ${res.status}: ${err}`);
    }
    return res.json();
  }

  getTools(): PluginTool[] {
    return [
      {
        name: 'trello_boards',
        description: 'List all Trello boards for the current user',
        inputSchema: { type: 'object', properties: {}, required: [] },
        handler: async (_input) => this.request('/members/me/boards?fields=name,desc,shortUrl,closed'),
      },
      {
        name: 'trello_board',
        description: 'Get details for a specific Trello board',
        inputSchema: {
          type: 'object',
          properties: { id: { type: 'string', description: 'Board ID or shortlink' } },
          required: ['id'],
        },
        handler: async (input) => {
          const { id } = input as { id: string };
          return this.request(`/boards/${id}?fields=name,desc,shortUrl,prefs`);
        },
      },
      {
        name: 'trello_lists',
        description: 'List all lists (columns) on a Trello board',
        inputSchema: {
          type: 'object',
          properties: { board_id: { type: 'string', description: 'Board ID' } },
          required: ['board_id'],
        },
        handler: async (input) => {
          const { board_id } = input as { board_id: string };
          return this.request(`/boards/${board_id}/lists`);
        },
      },
      {
        name: 'trello_cards',
        description: 'List cards in a Trello list',
        inputSchema: {
          type: 'object',
          properties: { list_id: { type: 'string', description: 'List ID' } },
          required: ['list_id'],
        },
        handler: async (input) => {
          const { list_id } = input as { list_id: string };
          return this.request(`/lists/${list_id}/cards`);
        },
      },
      {
        name: 'trello_card',
        description: 'Get details for a specific Trello card',
        inputSchema: {
          type: 'object',
          properties: { id: { type: 'string', description: 'Card ID' } },
          required: ['id'],
        },
        handler: async (input) => {
          const { id } = input as { id: string };
          return this.request(`/cards/${id}`);
        },
      },
      {
        name: 'trello_create_card',
        description: 'Create a new card in a Trello list',
        inputSchema: {
          type: 'object',
          properties: {
            idList: { type: 'string', description: 'List ID to create card in' },
            name: { type: 'string', description: 'Card title' },
            desc: { type: 'string', description: 'Card description (optional)' },
            due: { type: 'string', description: 'Due date in ISO 8601 format (optional)' },
            pos: { type: 'string', description: 'Position: top, bottom, or positive float', default: 'bottom' },
          },
          required: ['idList', 'name'],
        },
        requiresApproval: true,
        handler: async (input) => {
          const { idList, name, desc, due, pos = 'bottom' } = input as { idList: string; name: string; desc?: string; due?: string; pos?: string };
          const body: Record<string, string> = { idList, name, pos };
          if (desc) body['desc'] = desc;
          if (due) body['due'] = due;
          return this.request('/cards', 'POST', body);
        },
      },
      {
        name: 'trello_move_card',
        description: 'Move a Trello card to a different list',
        inputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string', description: 'Card ID' },
            idList: { type: 'string', description: 'Target list ID' },
            pos: { type: 'string', description: 'Position in new list: top, bottom, or positive float', default: 'bottom' },
          },
          required: ['id', 'idList'],
        },
        requiresApproval: true,
        handler: async (input) => {
          const { id, idList, pos = 'bottom' } = input as { id: string; idList: string; pos?: string };
          return this.request(`/cards/${id}`, 'PUT', { idList, pos });
        },
      },
    ];
  }
}

export default new TrelloPlugin();
