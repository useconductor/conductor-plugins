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

export class GitLabPlugin implements Plugin {
  name = 'gitlab';
  description = 'GitLab API integration — manage projects, issues, merge requests, and pipelines';
  version = '1.0.0';

  private keychain: Keychain | null = null;
  private configDir = '';
  private conductor: Conductor | null = null;

  configSchema: PluginConfigSchema = {
    setupInstructions: 'Create a Personal Access Token at https://gitlab.com/-/profile/personal_access_tokens with api scope.',
    fields: [
      { key: 'token', label: 'Personal Access Token', type: 'password', required: true, secret: true, service: 'gitlab', description: 'GitLab Personal Access Token with api scope' },
      { key: 'host', label: 'GitLab Host', type: 'string', required: false, description: 'GitLab host for self-hosted instances (default: gitlab.com)' },
    ],
  };

  async initialize(conductor: Conductor): Promise<void> {
    this.configDir = conductor.getConfig().getConfigDir();
    this.keychain = new Keychain(this.configDir);
    this.conductor = conductor;
  }

  isConfigured(): boolean {
    return !!(process.env['CONDUCTOR_GITLAB_TOKEN']);
  }

  private async getCredentials(): Promise<{ token: string; host: string }> {
    const token = await this.keychain!.get('gitlab', 'token');
    if (!token) throw new Error('GitLab token not configured');
    const host = this.conductor!.getConfig().get('gitlab.host') ?? 'gitlab.com';
    return { token, host };
  }

  private async request(path: string, method = 'GET', body?: unknown): Promise<unknown> {
    const { token, host } = await this.getCredentials();
    const res = await fetch(`https://${host}/api/v4${path}`, {
      method,
      headers: {
        'Private-Token': token,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`GitLab API error ${res.status}: ${err}`);
    }
    return res.json();
  }

  getTools(): PluginTool[] {
    return [
      {
        name: 'gitlab_projects',
        description: 'List GitLab projects you are a member of',
        inputSchema: {
          type: 'object',
          properties: {
            search: { type: 'string', description: 'Search term to filter projects' },
            per_page: { type: 'number', description: 'Results per page', default: 20 },
          },
          required: [],
        },
        handler: async (input) => {
          const { search, per_page = 20 } = input as { search?: string; per_page?: number };
          const params = new URLSearchParams({ membership: 'true', simple: 'true', per_page: String(per_page) });
          if (search) params.set('search', search);
          return this.request(`/projects?${params}`);
        },
      },
      {
        name: 'gitlab_project',
        description: 'Get details for a specific GitLab project',
        inputSchema: {
          type: 'object',
          properties: { id: { type: 'string', description: 'Project ID or URL-encoded path (e.g. 123 or namespace%2Fproject)' } },
          required: ['id'],
        },
        handler: async (input) => {
          const { id } = input as { id: string };
          return this.request(`/projects/${encodeURIComponent(id)}`);
        },
      },
      {
        name: 'gitlab_issues',
        description: 'List issues for a GitLab project',
        inputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string', description: 'Project ID or URL-encoded path' },
            state: { type: 'string', description: 'Issue state: opened, closed, all', default: 'opened' },
            per_page: { type: 'number', description: 'Results per page', default: 20 },
          },
          required: ['id'],
        },
        handler: async (input) => {
          const { id, state = 'opened', per_page = 20 } = input as { id: string; state?: string; per_page?: number };
          return this.request(`/projects/${encodeURIComponent(id)}/issues?state=${state}&per_page=${per_page}`);
        },
      },
      {
        name: 'gitlab_issue',
        description: 'Get a specific issue from a GitLab project',
        inputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string', description: 'Project ID or URL-encoded path' },
            iid: { type: 'number', description: 'Internal issue ID (shown in UI)' },
          },
          required: ['id', 'iid'],
        },
        handler: async (input) => {
          const { id, iid } = input as { id: string; iid: number };
          return this.request(`/projects/${encodeURIComponent(id)}/issues/${iid}`);
        },
      },
      {
        name: 'gitlab_create_issue',
        description: 'Create a new issue in a GitLab project',
        inputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string', description: 'Project ID or URL-encoded path' },
            title: { type: 'string', description: 'Issue title' },
            description: { type: 'string', description: 'Issue description (markdown)' },
            labels: { type: 'string', description: 'Comma-separated labels' },
            assignee_ids: { type: 'array', items: { type: 'number' }, description: 'Assignee user IDs' },
          },
          required: ['id', 'title'],
        },
        requiresApproval: true,
        handler: async (input) => {
          const { id, title, description, labels, assignee_ids } = input as { id: string; title: string; description?: string; labels?: string; assignee_ids?: number[] };
          const body: Record<string, unknown> = { title };
          if (description) body['description'] = description;
          if (labels) body['labels'] = labels;
          if (assignee_ids) body['assignee_ids'] = assignee_ids;
          return this.request(`/projects/${encodeURIComponent(id)}/issues`, 'POST', body);
        },
      },
      {
        name: 'gitlab_merge_requests',
        description: 'List merge requests for a GitLab project',
        inputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string', description: 'Project ID or URL-encoded path' },
            state: { type: 'string', description: 'MR state: opened, closed, merged, all', default: 'opened' },
            per_page: { type: 'number', description: 'Results per page', default: 20 },
          },
          required: ['id'],
        },
        handler: async (input) => {
          const { id, state = 'opened', per_page = 20 } = input as { id: string; state?: string; per_page?: number };
          return this.request(`/projects/${encodeURIComponent(id)}/merge_requests?state=${state}&per_page=${per_page}`);
        },
      },
      {
        name: 'gitlab_pipelines',
        description: 'List recent pipelines for a GitLab project',
        inputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string', description: 'Project ID or URL-encoded path' },
            per_page: { type: 'number', description: 'Results per page', default: 20 },
          },
          required: ['id'],
        },
        handler: async (input) => {
          const { id, per_page = 20 } = input as { id: string; per_page?: number };
          return this.request(`/projects/${encodeURIComponent(id)}/pipelines?per_page=${per_page}`);
        },
      },
      {
        name: 'gitlab_pipeline_jobs',
        description: 'List jobs for a specific GitLab pipeline',
        inputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string', description: 'Project ID or URL-encoded path' },
            pipeline_id: { type: 'number', description: 'Pipeline ID' },
          },
          required: ['id', 'pipeline_id'],
        },
        handler: async (input) => {
          const { id, pipeline_id } = input as { id: string; pipeline_id: number };
          return this.request(`/projects/${encodeURIComponent(id)}/pipelines/${pipeline_id}/jobs`);
        },
      },
    ];
  }
}

export default new GitLabPlugin();
