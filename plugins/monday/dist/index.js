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
export class MondayPlugin {
    name = 'monday';
    description = 'Monday.com work management — browse boards, items, and manage tasks via GraphQL API';
    version = '1.0.0';
    keychain = null;
    configDir = '';
    configSchema = {
        setupInstructions: 'Get your API key from Monday.com at https://monday.com/apps/manage/tokens',
        fields: [
            { key: 'api_key', label: 'API Key', type: 'password', required: true, secret: true, service: 'monday', description: 'Monday.com API key' },
        ],
    };
    async initialize(conductor) {
        this.configDir = conductor.getConfig().getConfigDir();
        this.keychain = new Keychain(this.configDir);
    }
    isConfigured() {
        return !!(process.env['CONDUCTOR_MONDAY_API_KEY']);
    }
    async getApiKey() {
        const key = await this.keychain.get('monday', 'api_key');
        if (!key)
            throw new Error('Monday.com API key not configured');
        return key;
    }
    async query(query, variables) {
        const apiKey = await this.getApiKey();
        const res = await fetch('https://api.monday.com/v2/', {
            method: 'POST',
            headers: {
                'Authorization': apiKey,
                'Content-Type': 'application/json',
                'API-Version': '2024-01',
            },
            body: JSON.stringify({ query, variables }),
        });
        if (!res.ok) {
            const err = await res.text();
            throw new Error(`Monday.com API error ${res.status}: ${err}`);
        }
        const json = await res.json();
        if (json.errors && json.errors.length > 0) {
            throw new Error(`Monday.com GraphQL error: ${JSON.stringify(json.errors)}`);
        }
        return json.data;
    }
    getTools() {
        return [
            {
                name: 'monday_boards',
                description: 'List all boards in Monday.com',
                inputSchema: {
                    type: 'object',
                    properties: { limit: { type: 'number', description: 'Number of boards to return', default: 20 } },
                    required: [],
                },
                handler: async (input) => {
                    const { limit = 20 } = input;
                    return this.query(`{ boards(limit: ${limit}) { id name description items_count state } }`);
                },
            },
            {
                name: 'monday_board',
                description: 'Get details for a specific Monday.com board',
                inputSchema: {
                    type: 'object',
                    properties: { id: { type: 'string', description: 'Board ID' } },
                    required: ['id'],
                },
                handler: async (input) => {
                    const { id } = input;
                    return this.query(`{ boards(ids: [${id}]) { id name description items_count state groups { id title color } columns { id title type } } }`);
                },
            },
            {
                name: 'monday_items',
                description: 'List items (tasks) in a Monday.com board',
                inputSchema: {
                    type: 'object',
                    properties: {
                        board_id: { type: 'string', description: 'Board ID' },
                        limit: { type: 'number', description: 'Number of items to return', default: 50 },
                    },
                    required: ['board_id'],
                },
                handler: async (input) => {
                    const { board_id, limit = 50 } = input;
                    return this.query(`{ boards(ids: [${board_id}]) { items_page(limit: ${limit}) { items { id name state group { id title } column_values { id text value } } } } }`);
                },
            },
            {
                name: 'monday_item',
                description: 'Get details for a specific Monday.com item',
                inputSchema: {
                    type: 'object',
                    properties: { id: { type: 'string', description: 'Item ID' } },
                    required: ['id'],
                },
                handler: async (input) => {
                    const { id } = input;
                    return this.query(`{ items(ids: [${id}]) { id name state board { id name } group { id title } column_values { id title text value } updates(limit: 5) { id body created_at creator { name } } } }`);
                },
            },
            {
                name: 'monday_create_item',
                description: 'Create a new item in a Monday.com board',
                inputSchema: {
                    type: 'object',
                    properties: {
                        board_id: { type: 'string', description: 'Board ID' },
                        item_name: { type: 'string', description: 'Item name' },
                        group_id: { type: 'string', description: 'Group ID to add item to (optional)' },
                        column_values: { type: 'object', description: 'Column values as JSON object (optional)' },
                    },
                    required: ['board_id', 'item_name'],
                },
                requiresApproval: true,
                handler: async (input) => {
                    const { board_id, item_name, group_id, column_values } = input;
                    const cvString = column_values ? JSON.stringify(JSON.stringify(column_values)) : '"{}"';
                    const groupClause = group_id ? `, group_id: "${group_id}"` : '';
                    return this.query(`mutation { create_item(board_id: ${board_id}, item_name: "${item_name}"${groupClause}, column_values: ${cvString}) { id name } }`);
                },
            },
            {
                name: 'monday_update_item',
                description: 'Update column values of a Monday.com item',
                inputSchema: {
                    type: 'object',
                    properties: {
                        board_id: { type: 'string', description: 'Board ID' },
                        item_id: { type: 'string', description: 'Item ID' },
                        column_values: { type: 'object', description: 'Column values to update as JSON object' },
                    },
                    required: ['board_id', 'item_id', 'column_values'],
                },
                requiresApproval: true,
                handler: async (input) => {
                    const { board_id, item_id, column_values } = input;
                    const cvString = JSON.stringify(JSON.stringify(column_values));
                    return this.query(`mutation { change_multiple_column_values(board_id: ${board_id}, item_id: ${item_id}, column_values: ${cvString}) { id name } }`);
                },
            },
            {
                name: 'monday_groups',
                description: 'List groups in a Monday.com board',
                inputSchema: {
                    type: 'object',
                    properties: { board_id: { type: 'string', description: 'Board ID' } },
                    required: ['board_id'],
                },
                handler: async (input) => {
                    const { board_id } = input;
                    return this.query(`{ boards(ids: [${board_id}]) { groups { id title color position } } }`);
                },
            },
        ];
    }
}
export default new MondayPlugin();
