/**
 * Stripe Plugin — Conductor
 * Payments, customers, subscriptions, invoices, and more via Stripe API.
 */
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
const STRIPE_API = 'https://api.stripe.com/v1';
export class StripePlugin {
    name = 'stripe';
    description = 'Stripe payments — customers, payments, subscriptions, invoices, products, balance';
    version = '1.0.0';
    keychain;
    configSchema = {
        fields: [
            { key: 'secret_key', label: 'Stripe Secret Key', type: 'password', required: true, secret: true, service: 'stripe', description: 'Stripe secret key (sk_live_... or sk_test_...)' },
        ],
        setupInstructions: 'Find your secret key at https://dashboard.stripe.com/apikeys. Use test keys (sk_test_...) for development.',
    };
    async initialize(conductor) {
        this.keychain = new Keychain(conductor.getConfig().getConfigDir());
    }
    isConfigured() { return true; }
    async getKey() {
        const key = await this.keychain.get('stripe', 'secret_key');
        if (!key)
            throw new Error('Stripe secret key not configured. Run: conductor stripe setup');
        return key;
    }
    async stripeFetch(path, options = {}) {
        const key = await this.getKey();
        const res = await fetch(`${STRIPE_API}${path}`, {
            ...options,
            headers: {
                Authorization: `Bearer ${key}`,
                'Content-Type': 'application/x-www-form-urlencoded',
                ...(options.headers ?? {}),
            },
        });
        const text = await res.text();
        const data = JSON.parse(text);
        if (!res.ok)
            throw new Error(`Stripe error: ${data.error?.message ?? text}`);
        return data;
    }
    toFormData(obj) {
        const parts = [];
        const encode = (key, val) => {
            if (val === undefined || val === null)
                return;
            if (typeof val === 'object' && !Array.isArray(val)) {
                Object.entries(val).forEach(([k, v]) => encode(`${key}[${k}]`, v));
            }
            else if (Array.isArray(val)) {
                val.forEach((v, i) => encode(`${key}[${i}]`, v));
            }
            else {
                parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(val))}`);
            }
        };
        Object.entries(obj).forEach(([k, v]) => encode(k, v));
        return parts.join('&');
    }
    getTools() {
        return [
            {
                name: 'stripe_customers',
                description: 'List Stripe customers, optionally filtered by email',
                inputSchema: {
                    type: 'object',
                    properties: {
                        email: { type: 'string', description: 'Filter by exact email (optional)' },
                        limit: { type: 'number', description: 'Max customers to return (default 20, max 100)' },
                    },
                },
                handler: async ({ email, limit = 20 }) => {
                    const params = new URLSearchParams({ limit: String(Math.min(limit, 100)) });
                    if (email)
                        params.set('email', email);
                    const data = await this.stripeFetch(`/customers?${params}`);
                    return {
                        count: data.data.length, has_more: data.has_more,
                        customers: data.data.map((c) => ({
                            id: c.id, email: c.email, name: c.name, phone: c.phone,
                            balance: c.balance, currency: c.currency, created: new Date(c.created * 1000).toISOString(),
                            subscriptions: c.subscriptions?.total_count ?? 0,
                        })),
                    };
                },
            },
            {
                name: 'stripe_customer',
                description: 'Get a Stripe customer by ID',
                inputSchema: {
                    type: 'object',
                    properties: { id: { type: 'string', description: 'Customer ID (cus_...)' } },
                    required: ['id'],
                },
                handler: async ({ id }) => {
                    return await this.stripeFetch(`/customers/${id}`);
                },
            },
            {
                name: 'stripe_payments',
                description: 'List recent payment intents',
                inputSchema: {
                    type: 'object',
                    properties: {
                        limit: { type: 'number', description: 'Max payments to return (default 20, max 100)' },
                        customer: { type: 'string', description: 'Filter by customer ID (optional)' },
                    },
                },
                handler: async ({ limit = 20, customer }) => {
                    const params = new URLSearchParams({ limit: String(Math.min(limit, 100)) });
                    if (customer)
                        params.set('customer', customer);
                    const data = await this.stripeFetch(`/payment_intents?${params}`);
                    return {
                        count: data.data.length, has_more: data.has_more,
                        payments: data.data.map((p) => ({
                            id: p.id, amount: p.amount, currency: p.currency, status: p.status,
                            customer: p.customer, description: p.description,
                            created: new Date(p.created * 1000).toISOString(),
                        })),
                    };
                },
            },
            {
                name: 'stripe_payment',
                description: 'Get a single payment intent by ID',
                inputSchema: {
                    type: 'object',
                    properties: { id: { type: 'string', description: 'Payment intent ID (pi_...)' } },
                    required: ['id'],
                },
                handler: async ({ id }) => {
                    return await this.stripeFetch(`/payment_intents/${id}`);
                },
            },
            {
                name: 'stripe_subscriptions',
                description: 'List Stripe subscriptions',
                inputSchema: {
                    type: 'object',
                    properties: {
                        customer: { type: 'string', description: 'Filter by customer ID (optional)' },
                        status: { type: 'string', description: 'Filter by status: active, canceled, past_due, trialing, all (optional)' },
                        limit: { type: 'number', description: 'Max subscriptions to return (default 20)' },
                    },
                },
                handler: async ({ customer, status, limit = 20 }) => {
                    const params = new URLSearchParams({ limit: String(limit) });
                    if (customer)
                        params.set('customer', customer);
                    if (status)
                        params.set('status', status);
                    const data = await this.stripeFetch(`/subscriptions?${params}`);
                    return {
                        count: data.data.length,
                        subscriptions: data.data.map((s) => ({
                            id: s.id, status: s.status, customer: s.customer,
                            current_period_end: new Date(s.current_period_end * 1000).toISOString(),
                            items: s.items.data.map((i) => ({ price_id: i.price.id, quantity: i.quantity })),
                        })),
                    };
                },
            },
            {
                name: 'stripe_invoices',
                description: 'List Stripe invoices',
                inputSchema: {
                    type: 'object',
                    properties: {
                        customer: { type: 'string', description: 'Filter by customer ID (optional)' },
                        status: { type: 'string', description: 'Filter by status: draft, open, paid, void, uncollectible (optional)' },
                        limit: { type: 'number', description: 'Max invoices to return (default 20)' },
                    },
                },
                handler: async ({ customer, status, limit = 20 }) => {
                    const params = new URLSearchParams({ limit: String(limit) });
                    if (customer)
                        params.set('customer', customer);
                    if (status)
                        params.set('status', status);
                    const data = await this.stripeFetch(`/invoices?${params}`);
                    return {
                        count: data.data.length,
                        invoices: data.data.map((inv) => ({
                            id: inv.id, number: inv.number, status: inv.status,
                            amount_due: inv.amount_due, amount_paid: inv.amount_paid, currency: inv.currency,
                            customer: inv.customer, customer_email: inv.customer_email,
                            created: new Date(inv.created * 1000).toISOString(),
                            due_date: inv.due_date ? new Date(inv.due_date * 1000).toISOString() : null,
                            hosted_invoice_url: inv.hosted_invoice_url,
                        })),
                    };
                },
            },
            {
                name: 'stripe_products',
                description: 'List Stripe products',
                inputSchema: {
                    type: 'object',
                    properties: {
                        active: { type: 'boolean', description: 'Filter by active status (optional)' },
                        limit: { type: 'number', description: 'Max products to return (default 20)' },
                    },
                },
                handler: async ({ active, limit = 20 }) => {
                    const params = new URLSearchParams({ limit: String(limit) });
                    if (active !== undefined)
                        params.set('active', String(active));
                    const data = await this.stripeFetch(`/products?${params}`);
                    return {
                        count: data.data.length,
                        products: data.data.map((p) => ({
                            id: p.id, name: p.name, description: p.description,
                            active: p.active, created: new Date(p.created * 1000).toISOString(),
                        })),
                    };
                },
            },
            {
                name: 'stripe_balance',
                description: 'Get the current Stripe account balance',
                inputSchema: { type: 'object', properties: {} },
                handler: async () => {
                    const data = await this.stripeFetch('/balance');
                    return {
                        available: data.available.map((b) => ({ amount: b.amount, currency: b.currency })),
                        pending: data.pending.map((b) => ({ amount: b.amount, currency: b.currency })),
                    };
                },
            },
            {
                name: 'stripe_refund',
                description: 'Issue a refund for a payment intent or charge',
                inputSchema: {
                    type: 'object',
                    properties: {
                        payment_intent: { type: 'string', description: 'Payment intent ID to refund (pi_...)' },
                        charge: { type: 'string', description: 'Charge ID to refund (ch_...) — alternative to payment_intent' },
                        amount: { type: 'number', description: 'Amount to refund in smallest currency unit (optional, refunds full amount if omitted)' },
                        reason: { type: 'string', description: 'Reason: duplicate, fraudulent, or requested_by_customer (optional)' },
                    },
                },
                requiresApproval: true,
                handler: async ({ payment_intent, charge, amount, reason }) => {
                    const body = {};
                    if (payment_intent)
                        body.payment_intent = payment_intent;
                    if (charge)
                        body.charge = charge;
                    if (amount)
                        body.amount = amount;
                    if (reason)
                        body.reason = reason;
                    const data = await this.stripeFetch('/refunds', {
                        method: 'POST',
                        body: this.toFormData(body),
                    });
                    return { id: data.id, amount: data.amount, currency: data.currency, status: data.status };
                },
            },
        ];
    }
}
