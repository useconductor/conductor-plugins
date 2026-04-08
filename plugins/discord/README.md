# Discord Plugin

Send messages, manage channels, and interact with Discord servers from Conductor.

## Setup

1. Go to [https://discord.com/developers/applications](https://discord.com/developers/applications) and create an application.
2. Under **Bot**, create a bot and copy the token.
3. Invite the bot to your server with the appropriate permissions.
4. Configure the plugin:

```bash
conductor config set discord bot_token YOUR_BOT_TOKEN
```

## Available Tools

| Tool | Description |
|------|-------------|
| `discord_send_message` | Send a message to a channel |
| `discord_read_channel` | Read recent messages from a channel |
| `discord_list_channels` | List channels in a server |
| `discord_create_channel` | Create a new channel |
| `discord_delete_channel` | Delete a channel |
| `discord_list_members` | List members in a server |
| `discord_add_reaction` | Add an emoji reaction to a message |
| `discord_delete_message` | Delete a message |
