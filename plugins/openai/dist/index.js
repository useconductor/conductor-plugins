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
export class OpenAIPlugin {
    name = 'openai';
    description = 'OpenAI API integration — chat completions, embeddings, image generation, and moderation';
    version = '1.0.0';
    keychain = null;
    configDir = '';
    conductor = null;
    configSchema = {
        setupInstructions: 'Get your API key from https://platform.openai.com/api-keys',
        fields: [
            { key: 'api_key', label: 'API Key', type: 'password', required: true, secret: true, service: 'openai', description: 'OpenAI API key' },
            { key: 'organization', label: 'Organization ID', type: 'string', required: false, description: 'OpenAI organization ID (optional)' },
        ],
    };
    async initialize(conductor) {
        this.configDir = conductor.getConfig().getConfigDir();
        this.keychain = new Keychain(this.configDir);
        this.conductor = conductor;
    }
    isConfigured() {
        return !!(process.env['CONDUCTOR_OPENAI_API_KEY']);
    }
    async getApiKey() {
        const key = await this.keychain.get('openai', 'api_key');
        if (!key)
            throw new Error('OpenAI API key not configured');
        return key;
    }
    async request(path, method = 'GET', body) {
        const apiKey = await this.getApiKey();
        const org = this.conductor.getConfig().get('openai.organization');
        const headers = {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
        };
        if (org)
            headers['OpenAI-Organization'] = org;
        const res = await fetch(`https://api.openai.com/v1${path}`, {
            method,
            headers,
            body: body ? JSON.stringify(body) : undefined,
        });
        if (!res.ok) {
            const err = await res.text();
            throw new Error(`OpenAI API error ${res.status}: ${err}`);
        }
        return res.json();
    }
    getTools() {
        return [
            {
                name: 'openai_chat',
                description: 'Send a chat completion request to an OpenAI model',
                inputSchema: {
                    type: 'object',
                    properties: {
                        messages: {
                            type: 'array',
                            description: 'Array of message objects with role and content',
                            items: {
                                type: 'object',
                                properties: {
                                    role: { type: 'string', enum: ['system', 'user', 'assistant'] },
                                    content: { type: 'string' },
                                },
                            },
                        },
                        model: { type: 'string', description: 'Model to use (default: gpt-4o-mini)', default: 'gpt-4o-mini' },
                        max_tokens: { type: 'number', description: 'Maximum tokens to generate' },
                        temperature: { type: 'number', description: 'Sampling temperature (0-2)' },
                    },
                    required: ['messages'],
                },
                handler: async (input) => {
                    const { messages, model = 'gpt-4o-mini', max_tokens, temperature } = input;
                    const body = { model, messages };
                    if (max_tokens)
                        body['max_tokens'] = max_tokens;
                    if (temperature !== undefined)
                        body['temperature'] = temperature;
                    return this.request('/chat/completions', 'POST', body);
                },
            },
            {
                name: 'openai_models',
                description: 'List available OpenAI models',
                inputSchema: { type: 'object', properties: {}, required: [] },
                handler: async (_input) => this.request('/models'),
            },
            {
                name: 'openai_embeddings',
                description: 'Generate vector embeddings for text using OpenAI',
                inputSchema: {
                    type: 'object',
                    properties: {
                        input: { type: 'string', description: 'Text to embed (or array of strings)' },
                        model: { type: 'string', description: 'Embedding model (default: text-embedding-3-small)', default: 'text-embedding-3-small' },
                    },
                    required: ['input'],
                },
                handler: async (input) => {
                    const { input: text, model = 'text-embedding-3-small' } = input;
                    return this.request('/embeddings', 'POST', { input: text, model });
                },
            },
            {
                name: 'openai_image_generate',
                description: 'Generate images using DALL-E',
                inputSchema: {
                    type: 'object',
                    properties: {
                        prompt: { type: 'string', description: 'Image description prompt' },
                        model: { type: 'string', description: 'Model: dall-e-2 or dall-e-3', default: 'dall-e-3' },
                        size: { type: 'string', description: 'Image size: 1024x1024, 1792x1024, 1024x1792 (dall-e-3)', default: '1024x1024' },
                        quality: { type: 'string', description: 'Quality: standard or hd (dall-e-3 only)', default: 'standard' },
                        n: { type: 'number', description: 'Number of images to generate (1-10)', default: 1 },
                    },
                    required: ['prompt'],
                },
                handler: async (input) => {
                    const { prompt, model = 'dall-e-3', size = '1024x1024', quality = 'standard', n = 1 } = input;
                    return this.request('/images/generations', 'POST', { prompt, model, size, quality, n });
                },
            },
            {
                name: 'openai_moderation',
                description: 'Check content for policy violations using OpenAI moderation',
                inputSchema: {
                    type: 'object',
                    properties: {
                        input: { type: 'string', description: 'Text to check for policy violations' },
                        model: { type: 'string', description: 'Moderation model (default: omni-moderation-latest)', default: 'omni-moderation-latest' },
                    },
                    required: ['input'],
                },
                handler: async (input) => {
                    const { input: text, model = 'omni-moderation-latest' } = input;
                    return this.request('/moderations', 'POST', { input: text, model });
                },
            },
            {
                name: 'openai_tts',
                description: 'Generate text-to-speech audio using OpenAI TTS (returns audio info and download URL details)',
                inputSchema: {
                    type: 'object',
                    properties: {
                        input: { type: 'string', description: 'Text to convert to speech' },
                        voice: { type: 'string', description: 'Voice: alloy, echo, fable, onyx, nova, shimmer', default: 'alloy' },
                        model: { type: 'string', description: 'TTS model: tts-1 or tts-1-hd', default: 'tts-1' },
                        response_format: { type: 'string', description: 'Audio format: mp3, opus, aac, flac', default: 'mp3' },
                    },
                    required: ['input'],
                },
                handler: async (input) => {
                    const { input: text, voice = 'alloy', model = 'tts-1', response_format = 'mp3' } = input;
                    const apiKey = await this.getApiKey();
                    const org = this.conductor.getConfig().get('openai.organization');
                    const headers = {
                        'Authorization': `Bearer ${apiKey}`,
                        'Content-Type': 'application/json',
                    };
                    if (org)
                        headers['OpenAI-Organization'] = org;
                    const res = await fetch('https://api.openai.com/v1/audio/speech', {
                        method: 'POST',
                        headers,
                        body: JSON.stringify({ model, input: text, voice, response_format }),
                    });
                    if (!res.ok) {
                        const err = await res.text();
                        throw new Error(`OpenAI TTS error ${res.status}: ${err}`);
                    }
                    const buffer = await res.arrayBuffer();
                    return {
                        success: true,
                        format: response_format,
                        size_bytes: buffer.byteLength,
                        note: 'Audio data received. To save, pipe to a file or use the binary data directly.',
                        data_base64: Buffer.from(buffer).toString('base64').slice(0, 100) + '...(truncated)',
                    };
                },
            },
        ];
    }
}
export default new OpenAIPlugin();
