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
const ANTHROPIC_MODELS = [
    { id: 'claude-opus-4-5', name: 'Claude Opus 4.5', description: 'Most capable model for complex tasks' },
    { id: 'claude-sonnet-4-5', name: 'Claude Sonnet 4.5', description: 'Balanced performance and speed' },
    { id: 'claude-haiku-3-5', name: 'Claude Haiku 3.5', description: 'Fast and compact model' },
    { id: 'claude-opus-4-0', name: 'Claude Opus 4.0', description: 'Previous generation flagship' },
    { id: 'claude-sonnet-4-0', name: 'Claude Sonnet 4.0', description: 'Previous generation balanced model' },
    { id: 'claude-3-5-sonnet-20241022', name: 'Claude 3.5 Sonnet (Oct 2024)', description: 'Highly capable model' },
    { id: 'claude-3-5-haiku-20241022', name: 'Claude 3.5 Haiku (Oct 2024)', description: 'Fast and efficient' },
    { id: 'claude-3-opus-20240229', name: 'Claude 3 Opus', description: 'Claude 3 flagship' },
];
export class AnthropicPlugin {
    name = 'anthropic';
    description = 'Anthropic Claude API integration — chat with Claude models and count tokens';
    version = '1.0.0';
    keychain = null;
    configDir = '';
    configSchema = {
        setupInstructions: 'Get your API key from https://console.anthropic.com/settings/keys',
        fields: [
            { key: 'api_key', label: 'API Key', type: 'password', required: true, secret: true, service: 'anthropic', description: 'Anthropic API key' },
        ],
    };
    async initialize(conductor) {
        this.configDir = conductor.getConfig().getConfigDir();
        this.keychain = new Keychain(this.configDir);
    }
    isConfigured() {
        return !!(process.env['CONDUCTOR_ANTHROPIC_API_KEY']);
    }
    async getApiKey() {
        const key = await this.keychain.get('anthropic', 'api_key');
        if (!key)
            throw new Error('Anthropic API key not configured');
        return key;
    }
    async request(path, method = 'POST', body) {
        const apiKey = await this.getApiKey();
        const res = await fetch(`https://api.anthropic.com/v1${path}`, {
            method,
            headers: {
                'x-api-key': apiKey,
                'anthropic-version': '2023-06-01',
                'Content-Type': 'application/json',
            },
            body: body ? JSON.stringify(body) : undefined,
        });
        if (!res.ok) {
            const err = await res.text();
            throw new Error(`Anthropic API error ${res.status}: ${err}`);
        }
        return res.json();
    }
    getTools() {
        return [
            {
                name: 'anthropic_chat',
                description: 'Send a message to a Claude model and get a response',
                inputSchema: {
                    type: 'object',
                    properties: {
                        messages: {
                            type: 'array',
                            description: 'Array of message objects with role (user/assistant) and content',
                            items: {
                                type: 'object',
                                properties: {
                                    role: { type: 'string', enum: ['user', 'assistant'] },
                                    content: { type: 'string' },
                                },
                            },
                        },
                        model: { type: 'string', description: 'Claude model ID (default: claude-haiku-3-5)', default: 'claude-haiku-3-5' },
                        max_tokens: { type: 'number', description: 'Maximum tokens to generate (default: 1024)', default: 1024 },
                        system: { type: 'string', description: 'System prompt (optional)' },
                        temperature: { type: 'number', description: 'Sampling temperature (0-1)' },
                    },
                    required: ['messages'],
                },
                handler: async (input) => {
                    const { messages, model = 'claude-haiku-3-5', max_tokens = 1024, system, temperature } = input;
                    const body = { model, messages, max_tokens };
                    if (system)
                        body['system'] = system;
                    if (temperature !== undefined)
                        body['temperature'] = temperature;
                    return this.request('/messages', 'POST', body);
                },
            },
            {
                name: 'anthropic_models',
                description: 'List available Claude models (static list)',
                inputSchema: { type: 'object', properties: {}, required: [] },
                handler: async (_input) => ({ models: ANTHROPIC_MODELS }),
            },
            {
                name: 'anthropic_count_tokens',
                description: 'Count the number of tokens in a message without sending it',
                inputSchema: {
                    type: 'object',
                    properties: {
                        messages: {
                            type: 'array',
                            description: 'Array of message objects with role and content',
                            items: {
                                type: 'object',
                                properties: {
                                    role: { type: 'string', enum: ['user', 'assistant'] },
                                    content: { type: 'string' },
                                },
                            },
                        },
                        model: { type: 'string', description: 'Claude model ID (default: claude-haiku-3-5)', default: 'claude-haiku-3-5' },
                        system: { type: 'string', description: 'System prompt (optional)' },
                    },
                    required: ['messages'],
                },
                handler: async (input) => {
                    const { messages, model = 'claude-haiku-3-5', system } = input;
                    const body = { model, messages };
                    if (system)
                        body['system'] = system;
                    return this.request('/messages/count_tokens', 'POST', body);
                },
            },
        ];
    }
}
export default new AnthropicPlugin();
