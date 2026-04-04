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
export class AsanaPlugin {
    name = 'asana';
    description = 'Asana project management — manage workspaces, projects, and tasks';
    version = '1.0.0';
    keychain = null;
    configDir = '';
    configSchema = {
        setupInstructions: 'Create a Personal Access Token at https://app.asana.com/0/my-apps',
        fields: [
            { key: 'access_token', label: 'Personal Access Token', type: 'password', required: true, secret: true, service: 'asana', description: 'Asana Personal Access Token' },
        ],
    };
    async initialize(conductor) {
        this.configDir = conductor.getConfig().getConfigDir();
        this.keychain = new Keychain(this.configDir);
    }
    isConfigured() {
        return !!(process.env['CONDUCTOR_ASANA_ACCESS_TOKEN']);
    }
    async getToken() {
        const token = await this.keychain.get('asana', 'access_token');
        if (!token)
            throw new Error('Asana access token not configured');
        return token;
    }
    async request(path, method = 'GET', body) {
        const token = await this.getToken();
        const res = await fetch(`https://app.asana.com/api/1.0${path}`, {
            method,
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json',
                'Accept': 'application/json',
            },
            body: body ? JSON.stringify(body) : undefined,
        });
        if (!res.ok) {
            const err = await res.text();
            throw new Error(`Asana API error ${res.status}: ${err}`);
        }
        return res.json();
    }
    getTools() {
        return [
            {
                name: 'asana_workspaces',
                description: 'List all Asana workspaces accessible to the current user',
                inputSchema: { type: 'object', properties: {}, required: [] },
                handler: async (_input) => this.request('/workspaces'),
            },
            {
                name: 'asana_projects',
                description: 'List projects in an Asana workspace',
                inputSchema: {
                    type: 'object',
                    properties: {
                        workspace: { type: 'string', description: 'Workspace GID' },
                        limit: { type: 'number', description: 'Max projects to return', default: 50 },
                    },
                    required: ['workspace'],
                },
                handler: async (input) => {
                    const { workspace, limit = 50 } = input;
                    return this.request(`/projects?workspace=${workspace}&limit=${limit}&opt_fields=name,color,archived,permalink_url`);
                },
            },
            {
                name: 'asana_tasks',
                description: 'List tasks in an Asana project',
                inputSchema: {
                    type: 'object',
                    properties: {
                        project: { type: 'string', description: 'Project GID' },
                        limit: { type: 'number', description: 'Max tasks to return', default: 50 },
                        completed_since: { type: 'string', description: 'Only include tasks completed after this ISO 8601 date (use "now" for incomplete tasks)' },
                    },
                    required: ['project'],
                },
                handler: async (input) => {
                    const { project, limit = 50, completed_since } = input;
                    const params = new URLSearchParams({ project, limit: String(limit), opt_fields: 'name,completed,due_on,assignee.name' });
                    if (completed_since)
                        params.set('completed_since', completed_since);
                    return this.request(`/tasks?${params}`);
                },
            },
            {
                name: 'asana_task',
                description: 'Get full details for a specific Asana task',
                inputSchema: {
                    type: 'object',
                    properties: { gid: { type: 'string', description: 'Task GID' } },
                    required: ['gid'],
                },
                handler: async (input) => {
                    const { gid } = input;
                    return this.request(`/tasks/${gid}?opt_fields=name,notes,assignee,due_on,completed,tags,projects,parent`);
                },
            },
            {
                name: 'asana_my_tasks',
                description: 'List tasks assigned to me in a workspace',
                inputSchema: {
                    type: 'object',
                    properties: {
                        workspace: { type: 'string', description: 'Workspace GID' },
                        limit: { type: 'number', description: 'Max tasks to return', default: 50 },
                    },
                    required: ['workspace'],
                },
                handler: async (input) => {
                    const { workspace, limit = 50 } = input;
                    return this.request(`/tasks?assignee=me&workspace=${workspace}&completed_since=now&limit=${limit}&opt_fields=name,due_on,projects.name`);
                },
            },
            {
                name: 'asana_create_task',
                description: 'Create a new task in Asana',
                inputSchema: {
                    type: 'object',
                    properties: {
                        name: { type: 'string', description: 'Task name' },
                        notes: { type: 'string', description: 'Task description' },
                        workspace: { type: 'string', description: 'Workspace GID (required if no project)' },
                        projects: { type: 'array', items: { type: 'string' }, description: 'Array of project GIDs to add task to' },
                        assignee: { type: 'string', description: 'Assignee GID or "me"' },
                        due_on: { type: 'string', description: 'Due date (YYYY-MM-DD)' },
                    },
                    required: ['name'],
                },
                requiresApproval: true,
                handler: async (input) => {
                    const { name, notes, workspace, projects, assignee, due_on } = input;
                    const data = { name };
                    if (notes)
                        data['notes'] = notes;
                    if (workspace)
                        data['workspace'] = workspace;
                    if (projects)
                        data['projects'] = projects;
                    if (assignee)
                        data['assignee'] = assignee;
                    if (due_on)
                        data['due_on'] = due_on;
                    return this.request('/tasks', 'POST', { data });
                },
            },
            {
                name: 'asana_update_task',
                description: 'Update an existing Asana task',
                inputSchema: {
                    type: 'object',
                    properties: {
                        gid: { type: 'string', description: 'Task GID' },
                        name: { type: 'string', description: 'New task name' },
                        notes: { type: 'string', description: 'Task description' },
                        completed: { type: 'boolean', description: 'Mark task as completed' },
                        assignee: { type: 'string', description: 'Assignee GID or "me"' },
                        due_on: { type: 'string', description: 'Due date (YYYY-MM-DD)' },
                    },
                    required: ['gid'],
                },
                requiresApproval: true,
                handler: async (input) => {
                    const { gid, name, notes, completed, assignee, due_on } = input;
                    const data = {};
                    if (name !== undefined)
                        data['name'] = name;
                    if (notes !== undefined)
                        data['notes'] = notes;
                    if (completed !== undefined)
                        data['completed'] = completed;
                    if (assignee !== undefined)
                        data['assignee'] = assignee;
                    if (due_on !== undefined)
                        data['due_on'] = due_on;
                    return this.request(`/tasks/${gid}`, 'PUT', { data });
                },
            },
        ];
    }
}
export default new AsanaPlugin();
