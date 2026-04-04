/**
 * Jira Plugin — Conductor
 * Jira project management via Atlassian REST API v3.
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
export class JiraPlugin {
    name = 'jira';
    description = 'Jira project management — issues, projects, transitions, and comments';
    version = '1.0.0';
    keychain;
    config;
    configSchema = {
        fields: [
            { key: 'domain', label: 'Jira Domain (e.g. mycompany)', type: 'string', required: true, service: 'jira', description: 'Your Atlassian subdomain (mycompany in mycompany.atlassian.net)' },
            { key: 'email', label: 'Atlassian Account Email', type: 'string', required: true, service: 'jira', description: 'Email address associated with your Atlassian account' },
            { key: 'api_token', label: 'Jira API Token', type: 'password', required: true, secret: true, service: 'jira', description: 'API token from https://id.atlassian.com/manage-profile/security/api-tokens' },
        ],
        setupInstructions: 'Create an API token at https://id.atlassian.com/manage-profile/security/api-tokens',
    };
    async initialize(conductor) {
        this.keychain = new Keychain(conductor.getConfig().getConfigDir());
        this.config = conductor.getConfig();
    }
    isConfigured() { return true; }
    async getAuth() {
        const domain = this.config.get('jira.domain');
        const email = this.config.get('jira.email');
        const token = await this.keychain.get('jira', 'api_token');
        if (!domain || !email || !token)
            throw new Error('Jira not configured. Run: conductor jira setup');
        const base64 = Buffer.from(`${email}:${token}`).toString('base64');
        return {
            base: `https://${domain}.atlassian.net/rest/api/3`,
            headers: { Authorization: `Basic ${base64}`, 'Content-Type': 'application/json', Accept: 'application/json' },
        };
    }
    async jiraFetch(path, options = {}) {
        const { base, headers } = await this.getAuth();
        const res = await fetch(`${base}${path}`, {
            ...options,
            headers: { ...headers, ...(options.headers ?? {}) },
        });
        if (res.status === 204)
            return { ok: true };
        const text = await res.text();
        if (!res.ok)
            throw new Error(`Jira HTTP ${res.status}: ${text}`);
        return JSON.parse(text);
    }
    getTools() {
        return [
            {
                name: 'jira_issues',
                description: 'Search Jira issues using JQL',
                inputSchema: {
                    type: 'object',
                    properties: {
                        jql: { type: 'string', description: 'JQL query e.g. "project = ENG AND status = Open" (default: assigned to me)' },
                        max_results: { type: 'number', description: 'Max issues to return (default 20)' },
                    },
                },
                handler: async ({ jql = 'assignee = currentUser() ORDER BY updated DESC', max_results = 20 }) => {
                    const data = await this.jiraFetch(`/search?jql=${encodeURIComponent(jql)}&maxResults=${max_results}&fields=summary,status,priority,assignee,reporter,project,created,updated`);
                    return {
                        total: data.total, count: data.issues.length,
                        issues: data.issues.map((i) => ({
                            id: i.id, key: i.key, summary: i.fields.summary,
                            status: i.fields.status?.name, priority: i.fields.priority?.name,
                            assignee: i.fields.assignee?.displayName ?? 'Unassigned',
                            project: i.fields.project?.name, updated: i.fields.updated,
                        })),
                    };
                },
            },
            {
                name: 'jira_issue',
                description: 'Get full details of a Jira issue by key (e.g. ENG-123)',
                inputSchema: {
                    type: 'object',
                    properties: { key: { type: 'string', description: 'Issue key like ENG-123' } },
                    required: ['key'],
                },
                handler: async ({ key }) => {
                    const data = await this.jiraFetch(`/issue/${key}`);
                    return {
                        id: data.id, key: data.key,
                        summary: data.fields.summary, description: data.fields.description?.content?.[0]?.content?.[0]?.text ?? null,
                        status: data.fields.status?.name, priority: data.fields.priority?.name,
                        assignee: data.fields.assignee?.displayName, reporter: data.fields.reporter?.displayName,
                        project: data.fields.project?.name, labels: data.fields.labels,
                        created: data.fields.created, updated: data.fields.updated,
                        comments: data.fields.comment?.comments?.slice(-5).map((c) => ({ author: c.author?.displayName, body: c.body?.content?.[0]?.content?.[0]?.text, created: c.created })) ?? [],
                    };
                },
            },
            {
                name: 'jira_create_issue',
                description: 'Create a new Jira issue',
                inputSchema: {
                    type: 'object',
                    properties: {
                        project_key: { type: 'string', description: 'Project key (e.g. ENG)' },
                        summary: { type: 'string', description: 'Issue title/summary' },
                        issue_type: { type: 'string', description: 'Issue type: Bug, Story, Task, Epic (default: Task)' },
                        description: { type: 'string', description: 'Issue description (plain text)' },
                        priority: { type: 'string', description: 'Priority: Highest, High, Medium, Low, Lowest (optional)' },
                        assignee_account_id: { type: 'string', description: 'Assignee account ID (optional)' },
                    },
                    required: ['project_key', 'summary'],
                },
                handler: async ({ project_key, summary, issue_type = 'Task', description, priority, assignee_account_id }) => {
                    const fields = {
                        project: { key: project_key },
                        summary,
                        issuetype: { name: issue_type },
                    };
                    if (description)
                        fields.description = { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: description }] }] };
                    if (priority)
                        fields.priority = { name: priority };
                    if (assignee_account_id)
                        fields.assignee = { accountId: assignee_account_id };
                    const data = await this.jiraFetch('/issue', { method: 'POST', body: JSON.stringify({ fields }) });
                    return { id: data.id, key: data.key, url: data.self };
                },
            },
            {
                name: 'jira_update_issue',
                description: 'Update a Jira issue',
                inputSchema: {
                    type: 'object',
                    properties: {
                        key: { type: 'string', description: 'Issue key (e.g. ENG-123)' },
                        summary: { type: 'string', description: 'New summary (optional)' },
                        description: { type: 'string', description: 'New description (optional)' },
                        priority: { type: 'string', description: 'New priority (optional)' },
                        assignee_account_id: { type: 'string', description: 'New assignee account ID (optional)' },
                    },
                    required: ['key'],
                },
                handler: async ({ key, summary, description, priority, assignee_account_id }) => {
                    const fields = {};
                    if (summary)
                        fields.summary = summary;
                    if (description)
                        fields.description = { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: description }] }] };
                    if (priority)
                        fields.priority = { name: priority };
                    if (assignee_account_id)
                        fields.assignee = { accountId: assignee_account_id };
                    await this.jiraFetch(`/issue/${key}`, { method: 'PUT', body: JSON.stringify({ fields }) });
                    return { ok: true, key };
                },
            },
            {
                name: 'jira_comment',
                description: 'Add a comment to a Jira issue',
                inputSchema: {
                    type: 'object',
                    properties: {
                        key: { type: 'string', description: 'Issue key (e.g. ENG-123)' },
                        body: { type: 'string', description: 'Comment text' },
                    },
                    required: ['key', 'body'],
                },
                handler: async ({ key, body }) => {
                    const data = await this.jiraFetch(`/issue/${key}/comment`, {
                        method: 'POST',
                        body: JSON.stringify({ body: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: body }] }] } }),
                    });
                    return { id: data.id, author: data.author?.displayName, created: data.created };
                },
            },
            {
                name: 'jira_projects',
                description: 'List accessible Jira projects',
                inputSchema: {
                    type: 'object',
                    properties: { max_results: { type: 'number', description: 'Max projects to return (default 50)' } },
                },
                handler: async ({ max_results = 50 }) => {
                    const data = await this.jiraFetch(`/project/search?maxResults=${max_results}`);
                    return {
                        total: data.total,
                        projects: data.values.map((p) => ({ id: p.id, key: p.key, name: p.name, type: p.projectTypeKey })),
                    };
                },
            },
            {
                name: 'jira_transitions',
                description: 'List available transitions for a Jira issue (for moving between statuses)',
                inputSchema: {
                    type: 'object',
                    properties: { key: { type: 'string', description: 'Issue key (e.g. ENG-123)' } },
                    required: ['key'],
                },
                handler: async ({ key }) => {
                    const data = await this.jiraFetch(`/issue/${key}/transitions`);
                    return { transitions: data.transitions.map((t) => ({ id: t.id, name: t.name, to: t.to?.name })) };
                },
            },
            {
                name: 'jira_my_issues',
                description: 'Get issues assigned to the authenticated user',
                inputSchema: {
                    type: 'object',
                    properties: {
                        status: { type: 'string', description: 'Filter by status name (optional)' },
                        limit: { type: 'number', description: 'Max issues (default 20)' },
                    },
                },
                handler: async ({ status, limit = 20 }) => {
                    let jql = 'assignee = currentUser() ORDER BY updated DESC';
                    if (status)
                        jql = `assignee = currentUser() AND status = "${status}" ORDER BY updated DESC`;
                    const data = await this.jiraFetch(`/search?jql=${encodeURIComponent(jql)}&maxResults=${limit}&fields=summary,status,priority,project,updated`);
                    return {
                        total: data.total, count: data.issues.length,
                        issues: data.issues.map((i) => ({
                            key: i.key, summary: i.fields.summary, status: i.fields.status?.name,
                            priority: i.fields.priority?.name, project: i.fields.project?.name, updated: i.fields.updated,
                        })),
                    };
                },
            },
        ];
    }
}
