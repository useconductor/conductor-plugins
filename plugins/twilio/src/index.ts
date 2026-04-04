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

export class TwilioPlugin implements Plugin {
  name = 'twilio';
  description = 'Twilio SMS and calling integration — send messages and manage communications';
  version = '1.0.0';

  private keychain: Keychain | null = null;
  private configDir = '';
  private conductor: Conductor | null = null;

  configSchema: PluginConfigSchema = {
    setupInstructions: 'Get your Account SID and Auth Token from the Twilio Console at https://console.twilio.com/',
    fields: [
      { key: 'account_sid', label: 'Account SID', type: 'string', required: true, description: 'Twilio Account SID (starts with AC)' },
      { key: 'auth_token', label: 'Auth Token', type: 'password', required: true, secret: true, service: 'twilio', description: 'Twilio Auth Token' },
      { key: 'from_number', label: 'From Phone Number', type: 'string', required: true, description: 'Your Twilio phone number in E.164 format (e.g. +15551234567)' },
    ],
  };

  async initialize(conductor: Conductor): Promise<void> {
    this.configDir = conductor.getConfig().getConfigDir();
    this.keychain = new Keychain(this.configDir);
    this.conductor = conductor;
  }

  isConfigured(): boolean {
    return !!(process.env['CONDUCTOR_TWILIO_AUTH_TOKEN']);
  }

  private async getCredentials(): Promise<{ accountSid: string; authToken: string; fromNumber: string }> {
    const authToken = await this.keychain!.get('twilio', 'auth_token');
    if (!authToken) throw new Error('Twilio auth token not configured');
    const accountSid = this.conductor!.getConfig().get('twilio.account_sid') ?? '';
    if (!accountSid) throw new Error('Twilio Account SID not configured');
    const fromNumber = this.conductor!.getConfig().get('twilio.from_number') ?? '';
    return { accountSid, authToken, fromNumber };
  }

  private async request(path: string, method = 'GET', formData?: Record<string, string>): Promise<unknown> {
    const { accountSid, authToken } = await this.getCredentials();
    const baseUrl = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}`;
    const credentials = Buffer.from(`${accountSid}:${authToken}`).toString('base64');

    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        'Authorization': `Basic ${credentials}`,
        'Content-Type': method === 'POST' ? 'application/x-www-form-urlencoded' : 'application/json',
      },
      body: formData ? new URLSearchParams(formData).toString() : undefined,
    });
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Twilio API error ${res.status}: ${err}`);
    }
    return res.json();
  }

  getTools(): PluginTool[] {
    return [
      {
        name: 'twilio_send_sms',
        description: 'Send an SMS message via Twilio',
        inputSchema: {
          type: 'object',
          properties: {
            to: { type: 'string', description: 'Recipient phone number in E.164 format (e.g. +15551234567)' },
            body: { type: 'string', description: 'SMS message text' },
            from: { type: 'string', description: 'Override sender number (defaults to configured from_number)' },
          },
          required: ['to', 'body'],
        },
        requiresApproval: true,
        handler: async (input) => {
          const { to, body, from } = input as { to: string; body: string; from?: string };
          const { fromNumber } = await this.getCredentials();
          return this.request('/Messages.json', 'POST', {
            To: to,
            From: from ?? fromNumber,
            Body: body,
          });
        },
      },
      {
        name: 'twilio_messages',
        description: 'List recent SMS messages',
        inputSchema: {
          type: 'object',
          properties: { page_size: { type: 'number', description: 'Number of messages to return', default: 20 } },
          required: [],
        },
        handler: async (input) => {
          const { page_size = 20 } = input as { page_size?: number };
          return this.request(`/Messages.json?PageSize=${page_size}`);
        },
      },
      {
        name: 'twilio_message',
        description: 'Get details of a single Twilio message by SID',
        inputSchema: {
          type: 'object',
          properties: { sid: { type: 'string', description: 'Message SID' } },
          required: ['sid'],
        },
        handler: async (input) => {
          const { sid } = input as { sid: string };
          return this.request(`/Messages/${sid}.json`);
        },
      },
      {
        name: 'twilio_calls',
        description: 'List recent phone calls',
        inputSchema: {
          type: 'object',
          properties: { page_size: { type: 'number', description: 'Number of calls to return', default: 20 } },
          required: [],
        },
        handler: async (input) => {
          const { page_size = 20 } = input as { page_size?: number };
          return this.request(`/Calls.json?PageSize=${page_size}`);
        },
      },
      {
        name: 'twilio_phone_numbers',
        description: 'List incoming phone numbers owned by this Twilio account',
        inputSchema: { type: 'object', properties: {}, required: [] },
        handler: async (_input) => this.request('/IncomingPhoneNumbers.json'),
      },
    ];
  }
}

export default new TwilioPlugin();
