# Supabase Plugin

Query tables, manage auth users, handle storage, and invoke edge functions in Supabase from Conductor.

## Setup

1. Open your project in the [Supabase Dashboard](https://supabase.com/dashboard).
2. Go to **Settings** → **API** to find your Project URL and service role key.
3. Configure the plugin:

```bash
conductor config set supabase url https://your-project.supabase.co
conductor config set supabase service_role_key YOUR_SERVICE_ROLE_KEY
```

> The service role key bypasses Row Level Security. Keep it secret and use it only from server-side contexts.

## Available Tools

| Tool | Description |
|------|-------------|
| `supabase_select` | Query rows from a table |
| `supabase_insert` | Insert rows into a table |
| `supabase_update` | Update rows matching a filter |
| `supabase_delete` | Delete rows matching a filter |
| `supabase_list_users` | List auth users |
| `supabase_get_user` | Get a single auth user |
| `supabase_list_buckets` | List storage buckets |
| `supabase_upload_file` | Upload a file to storage |
| `supabase_invoke_function` | Invoke a Supabase Edge Function |
| `supabase_logs` | Read recent realtime/function logs |
