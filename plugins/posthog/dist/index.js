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
export class PostHogPlugin {
    name = 'posthog';
    description = 'PostHog product analytics — query events, persons, feature flags, and insights';
    version = '1.0.0';
    keychain = null;
    configDir = '';
    conductor = null;
    configSchema = {
        setupInstructions: 'Get your Personal API Key from PostHog at Settings > Personal API Keys. Find your Project ID in Project Settings.',
        fields: [
            { key: 'api_key', label: 'Personal API Key', type: 'password', required: true, secret: true, service: 'posthog', description: 'PostHog Personal API Key' },
            { key: 'project_id', label: 'Project ID', type: 'string', required: true, description: 'Your PostHog project ID' },
            { key: 'host', label: 'Host', type: 'string', required: false, description: 'PostHog host (default: app.posthog.com, or your self-hosted domain)' },
        ],
    };
    async initialize(conductor) {
        this.configDir = conductor.getConfig().getConfigDir();
        this.keychain = new Keychain(this.configDir);
        this.conductor = conductor;
    }
    isConfigured() {
        return !!(process.env['CONDUCTOR_POSTHOG_API_KEY']);
    }
    async getCredentials() {
        const apiKey = await this.keychain.get('posthog', 'api_key');
        if (!apiKey)
            throw new Error('PostHog API key not configured');
        const projectId = this.conductor.getConfig().get('posthog.project_id') ?? '';
        if (!projectId)
            throw new Error('PostHog project ID not configured');
        const host = this.conductor.getConfig().get('posthog.host') ?? 'app.posthog.com';
        return { apiKey, projectId, host };
    }
    async request(path, method = 'GET', body) {
        const { apiKey, host } = await this.getCredentials();
        const res = await fetch(`https://${host}${path}`, {
            method,
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': 'application/json',
            },
            body: body ? JSON.stringify(body) : undefined,
        });
        if (!res.ok) {
            const err = await res.text();
            throw new Error(`PostHog API error ${res.status}: ${err}`);
        }
        return res.json();
    }
    getTools() {
        return [
            {
                name: 'posthog_events',
                description: 'List recent events from PostHog',
                inputSchema: {
                    type: 'object',
                    properties: {
                        limit: { type: 'number', description: 'Number of events to return', default: 50 },
                        event: { type: 'string', description: 'Filter by event name (optional)' },
                    },
                    required: [],
                },
                handler: async (input) => {
                    const { limit = 50, event } = input;
                    const { projectId } = await this.getCredentials();
                    const params = new URLSearchParams({ limit: String(limit) });
                    if (event)
                        params.set('event', event);
                    return this.request(`/api/projects/${projectId}/events/?${params}`);
                },
            },
            {
                name: 'posthog_persons',
                description: 'List persons (users) tracked in PostHog',
                inputSchema: {
                    type: 'object',
                    properties: {
                        limit: { type: 'number', description: 'Number of persons to return', default: 50 },
                        search: { type: 'string', description: 'Search by email or name (optional)' },
                    },
                    required: [],
                },
                handler: async (input) => {
                    const { limit = 50, search } = input;
                    const { projectId } = await this.getCredentials();
                    const params = new URLSearchParams({ limit: String(limit) });
                    if (search)
                        params.set('search', search);
                    return this.request(`/api/projects/${projectId}/persons/?${params}`);
                },
            },
            {
                name: 'posthog_insights',
                description: 'List saved insights/charts in PostHog',
                inputSchema: {
                    type: 'object',
                    properties: { limit: { type: 'number', description: 'Number of insights to return', default: 20 } },
                    required: [],
                },
                handler: async (input) => {
                    const { limit = 20 } = input;
                    const { projectId } = await this.getCredentials();
                    return this.request(`/api/projects/${projectId}/insights/?limit=${limit}`);
                },
            },
            {
                name: 'posthog_feature_flags',
                description: 'List feature flags in PostHog',
                inputSchema: { type: 'object', properties: {}, required: [] },
                handler: async (_input) => {
                    const { projectId } = await this.getCredentials();
                    return this.request(`/api/projects/${projectId}/feature_flags/`);
                },
            },
            {
                name: 'posthog_dashboards',
                description: 'List dashboards in PostHog',
                inputSchema: { type: 'object', properties: {}, required: [] },
                handler: async (_input) => {
                    const { projectId } = await this.getCredentials();
                    return this.request(`/api/projects/${projectId}/dashboards/`);
                },
            },
            {
                name: 'posthog_capture',
                description: 'Capture a custom event to PostHog',
                inputSchema: {
                    type: 'object',
                    properties: {
                        distinct_id: { type: 'string', description: 'User distinct ID' },
                        event: { type: 'string', description: 'Event name' },
                        properties: { type: 'object', description: 'Event properties (optional)' },
                    },
                    required: ['distinct_id', 'event'],
                },
                requiresApproval: true,
                handler: async (input) => {
                    const { distinct_id, event, properties } = input;
                    const { apiKey, host } = await this.getCredentials();
                    const res = await fetch(`https://${host}/capture/`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            api_key: apiKey,
                            event,
                            distinct_id,
                            properties,
                            timestamp: new Date().toISOString(),
                        }),
                    });
                    if (!res.ok) {
                        const err = await res.text();
                        throw new Error(`PostHog capture error ${res.status}: ${err}`);
                    }
                    return res.json();
                },
            },
        ];
    }
}
export default new PostHogPlugin();
