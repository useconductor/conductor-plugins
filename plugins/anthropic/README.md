# Anthropic Plugin

Send messages to Claude models via the Anthropic API from Conductor.

## Setup

1. Go to [https://console.anthropic.com/settings/keys](https://console.anthropic.com/settings/keys) and create an API key.
2. Configure the plugin:

```bash
conductor config set anthropic api_key YOUR_API_KEY
```

## Available Tools

| Tool | Description |
|------|-------------|
| `anthropic_complete` | Send a message to a Claude model and get a completion |
| `anthropic_list_models` | List available Claude models |
| `anthropic_count_tokens` | Count tokens for a given prompt |
| `anthropic_stream` | Stream a completion response token by token |
