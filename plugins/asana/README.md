# Asana Plugin

Manage Asana workspaces, projects, tasks, and teams from Conductor.

## Setup

1. Go to [https://app.asana.com/0/my-apps](https://app.asana.com/0/my-apps) and create a Personal Access Token.
2. Configure the plugin:

```bash
conductor config set asana access_token YOUR_PERSONAL_ACCESS_TOKEN
```

## Available Tools

| Tool | Description |
|------|-------------|
| `asana_workspaces` | List all workspaces |
| `asana_projects` | List projects in a workspace |
| `asana_tasks` | List tasks in a project |
| `asana_get_task` | Get details for a task |
| `asana_create_task` | Create a new task |
| `asana_update_task` | Update an existing task |
| `asana_add_subtask` | Add a subtask to an existing task |
| `asana_add_comment` | Add a comment to a task |
| `asana_sections` | List sections in a project |
| `asana_teams` | List teams in a workspace |
