# Monday.com Plugin

Manage Monday.com boards, items, columns, and updates from Conductor.

## Setup

1. Log in to Monday.com and go to **Developers** → **My Access Tokens** at [https://monday.com/settings/api](https://monday.com/settings/api).
2. Copy your personal API token.
3. Configure the plugin:

```bash
conductor config set monday api_token YOUR_API_TOKEN
```

## Available Tools

| Tool | Description |
|------|-------------|
| `monday_list_boards` | List all accessible boards |
| `monday_get_board` | Get board details and columns |
| `monday_list_items` | List items on a board |
| `monday_get_item` | Get a single item with its column values |
| `monday_create_item` | Create a new item on a board |
| `monday_update_item` | Update column values on an item |
| `monday_archive_item` | Archive an item |
| `monday_add_update` | Add a comment/update to an item |
