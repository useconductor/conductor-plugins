# Figma Plugin

Access Figma files, nodes, components, comments, and exports from Conductor.

## Setup

1. In Figma, go to **Account Settings** and find the **Personal access tokens** section.
2. Create a new token at [https://www.figma.com/developers/api#access-tokens](https://www.figma.com/developers/api#access-tokens).
3. Configure the plugin:

```bash
conductor config set figma access_token YOUR_PERSONAL_ACCESS_TOKEN
```

## Available Tools

| Tool | Description |
|------|-------------|
| `figma_get_file` | Get file metadata and top-level structure |
| `figma_get_node` | Get details for a specific node by ID |
| `figma_list_components` | List all components in a file |
| `figma_list_styles` | List all styles in a file |
| `figma_get_comments` | Get comments on a file |
| `figma_post_comment` | Post a comment on a file |
| `figma_export_image` | Export a node as a PNG/SVG/JPG |
