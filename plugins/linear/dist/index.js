/**
 * Linear Plugin — Conductor
 * Linear issue tracker via GraphQL API.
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
const LINEAR_API = 'https://api.linear.app/graphql';
export class LinearPlugin {
    name = 'linear';
    description = 'Linear issue tracker — manage issues, projects, teams, and comments';
    version = '1.0.0';
    keychain;
    configSchema = {
        fields: [
            { key: 'api_key', label: 'Linear API Key', type: 'password', required: true, secret: true, service: 'linear', description: 'Your Linear personal API key' },
        ],
        setupInstructions: 'Go to https://linear.app/settings/api and create a Personal API Key.',
    };
    async initialize(conductor) {
        this.keychain = new Keychain(conductor.getConfig().getConfigDir());
    }
    isConfigured() { return true; }
    async getKey() {
        const key = await this.keychain.get('linear', 'api_key');
        if (!key)
            throw new Error('Linear API key not configured. Run: conductor linear setup');
        return key;
    }
    async gql(query, variables = {}) {
        const key = await this.getKey();
        const res = await fetch(LINEAR_API, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: key },
            body: JSON.stringify({ query, variables }),
        });
        if (!res.ok)
            throw new Error(`Linear HTTP ${res.status}: ${res.statusText}`);
        const json = await res.json();
        if (json.errors?.length)
            throw new Error(`Linear API error: ${json.errors[0].message}`);
        return json.data;
    }
    getTools() {
        return [
            {
                name: 'linear_issues',
                description: 'List issues assigned to the authenticated user or filtered by team/state',
                inputSchema: {
                    type: 'object',
                    properties: {
                        team_id: { type: 'string', description: 'Filter by team ID (optional)' },
                        state: { type: 'string', description: 'Filter by state name e.g. "In Progress" (optional)' },
                        limit: { type: 'number', description: 'Max issues to return (default 20)' },
                    },
                },
                handler: async ({ team_id, state, limit = 20 }) => {
                    const filter = {};
                    if (team_id)
                        filter.team = { id: { eq: team_id } };
                    if (state)
                        filter.state = { name: { eq: state } };
                    const data = await this.gql(`
            query($filter: IssueFilter, $first: Int) {
              issues(filter: $filter, first: $first, orderBy: updatedAt) {
                nodes { id identifier title priority state { name } assignee { name } team { name } createdAt updatedAt url }
              }
            }
          `, { filter: Object.keys(filter).length ? filter : undefined, first: limit });
                    return { count: data.issues.nodes.length, issues: data.issues.nodes };
                },
            },
            {
                name: 'linear_issue',
                description: 'Get details for a specific Linear issue by ID or identifier (e.g. ENG-123)',
                inputSchema: {
                    type: 'object',
                    properties: { id: { type: 'string', description: 'Issue ID or identifier like ENG-123' } },
                    required: ['id'],
                },
                handler: async ({ id }) => {
                    // Try by identifier first, then by UUID
                    const isUUID = /^[0-9a-f-]{36}$/i.test(id);
                    if (isUUID) {
                        const data = await this.gql(`
              query($id: String!) {
                issue(id: $id) { id identifier title description priority state { name } assignee { name } team { name } comments { nodes { body user { name } createdAt } } url createdAt updatedAt }
              }
            `, { id });
                        return data.issue;
                    }
                    else {
                        const data = await this.gql(`
              query($filter: IssueFilter) {
                issues(filter: $filter, first: 1) {
                  nodes { id identifier title description priority state { name } assignee { name } team { name } comments { nodes { body user { name } createdAt } } url createdAt updatedAt }
                }
              }
            `, { filter: { identifier: { eq: id } } });
                        if (!data.issues.nodes.length)
                            throw new Error(`Issue "${id}" not found`);
                        return data.issues.nodes[0];
                    }
                },
            },
            {
                name: 'linear_create_issue',
                description: 'Create a new issue in Linear',
                inputSchema: {
                    type: 'object',
                    properties: {
                        title: { type: 'string', description: 'Issue title' },
                        team_id: { type: 'string', description: 'Team ID to create issue in' },
                        description: { type: 'string', description: 'Issue description (markdown)' },
                        priority: { type: 'number', description: '0=none, 1=urgent, 2=high, 3=medium, 4=low' },
                        assignee_id: { type: 'string', description: 'User ID to assign (optional)' },
                    },
                    required: ['title', 'team_id'],
                },
                handler: async ({ title, team_id, description, priority, assignee_id }) => {
                    const data = await this.gql(`
            mutation($input: IssueCreateInput!) {
              issueCreate(input: $input) { success issue { id identifier title url } }
            }
          `, { input: { title, teamId: team_id, description, priority, assigneeId: assignee_id } });
                    return data.issueCreate;
                },
            },
            {
                name: 'linear_update_issue',
                description: 'Update an existing Linear issue',
                inputSchema: {
                    type: 'object',
                    properties: {
                        id: { type: 'string', description: 'Issue ID (UUID)' },
                        title: { type: 'string', description: 'New title (optional)' },
                        description: { type: 'string', description: 'New description (optional)' },
                        state_id: { type: 'string', description: 'New state ID (optional)' },
                        priority: { type: 'number', description: 'New priority 0-4 (optional)' },
                        assignee_id: { type: 'string', description: 'New assignee user ID (optional)' },
                    },
                    required: ['id'],
                },
                handler: async ({ id, title, description, state_id, priority, assignee_id }) => {
                    const input = {};
                    if (title)
                        input.title = title;
                    if (description)
                        input.description = description;
                    if (state_id)
                        input.stateId = state_id;
                    if (priority !== undefined)
                        input.priority = priority;
                    if (assignee_id)
                        input.assigneeId = assignee_id;
                    const data = await this.gql(`
            mutation($id: String!, $input: IssueUpdateInput!) {
              issueUpdate(id: $id, input: $input) { success issue { id identifier title state { name } url } }
            }
          `, { id, input });
                    return data.issueUpdate;
                },
            },
            {
                name: 'linear_comment',
                description: 'Add a comment to a Linear issue',
                inputSchema: {
                    type: 'object',
                    properties: {
                        issue_id: { type: 'string', description: 'Issue ID (UUID)' },
                        body: { type: 'string', description: 'Comment body (markdown)' },
                    },
                    required: ['issue_id', 'body'],
                },
                handler: async ({ issue_id, body }) => {
                    const data = await this.gql(`
            mutation($input: CommentCreateInput!) {
              commentCreate(input: $input) { success comment { id body createdAt } }
            }
          `, { input: { issueId: issue_id, body } });
                    return data.commentCreate;
                },
            },
            {
                name: 'linear_teams',
                description: 'List all teams in the Linear workspace',
                inputSchema: { type: 'object', properties: {} },
                handler: async () => {
                    const data = await this.gql(`
            query { teams { nodes { id name key description memberCount } } }
          `);
                    return { count: data.teams.nodes.length, teams: data.teams.nodes };
                },
            },
            {
                name: 'linear_me',
                description: 'Get the authenticated user\'s profile and assigned issues',
                inputSchema: { type: 'object', properties: {} },
                handler: async () => {
                    const data = await this.gql(`
            query {
              viewer {
                id name email
                assignedIssues(first: 20, orderBy: updatedAt) {
                  nodes { id identifier title state { name } priority url }
                }
              }
            }
          `);
                    return data.viewer;
                },
            },
            {
                name: 'linear_projects',
                description: 'List projects in Linear, optionally filtered by team',
                inputSchema: {
                    type: 'object',
                    properties: {
                        team_id: { type: 'string', description: 'Filter by team ID (optional)' },
                        limit: { type: 'number', description: 'Max projects to return (default 20)' },
                    },
                },
                handler: async ({ team_id, limit = 20 }) => {
                    const filter = team_id ? { teams: { some: { id: { eq: team_id } } } } : undefined;
                    const data = await this.gql(`
            query($filter: ProjectFilter, $first: Int) {
              projects(filter: $filter, first: $first) {
                nodes { id name description state progress startDate targetDate }
              }
            }
          `, { filter, first: limit });
                    return { count: data.projects.nodes.length, projects: data.projects.nodes };
                },
            },
        ];
    }
}
