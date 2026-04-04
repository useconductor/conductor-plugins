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

export class SendGridPlugin implements Plugin {
  name = 'sendgrid';
  description = 'SendGrid email delivery — send transactional emails, manage contacts and templates';
  version = '1.0.0';

  private keychain: Keychain | null = null;
  private configDir = '';
  private conductor: Conductor | null = null;

  configSchema: PluginConfigSchema = {
    setupInstructions: 'Get your SendGrid API key from https://app.sendgrid.com/settings/api_keys. Ensure it has Mail Send permissions.',
    fields: [
      { key: 'api_key', label: 'API Key', type: 'password', required: true, secret: true, service: 'sendgrid', description: 'SendGrid API key' },
      { key: 'from_email', label: 'From Email', type: 'string', required: true, description: 'Verified sender email address' },
      { key: 'from_name', label: 'From Name', type: 'string', required: false, description: 'Sender display name (optional)' },
    ],
  };

  async initialize(conductor: Conductor): Promise<void> {
    this.configDir = conductor.getConfig().getConfigDir();
    this.keychain = new Keychain(this.configDir);
    this.conductor = conductor;
  }

  isConfigured(): boolean {
    return !!(process.env['CONDUCTOR_SENDGRID_API_KEY']);
  }

  private async getApiKey(): Promise<string> {
    const key = await this.keychain!.get('sendgrid', 'api_key');
    if (!key) throw new Error('SendGrid API key not configured');
    return key;
  }

  private async request(path: string, method = 'GET', body?: unknown): Promise<unknown> {
    const apiKey = await this.getApiKey();
    const res = await fetch(`https://api.sendgrid.com/v3${path}`, {
      method,
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 202 || res.status === 204) {
      return { success: true, status: res.status };
    }
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`SendGrid API error ${res.status}: ${err}`);
    }
    const text = await res.text();
    return text ? JSON.parse(text) : { success: true };
  }

  getTools(): PluginTool[] {
    return [
      {
        name: 'sendgrid_send_email',
        description: 'Send a transactional email via SendGrid',
        inputSchema: {
          type: 'object',
          properties: {
            to: { type: 'string', description: 'Recipient email address' },
            to_name: { type: 'string', description: 'Recipient display name (optional)' },
            subject: { type: 'string', description: 'Email subject line' },
            text: { type: 'string', description: 'Plain text body (at least one of text or html required)' },
            html: { type: 'string', description: 'HTML body (optional)' },
          },
          required: ['to', 'subject'],
        },
        requiresApproval: true,
        handler: async (input) => {
          const { to, to_name, subject, text, html } = input as { to: string; to_name?: string; subject: string; text?: string; html?: string };
          const fromEmail = this.conductor!.getConfig().get('sendgrid.from_email') ?? '';
          const fromName = this.conductor!.getConfig().get('sendgrid.from_name');
          const content = [];
          if (text) content.push({ type: 'text/plain', value: text });
          if (html) content.push({ type: 'text/html', value: html });
          if (!content.length) content.push({ type: 'text/plain', value: ' ' });
          return this.request('/mail/send', 'POST', {
            personalizations: [{ to: [{ email: to, name: to_name }] }],
            from: { email: fromEmail, name: fromName },
            subject,
            content,
          });
        },
      },
      {
        name: 'sendgrid_templates',
        description: 'List dynamic email templates in SendGrid',
        inputSchema: { type: 'object', properties: {}, required: [] },
        handler: async (_input) => this.request('/templates?generations=dynamic'),
      },
      {
        name: 'sendgrid_send_template',
        description: 'Send an email using a SendGrid dynamic template',
        inputSchema: {
          type: 'object',
          properties: {
            to: { type: 'string', description: 'Recipient email address' },
            template_id: { type: 'string', description: 'SendGrid dynamic template ID' },
            dynamic_template_data: { type: 'object', description: 'Template variable substitutions' },
          },
          required: ['to', 'template_id'],
        },
        requiresApproval: true,
        handler: async (input) => {
          const { to, template_id, dynamic_template_data } = input as { to: string; template_id: string; dynamic_template_data?: Record<string, unknown> };
          const fromEmail = this.conductor!.getConfig().get('sendgrid.from_email') ?? '';
          const fromName = this.conductor!.getConfig().get('sendgrid.from_name');
          return this.request('/mail/send', 'POST', {
            personalizations: [{ to: [{ email: to }], dynamic_template_data }],
            from: { email: fromEmail, name: fromName },
            template_id,
          });
        },
      },
      {
        name: 'sendgrid_contacts',
        description: 'Get marketing contacts list from SendGrid',
        inputSchema: { type: 'object', properties: {}, required: [] },
        handler: async (_input) => this.request('/marketing/contacts'),
      },
      {
        name: 'sendgrid_lists',
        description: 'List marketing contact lists in SendGrid',
        inputSchema: { type: 'object', properties: {}, required: [] },
        handler: async (_input) => this.request('/marketing/lists'),
      },
      {
        name: 'sendgrid_stats',
        description: 'Get email sending statistics for a date range',
        inputSchema: {
          type: 'object',
          properties: {
            start_date: { type: 'string', description: 'Start date (YYYY-MM-DD)' },
            end_date: { type: 'string', description: 'End date (YYYY-MM-DD)' },
            aggregated_by: { type: 'string', description: 'Aggregation period: day, week, month', default: 'day' },
          },
          required: ['start_date', 'end_date'],
        },
        handler: async (input) => {
          const { start_date, end_date, aggregated_by = 'day' } = input as { start_date: string; end_date: string; aggregated_by?: string };
          return this.request(`/stats?start_date=${start_date}&end_date=${end_date}&aggregated_by=${aggregated_by}`);
        },
      },
    ];
  }
}

export default new SendGridPlugin();
