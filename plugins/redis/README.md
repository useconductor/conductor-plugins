# Redis Plugin

Read and write Redis keys, lists, hashes, sets, and pub/sub channels from Conductor.

## Setup

1. Have a Redis instance running (local or remote).
2. Configure the plugin with your connection URL:

```bash
conductor config set redis url redis://localhost:6379
```

For TLS/auth:

```bash
conductor config set redis url rediss://user:password@your-redis-host:6380
```

## Available Tools

| Tool | Description |
|------|-------------|
| `redis_get` | Get a key's value |
| `redis_set` | Set a key with optional TTL |
| `redis_delete` | Delete one or more keys |
| `redis_scan` | Scan keys matching a pattern |
| `redis_hget` | Get a hash field value |
| `redis_hset` | Set a hash field |
| `redis_lpush` / `redis_rpush` | Push items to a list |
| `redis_lpop` / `redis_rpop` | Pop items from a list |
| `redis_sadd` / `redis_smembers` | Manage set members |
| `redis_publish` | Publish a message to a channel |
