/**
 * Slack Plugin — TheAlxLabs / Conductor
 *
 * Send messages, read channels, search, and manage Slack workspaces.
 * Uses Slack Web API with a Bot User OAuth Token.
 *
 * Setup:
 *   1. Go to https://api.slack.com/apps and create an app
 *   2. Under "OAuth & Permissions", add these bot scopes:
 *      chat:write, channels:read, channels:history, users:read,
 *      search:read, files:write, reactions:write, im:write
 *   3. Install the app to your workspace and copy the Bot User OAuth Token
 *   4. Run: conductor slack setup
 *      (or: conductor plugins config slack bot_token xoxb-...)
 *
 * Keychain entry: slack/bot_token
 */
class Keychain {
    dir;
    constructor(dir) {
        this.dir = dir;
    }
    async get(service, account) {
        const key = `CONDUCTOR_${service.toUpperCase()}_${account.toUpperCase().replace(/-/g, '_')}`;
        return process.env[key] ?? null;
    }
    async set(_service, _account, _value) { }
    async delete(_service, _account) { }
}
export class SlackPlugin {
    name = 'slack';
    description = 'Send messages, read channels, search, and manage Slack workspaces';
    version = '1.0.0';
    keychain;
    async initialize(conductor) {
        this.keychain = new Keychain(conductor.getConfig().getConfigDir());
    }
    isConfigured() {
        return true;
    }
    async getToken() {
        const token = await this.keychain.get('slack', 'bot_token');
        if (!token) {
            throw new Error('Slack bot token not configured.\nRun: conductor slack setup');
        }
        return token;
    }
    async slackFetch(method, params = {}, httpMethod = 'GET') {
        const token = await this.getToken();
        const base = 'https://slack.com/api';
        let url;
        let init;
        if (httpMethod === 'POST') {
            url = `${base}/${method}`;
            init = {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${token}`,
                    'Content-Type': 'application/json; charset=utf-8',
                },
                body: JSON.stringify(params),
            };
        }
        else {
            const qs = new URLSearchParams(Object.fromEntries(Object.entries(params)
                .filter(([, v]) => v !== undefined && v !== null)
                .map(([k, v]) => [k, String(v)]))).toString();
            url = `${base}/${method}${qs ? '?' + qs : ''}`;
            init = {
                headers: { Authorization: `Bearer ${token}` },
            };
        }
        const res = await fetch(url, init);
        if (!res.ok)
            throw new Error(`Slack HTTP ${res.status}: ${res.statusText}`);
        const data = (await res.json());
        if (!data.ok) {
            throw new Error(`Slack API error: ${data.error ?? JSON.stringify(data)}`);
        }
        return data;
    }
    getTools() {
        return [
            // ── slack_send_message ─────────────────────────────────────────────────
            {
                name: 'slack_send_message',
                description: 'Send a message to a Slack channel or user (DM)',
                inputSchema: {
                    type: 'object',
                    properties: {
                        channel: {
                            type: 'string',
                            description: 'Channel name (e.g. #general), channel ID, or user ID for DM',
                        },
                        text: {
                            type: 'string',
                            description: 'Message text (supports Slack markdown)',
                        },
                        thread_ts: {
                            type: 'string',
                            description: 'Thread timestamp to reply to (optional)',
                        },
                    },
                    required: ['channel', 'text'],
                },
                requiresApproval: true,
                handler: async ({ channel, text, thread_ts }) => {
                    const data = await this.slackFetch('chat.postMessage', { channel, text, ...(thread_ts ? { thread_ts } : {}) }, 'POST');
                    return {
                        ok: true,
                        channel: data.channel,
                        ts: data.ts,
                        message: data.message?.text,
                    };
                },
            },
            // ── slack_channels ─────────────────────────────────────────────────────
            {
                name: 'slack_channels',
                description: 'List all public channels in the workspace',
                inputSchema: {
                    type: 'object',
                    properties: {
                        limit: {
                            type: 'number',
                            description: 'Max channels to return (default 50)',
                        },
                    },
                },
                handler: async ({ limit = 50 }) => {
                    const data = await this.slackFetch('conversations.list', {
                        limit,
                        types: 'public_channel',
                        exclude_archived: true,
                    });
                    return {
                        count: data.channels.length,
                        channels: data.channels.map((c) => ({
                            id: c.id,
                            name: c.name,
                            topic: c.topic?.value || '',
                            memberCount: c.num_members,
                            isPrivate: c.is_private,
                        })),
                    };
                },
            },
            // ── slack_read_channel ─────────────────────────────────────────────────
            {
                name: 'slack_read_channel',
                description: 'Read recent messages from a Slack channel',
                inputSchema: {
                    type: 'object',
                    properties: {
                        channel: {
                            type: 'string',
                            description: 'Channel ID or name (e.g. C01234 or general)',
                        },
                        limit: {
                            type: 'number',
                            description: 'Number of messages to fetch (default 20)',
                        },
                    },
                    required: ['channel'],
                },
                handler: async ({ channel, limit = 20 }) => {
                    // Resolve name to ID if needed
                    let channelId = channel;
                    if (!channel.startsWith('C') && !channel.startsWith('D')) {
                        const list = await this.slackFetch('conversations.list', {
                            limit: 200,
                            types: 'public_channel,private_channel',
                        });
                        const name = channel.replace(/^#/, '');
                        const found = list.channels.find((c) => c.name === name);
                        if (!found)
                            throw new Error(`Channel "${channel}" not found`);
                        channelId = found.id;
                    }
                    const data = await this.slackFetch('conversations.history', {
                        channel: channelId,
                        limit,
                    });
                    return {
                        channel: channelId,
                        count: data.messages.length,
                        messages: data.messages.map((m) => ({
                            ts: m.ts,
                            user: m.user ?? m.bot_id ?? 'unknown',
                            text: m.text,
                            threadReplies: m.reply_count ?? 0,
                            reactions: (m.reactions ?? []).map((r) => `${r.name}×${r.count}`),
                        })),
                    };
                },
            },
            // ── slack_search ───────────────────────────────────────────────────────
            {
                name: 'slack_search',
                description: 'Search messages across all Slack channels',
                inputSchema: {
                    type: 'object',
                    properties: {
                        query: {
                            type: 'string',
                            description: 'Search query (supports Slack modifiers like in:#channel, from:@user)',
                        },
                        limit: {
                            type: 'number',
                            description: 'Max results (default 10)',
                        },
                    },
                    required: ['query'],
                },
                handler: async ({ query, limit = 10 }) => {
                    const data = await this.slackFetch('search.messages', {
                        query,
                        count: limit,
                        sort: 'timestamp',
                        sort_dir: 'desc',
                    });
                    const messages = data.messages?.matches ?? [];
                    return {
                        total: data.messages?.total ?? 0,
                        count: messages.length,
                        results: messages.map((m) => ({
                            channel: m.channel?.name ?? m.channel?.id,
                            user: m.username ?? m.user,
                            text: m.text,
                            ts: m.ts,
                            permalink: m.permalink,
                        })),
                    };
                },
            },
            // ── slack_users ────────────────────────────────────────────────────────
            {
                name: 'slack_users',
                description: 'List workspace members or look up a specific user',
                inputSchema: {
                    type: 'object',
                    properties: {
                        query: {
                            type: 'string',
                            description: 'Filter by name or email (optional)',
                        },
                        limit: {
                            type: 'number',
                            description: 'Max users to return (default 50)',
                        },
                    },
                },
                handler: async ({ query, limit = 50 }) => {
                    const data = await this.slackFetch('users.list', { limit: 200 });
                    let members = data.members.filter((u) => !u.is_bot && !u.deleted && u.id !== 'USLACKBOT');
                    if (query) {
                        const q = query.toLowerCase();
                        members = members.filter((u) => (u.real_name ?? '').toLowerCase().includes(q) ||
                            (u.name ?? '').toLowerCase().includes(q) ||
                            (u.profile?.email ?? '').toLowerCase().includes(q));
                    }
                    return {
                        count: Math.min(members.length, limit),
                        users: members.slice(0, limit).map((u) => ({
                            id: u.id,
                            name: u.real_name ?? u.name,
                            username: u.name,
                            email: u.profile?.email ?? null,
                            title: u.profile?.title ?? null,
                            timezone: u.tz ?? null,
                        })),
                    };
                },
            },
            // ── slack_add_reaction ─────────────────────────────────────────────────
            {
                name: 'slack_add_reaction',
                description: 'Add an emoji reaction to a Slack message',
                inputSchema: {
                    type: 'object',
                    properties: {
                        channel: {
                            type: 'string',
                            description: 'Channel ID containing the message',
                        },
                        timestamp: {
                            type: 'string',
                            description: 'Message timestamp (ts field)',
                        },
                        emoji: {
                            type: 'string',
                            description: 'Emoji name without colons (e.g. "thumbsup", "white_check_mark")',
                        },
                    },
                    required: ['channel', 'timestamp', 'emoji'],
                },
                requiresApproval: true,
                handler: async ({ channel, timestamp, emoji }) => {
                    await this.slackFetch('reactions.add', { channel, timestamp, name: emoji.replace(/:/g, '') }, 'POST');
                    return { ok: true, emoji, channel, timestamp };
                },
            },
        ];
    }
}
