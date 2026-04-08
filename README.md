# conductor-plugins

> Official plugin marketplace for [Conductor](https://github.com/thegreatalxx/conductor) — the AI integration hub.

This marketplace extends Conductor with plugins **not included in the core**. Core plugins (GitHub, Slack, Stripe, Notion, Gmail, Google Calendar, and others) ship built-in with Conductor and do not need to be installed separately.

Install any marketplace plugin in one command:

```bash
conductor plugins install discord
conductor plugins install shopify
conductor plugins install supabase
```

Browse all plugins at [conductor.thealxlabs.ca/marketplace](https://conductor.thealxlabs.ca/marketplace).

---

## Available Plugins (15)

### Developer Tools

| Plugin | Tools | Description | Install |
|--------|-------|-------------|---------|
| [figma](./plugins/figma) | 7 | Files, nodes, components, and comments | `conductor plugins install figma` |
| [gitlab](./plugins/gitlab) | 12 | Projects, issues, merge requests, and pipelines | `conductor plugins install gitlab` |

### Communication

| Plugin | Tools | Description | Install |
|--------|-------|-------------|---------|
| [discord](./plugins/discord) | 8 | Send messages, manage channels and servers | `conductor plugins install discord` |
| [twilio](./plugins/twilio) | 6 | Send SMS, make calls, manage phone numbers | `conductor plugins install twilio` |
| [sendgrid](./plugins/sendgrid) | 6 | Send transactional and marketing email | `conductor plugins install sendgrid` |

### Productivity

| Plugin | Tools | Description | Install |
|--------|-------|-------------|---------|
| [airtable](./plugins/airtable) | 8 | Bases, tables, records, and field management | `conductor plugins install airtable` |
| [asana](./plugins/asana) | 10 | Projects, tasks, teams, and workspaces | `conductor plugins install asana` |
| [monday](./plugins/monday) | 8 | Boards, items, columns, and updates | `conductor plugins install monday` |
| [trello](./plugins/trello) | 8 | Boards, lists, cards, and members | `conductor plugins install trello` |

### Finance & Commerce

| Plugin | Tools | Description | Install |
|--------|-------|-------------|---------|
| [shopify](./plugins/shopify) | 10 | Products, orders, customers, and inventory | `conductor plugins install shopify` |

### AI & ML

| Plugin | Tools | Description | Install |
|--------|-------|-------------|---------|
| [openai](./plugins/openai) | 8 | Chat completions, embeddings, image generation, and fine-tuning | `conductor plugins install openai` |
| [anthropic](./plugins/anthropic) | 4 | Claude completions and model management | `conductor plugins install anthropic` |

### Analytics

| Plugin | Tools | Description | Install |
|--------|-------|-------------|---------|
| [posthog](./plugins/posthog) | 8 | Events, feature flags, cohorts, and insights | `conductor plugins install posthog` |

### Databases

| Plugin | Tools | Description | Install |
|--------|-------|-------------|---------|
| [redis](./plugins/redis) | 10 | Get, set, delete, list, and pub/sub operations | `conductor plugins install redis` |
| [supabase](./plugins/supabase) | 10 | Tables, auth, storage, and edge functions | `conductor plugins install supabase` |

---

## Core Plugins (Built-in)

The following plugins are included with Conductor and do **not** need to be installed from the marketplace:

- **GitHub** — repositories, issues, pull requests, actions
- **Slack** — messaging, channels, search
- **Stripe** — charges, customers, subscriptions
- **Gmail** — read, send, search email
- **Google Calendar** — events and calendar management
- **Google Drive** — files and folder management
- **Notion** — pages and database queries
- **Spotify** — playback and music search
- **Vercel** — deployments and project management
- **Linear** — issues and project tracking
- **Jira** — issues, sprints, and boards
- **n8n** — workflow automation
- **HomeKit** — smart home control
- **Weather** — current conditions and forecasts
- **X (Twitter)** — tweets, search, timelines

---

## How It Works

When you run `conductor plugins install <id>`, Conductor:

1. Fetches the registry from `https://raw.githubusercontent.com/thegreatalxx/conductor-plugins/main/registry.json`
2. Finds the plugin entry and its compiled asset path
3. Downloads the `.js` file directly from this repo via GitHub's raw content URL
4. Saves it to `~/.conductor/plugins/<id>.js`
5. Dynamically imports it — no restart required

Plugins are compiled TypeScript. The source lives in `plugins/<id>/src/`, the compiled output in `plugins/<id>/dist/<id>.js`. The `dist/` folders are committed so they can be downloaded without a build step.

---

## Plugin Structure

Each plugin folder follows this layout:

```
plugins/
└── discord/
    ├── README.md          # Setup and tool reference
    ├── package.json       # Plugin metadata
    ├── tsconfig.json      # TypeScript config
    ├── src/
    │   └── index.ts       # Plugin source (implements Plugin interface)
    └── dist/
        └── discord.js     # Compiled output — this is what Conductor downloads
```

The compiled `dist/<id>.js` must export a class implementing the Conductor `Plugin` interface:

```typescript
export class MyPlugin implements Plugin {
  name = 'my-plugin';
  description = 'What it does';
  version = '1.0.0';

  async initialize(conductor: Conductor): Promise<void> { /* setup */ }
  isConfigured(): boolean { /* return true if ready */ }
  getTools(): PluginTool[] { /* return tool definitions */ }
}
```

See [docs/plugin-authoring.md](./docs/plugin-authoring.md) for the full authoring guide.

---

## Creating a Plugin

1. Scaffold with `conductor plugin-create <name>` — this generates the folder structure
2. Implement your plugin in `src/index.ts`
3. Build with `npm run build` inside the plugin folder
4. Test locally: drop the compiled `dist/<id>.js` into `~/.conductor/plugins/` and run `conductor plugins list`
5. Submit a [Plugin Submission](https://github.com/thegreatalxx/conductor-plugins/issues/new) issue with your PR

All submitted plugins are reviewed for security and code quality before being merged.

---

## Contributing

- Read [docs/plugin-authoring.md](./docs/plugin-authoring.md)
- Follow the plugin structure above
- Make sure your plugin compiles cleanly with `tsc --noEmit`
- Open a PR — one plugin per PR please

---

## Security

This repo distributes code that runs on your machine with access to your credentials and services.

- All plugins are reviewed before being added to the registry
- Plugins run in the same process as Conductor — they are not sandboxed
- Credentials are stored in your OS keychain, never in plain text
- Report vulnerabilities privately via [SECURITY.md](./SECURITY.md) — do **not** open a public issue

---

## License

Apache 2.0 — see [LICENSE](./LICENSE).

Built by [TheAlxLabs](https://github.com/thegreatalxx). Not affiliated with any of the services these plugins connect to.
