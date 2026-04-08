# GitLab Plugin

Manage GitLab projects, issues, merge requests, and CI/CD pipelines from Conductor.

## Setup

1. Go to [https://gitlab.com/-/user_settings/personal_access_tokens](https://gitlab.com/-/user_settings/personal_access_tokens) and create a Personal Access Token.
2. Grant the `api` scope (or narrower scopes as needed).
3. Configure the plugin:

```bash
conductor config set gitlab token YOUR_PERSONAL_ACCESS_TOKEN
```

For self-hosted GitLab, set the base URL:

```bash
conductor config set gitlab base_url https://gitlab.yourcompany.com
```

## Available Tools

| Tool | Description |
|------|-------------|
| `gitlab_list_projects` | List accessible projects |
| `gitlab_get_project` | Get project details |
| `gitlab_list_issues` | List issues in a project |
| `gitlab_create_issue` | Create a new issue |
| `gitlab_update_issue` | Update an existing issue |
| `gitlab_list_mrs` | List merge requests |
| `gitlab_create_mr` | Create a merge request |
| `gitlab_list_pipelines` | List CI/CD pipelines |
| `gitlab_trigger_pipeline` | Trigger a new pipeline |
| `gitlab_get_job_log` | Get job logs from a pipeline |
| `gitlab_list_branches` | List branches in a project |
| `gitlab_get_file` | Get a file from the repository |
