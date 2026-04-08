# SendGrid Plugin

Send transactional and marketing email via SendGrid from Conductor.

## Setup

1. Go to [https://app.sendgrid.com/settings/api_keys](https://app.sendgrid.com/settings/api_keys) and create an API key.
2. Grant at least **Mail Send** permissions (add **Marketing** permissions for contact management).
3. Configure the plugin:

```bash
conductor config set sendgrid api_key YOUR_API_KEY
```

## Available Tools

| Tool | Description |
|------|-------------|
| `sendgrid_send` | Send a single transactional email |
| `sendgrid_send_bulk` | Send to multiple recipients |
| `sendgrid_send_template` | Send using a dynamic template |
| `sendgrid_list_contacts` | List marketing contacts |
| `sendgrid_add_contact` | Add a contact to a list |
| `sendgrid_stats` | Get email delivery statistics |
