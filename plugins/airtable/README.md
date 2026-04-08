# Airtable Plugin

Manage Airtable bases, tables, records, and fields from Conductor.

## Setup

1. Go to [https://airtable.com/create/tokens](https://airtable.com/create/tokens) and create a Personal Access Token.
2. Grant the `data.records:read`, `data.records:write`, `schema.bases:read`, and `schema.bases:write` scopes.
3. Configure the plugin:

```bash
conductor config set airtable api_key YOUR_PERSONAL_ACCESS_TOKEN
```

## Available Tools

| Tool | Description |
|------|-------------|
| `airtable_list_bases` | List all accessible bases |
| `airtable_list_tables` | List tables in a base |
| `airtable_list_records` | Query records with optional filter/sort |
| `airtable_get_record` | Get a single record by ID |
| `airtable_create_record` | Create a new record |
| `airtable_update_record` | Update an existing record |
| `airtable_delete_record` | Delete a record |
| `airtable_list_fields` | List fields in a table |
