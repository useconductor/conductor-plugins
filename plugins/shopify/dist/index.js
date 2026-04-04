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
export class ShopifyPlugin {
    name = 'shopify';
    description = 'Shopify Admin API integration — manage products, orders, and customers';
    version = '1.0.0';
    keychain = null;
    configDir = '';
    conductor = null;
    configSchema = {
        setupInstructions: 'Create a private app in your Shopify admin at Settings > Apps > Develop apps. Grant Admin API access and copy the access token.',
        fields: [
            { key: 'shop', label: 'Shop Domain', type: 'string', required: true, description: 'Your store domain, e.g. your-store.myshopify.com' },
            { key: 'access_token', label: 'Admin API Access Token', type: 'password', required: true, secret: true, service: 'shopify', description: 'Shopify Admin API access token' },
        ],
    };
    async initialize(conductor) {
        this.configDir = conductor.getConfig().getConfigDir();
        this.keychain = new Keychain(this.configDir);
        this.conductor = conductor;
    }
    isConfigured() {
        return !!(process.env['CONDUCTOR_SHOPIFY_ACCESS_TOKEN']);
    }
    async getCredentials() {
        const token = await this.keychain.get('shopify', 'access_token');
        if (!token)
            throw new Error('Shopify access token not configured');
        const shop = this.conductor.getConfig().get('shopify.shop') ?? '';
        if (!shop)
            throw new Error('Shopify shop domain not configured');
        return { shop, token };
    }
    async request(path, method = 'GET', body) {
        const { shop, token } = await this.getCredentials();
        const baseUrl = `https://${shop}/admin/api/2024-01`;
        const res = await fetch(`${baseUrl}${path}`, {
            method,
            headers: {
                'X-Shopify-Access-Token': token,
                'Content-Type': 'application/json',
            },
            body: body ? JSON.stringify(body) : undefined,
        });
        if (!res.ok) {
            const err = await res.text();
            throw new Error(`Shopify API error ${res.status}: ${err}`);
        }
        return res.json();
    }
    getTools() {
        return [
            {
                name: 'shopify_products',
                description: 'List products in the Shopify store',
                inputSchema: {
                    type: 'object',
                    properties: { limit: { type: 'number', description: 'Number of products to return (max 250)', default: 50 } },
                    required: [],
                },
                handler: async (input) => {
                    const { limit = 50 } = input;
                    return this.request(`/products.json?limit=${limit}`);
                },
            },
            {
                name: 'shopify_product',
                description: 'Get a single Shopify product by ID',
                inputSchema: {
                    type: 'object',
                    properties: { id: { type: 'string', description: 'Product ID' } },
                    required: ['id'],
                },
                handler: async (input) => {
                    const { id } = input;
                    return this.request(`/products/${id}.json`);
                },
            },
            {
                name: 'shopify_orders',
                description: 'List orders in the Shopify store',
                inputSchema: {
                    type: 'object',
                    properties: {
                        status: { type: 'string', description: 'Order status: open, closed, cancelled, any', default: 'any' },
                        limit: { type: 'number', description: 'Number of orders to return', default: 50 },
                    },
                    required: [],
                },
                handler: async (input) => {
                    const { status = 'any', limit = 50 } = input;
                    return this.request(`/orders.json?status=${status}&limit=${limit}`);
                },
            },
            {
                name: 'shopify_order',
                description: 'Get a single Shopify order by ID',
                inputSchema: {
                    type: 'object',
                    properties: { id: { type: 'string', description: 'Order ID' } },
                    required: ['id'],
                },
                handler: async (input) => {
                    const { id } = input;
                    return this.request(`/orders/${id}.json`);
                },
            },
            {
                name: 'shopify_customers',
                description: 'List customers in the Shopify store',
                inputSchema: {
                    type: 'object',
                    properties: { limit: { type: 'number', description: 'Number of customers to return', default: 50 } },
                    required: [],
                },
                handler: async (input) => {
                    const { limit = 50 } = input;
                    return this.request(`/customers.json?limit=${limit}`);
                },
            },
            {
                name: 'shopify_customer',
                description: 'Get a single Shopify customer by ID',
                inputSchema: {
                    type: 'object',
                    properties: { id: { type: 'string', description: 'Customer ID' } },
                    required: ['id'],
                },
                handler: async (input) => {
                    const { id } = input;
                    return this.request(`/customers/${id}.json`);
                },
            },
            {
                name: 'shopify_inventory',
                description: 'Get inventory levels for products',
                inputSchema: {
                    type: 'object',
                    properties: { limit: { type: 'number', description: 'Number of inventory levels to return', default: 50 } },
                    required: [],
                },
                handler: async (input) => {
                    const { limit = 50 } = input;
                    return this.request(`/inventory_levels.json?limit=${limit}`);
                },
            },
            {
                name: 'shopify_create_product',
                description: 'Create a new product in the Shopify store',
                inputSchema: {
                    type: 'object',
                    properties: {
                        title: { type: 'string', description: 'Product title' },
                        body_html: { type: 'string', description: 'Product description (HTML)' },
                        vendor: { type: 'string', description: 'Product vendor' },
                        product_type: { type: 'string', description: 'Product type' },
                        tags: { type: 'string', description: 'Comma-separated tags' },
                        variants: { type: 'array', description: 'Product variants array' },
                    },
                    required: ['title'],
                },
                requiresApproval: true,
                handler: async (input) => {
                    const { title, body_html, vendor, product_type, tags, variants } = input;
                    const product = { title };
                    if (body_html)
                        product['body_html'] = body_html;
                    if (vendor)
                        product['vendor'] = vendor;
                    if (product_type)
                        product['product_type'] = product_type;
                    if (tags)
                        product['tags'] = tags;
                    if (variants)
                        product['variants'] = variants;
                    return this.request('/products.json', 'POST', { product });
                },
            },
        ];
    }
}
export default new ShopifyPlugin();
