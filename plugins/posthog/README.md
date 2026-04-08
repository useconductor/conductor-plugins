# PostHog Plugin

Query PostHog analytics, manage feature flags, and inspect product insights from Conductor.

## Setup

1. Go to **PostHog** → **Settings** → **User API Keys** at [https://app.posthog.com/settings/user-api-keys](https://app.posthog.com/settings/user-api-keys).
2. Create a Personal API Key.
3. Configure the plugin:

```bash
conductor config set posthog api_key YOUR_PERSONAL_API_KEY
conductor config set posthog host https://app.posthog.com
```

For self-hosted PostHog, replace the host with your instance URL.

## Available Tools

| Tool | Description |
|------|-------------|
| `posthog_events` | Query recent events |
| `posthog_actions` | List defined actions |
| `posthog_feature_flags` | List all feature flags |
| `posthog_get_flag` | Get details for a feature flag |
| `posthog_cohorts` | List cohorts |
| `posthog_insights` | Get funnel and trend insights |
| `posthog_recordings` | List session recordings metadata |
| `posthog_persons` | Search persons/users |
