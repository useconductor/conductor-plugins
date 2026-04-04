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
export class FigmaPlugin {
    name = 'figma';
    description = 'Figma design tool integration — browse files, comments, and export assets';
    version = '1.0.0';
    keychain = null;
    configDir = '';
    configSchema = {
        setupInstructions: 'Get your Figma access token from https://www.figma.com/settings under Personal access tokens.',
        fields: [
            { key: 'access_token', label: 'Figma Access Token', type: 'password', required: true, secret: true, service: 'figma', description: 'Personal access token from Figma settings' },
            { key: 'team_id', label: 'Team ID', type: 'string', required: false, description: 'Your Figma team ID (optional, for listing projects)' },
        ],
    };
    async initialize(conductor) {
        this.configDir = conductor.getConfig().getConfigDir();
        this.keychain = new Keychain(this.configDir);
    }
    isConfigured() {
        return !!(process.env['CONDUCTOR_FIGMA_ACCESS_TOKEN']);
    }
    async getToken() {
        const token = await this.keychain.get('figma', 'access_token');
        if (!token)
            throw new Error('Figma access token not configured');
        return token;
    }
    async request(path, method = 'GET', body) {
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
    getTools() {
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
                    const { file_key } = input;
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
                    const { file_key, ids } = input;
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
                    const { file_key } = input;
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
                    const { file_key, message, client_meta } = input;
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
                    const { team_id } = input;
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
                    const { file_key, ids, format = 'png', scale = 1 } = input;
                    return this.request(`/images/${file_key}?ids=${encodeURIComponent(ids)}&format=${format}&scale=${scale}`);
                },
            },
        ];
    }
}
export default new FigmaPlugin();
