# Trello Plugin

Manage Trello boards, lists, cards, and members from Conductor.

## Setup

1. Go to [https://trello.com/power-ups/admin](https://trello.com/power-ups/admin) and create a Power-Up to get an API key.
2. Generate a token for your account by visiting:
   `https://trello.com/1/authorize?expiration=never&scope=read,write&response_type=token&key=YOUR_API_KEY`
3. Configure the plugin:

```bash
conductor config set trello api_key YOUR_API_KEY
conductor config set trello token YOUR_TOKEN
```

## Available Tools

| Tool | Description |
|------|-------------|
| `trello_list_boards` | List all boards for the authenticated user |
| `trello_get_board` | Get board details and lists |
| `trello_list_cards` | List cards on a board or list |
| `trello_get_card` | Get a single card's details |
| `trello_create_card` | Create a new card |
| `trello_update_card` | Update a card (title, description, due date, etc.) |
| `trello_move_card` | Move a card to a different list |
| `trello_archive_card` | Archive a card |
