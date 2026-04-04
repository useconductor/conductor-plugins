/**
 * Discord Plugin — Conductor
 * Send messages, read channels, manage Discord servers via Bot API.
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
const DISCORD_API = 'https://discord.com/api/v10';
export class DiscordPlugin {
    name = 'discord';
    description = 'Discord messaging — send messages, read channels, manage servers via Bot API';
    version = '1.0.0';
    keychain;
    configSchema = {
        fields: [
            { key: 'bot_token', label: 'Discord Bot Token', type: 'password', required: true, secret: true, service: 'discord', description: 'Bot token from Discord Developer Portal' },
        ],
        setupInstructions: 'Go to https://discord.com/developers/applications, create an app, add a Bot, and copy the token.',
    };
    async initialize(conductor) {
        this.keychain = new Keychain(conductor.getConfig().getConfigDir());
    }
    isConfigured() { return true; }
    async getToken() {
        const token = await this.keychain.get('discord', 'bot_token');
        if (!token)
            throw new Error('Discord bot token not configured. Run: conductor discord setup');
        return token;
    }
    async discordFetch(path, options = {}) {
        const token = await this.getToken();
        const res = await fetch(`${DISCORD_API}${path}`, {
            ...options,
            headers: {
                Authorization: `Bot ${token}`,
                'Content-Type': 'application/json',
                ...(options.headers ?? {}),
            },
        });
        if (res.status === 204)
            return { ok: true };
        const text = await res.text();
        if (!res.ok)
            throw new Error(`Discord HTTP ${res.status}: ${text}`);
        return JSON.parse(text);
    }
    getTools() {
        return [
            {
                name: 'discord_send_message',
                description: 'Send a message to a Discord channel',
                inputSchema: {
                    type: 'object',
                    properties: {
                        channel_id: { type: 'string', description: 'Discord channel ID' },
                        content: { type: 'string', description: 'Message content (up to 2000 chars)' },
                        embed_title: { type: 'string', description: 'Optional embed title' },
                        embed_description: { type: 'string', description: 'Optional embed description' },
                    },
                    required: ['channel_id', 'content'],
                },
                requiresApproval: true,
                handler: async ({ channel_id, content, embed_title, embed_description }) => {
                    const body = { content };
                    if (embed_title || embed_description) {
                        body.embeds = [{ title: embed_title, description: embed_description }];
                    }
                    const msg = await this.discordFetch(`/channels/${channel_id}/messages`, {
                        method: 'POST',
                        body: JSON.stringify(body),
                    });
                    return { id: msg.id, channel_id: msg.channel_id, content: msg.content, timestamp: msg.timestamp };
                },
            },
            {
                name: 'discord_channels',
                description: 'List all channels in a Discord guild (server)',
                inputSchema: {
                    type: 'object',
                    properties: {
                        guild_id: { type: 'string', description: 'Discord guild (server) ID' },
                    },
                    required: ['guild_id'],
                },
                handler: async ({ guild_id }) => {
                    const channels = await this.discordFetch(`/guilds/${guild_id}/channels`);
                    const typeNames = { 0: 'text', 2: 'voice', 4: 'category', 5: 'news', 13: 'stage', 15: 'forum' };
                    return {
                        count: channels.length,
                        channels: channels.map((c) => ({
                            id: c.id, name: c.name, type: typeNames[c.type] ?? c.type,
                            position: c.position, topic: c.topic ?? null, parent_id: c.parent_id ?? null,
                        })),
                    };
                },
            },
            {
                name: 'discord_messages',
                description: 'Read recent messages from a Discord channel',
                inputSchema: {
                    type: 'object',
                    properties: {
                        channel_id: { type: 'string', description: 'Discord channel ID' },
                        limit: { type: 'number', description: 'Number of messages (1-100, default 20)' },
                        before: { type: 'string', description: 'Get messages before this message ID (optional)' },
                    },
                    required: ['channel_id'],
                },
                handler: async ({ channel_id, limit = 20, before }) => {
                    const params = new URLSearchParams({ limit: String(Math.min(limit, 100)) });
                    if (before)
                        params.set('before', before);
                    const messages = await this.discordFetch(`/channels/${channel_id}/messages?${params}`);
                    return {
                        count: messages.length,
                        messages: messages.map((m) => ({
                            id: m.id, author: m.author?.username, content: m.content,
                            timestamp: m.timestamp, edited_timestamp: m.edited_timestamp,
                            attachments: m.attachments?.length ?? 0, reactions: m.reactions?.map((r) => `${r.emoji.name}×${r.count}`) ?? [],
                        })),
                    };
                },
            },
            {
                name: 'discord_guilds',
                description: 'List all guilds (servers) the bot is a member of',
                inputSchema: { type: 'object', properties: {} },
                handler: async () => {
                    const guilds = await this.discordFetch('/users/@me/guilds');
                    return {
                        count: guilds.length,
                        guilds: guilds.map((g) => ({ id: g.id, name: g.name, owner: g.owner })),
                    };
                },
            },
            {
                name: 'discord_create_channel',
                description: 'Create a new text channel in a guild',
                inputSchema: {
                    type: 'object',
                    properties: {
                        guild_id: { type: 'string', description: 'Discord guild ID' },
                        name: { type: 'string', description: 'Channel name (lowercase, no spaces)' },
                        topic: { type: 'string', description: 'Channel topic/description (optional)' },
                        category_id: { type: 'string', description: 'Parent category ID (optional)' },
                    },
                    required: ['guild_id', 'name'],
                },
                requiresApproval: true,
                handler: async ({ guild_id, name, topic, category_id }) => {
                    const body = { name, type: 0 };
                    if (topic)
                        body.topic = topic;
                    if (category_id)
                        body.parent_id = category_id;
                    const channel = await this.discordFetch(`/guilds/${guild_id}/channels`, {
                        method: 'POST',
                        body: JSON.stringify(body),
                    });
                    return { id: channel.id, name: channel.name, topic: channel.topic ?? null };
                },
            },
            {
                name: 'discord_delete_message',
                description: 'Delete a message from a Discord channel',
                inputSchema: {
                    type: 'object',
                    properties: {
                        channel_id: { type: 'string', description: 'Channel ID containing the message' },
                        message_id: { type: 'string', description: 'Message ID to delete' },
                    },
                    required: ['channel_id', 'message_id'],
                },
                requiresApproval: true,
                handler: async ({ channel_id, message_id }) => {
                    await this.discordFetch(`/channels/${channel_id}/messages/${message_id}`, { method: 'DELETE' });
                    return { ok: true, deleted_message_id: message_id };
                },
            },
        ];
    }
}
