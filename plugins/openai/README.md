# OpenAI Plugin

Use OpenAI APIs for chat completions, embeddings, image generation, and more from Conductor.

## Setup

1. Go to [https://platform.openai.com/api-keys](https://platform.openai.com/api-keys) and create an API key.
2. Configure the plugin:

```bash
conductor config set openai api_key YOUR_API_KEY
```

## Available Tools

| Tool | Description |
|------|-------------|
| `openai_chat` | Create a chat completion (GPT-4, GPT-3.5, etc.) |
| `openai_embeddings` | Generate embeddings for text |
| `openai_image` | Generate an image with DALL-E |
| `openai_transcribe` | Transcribe audio with Whisper |
| `openai_list_models` | List all available models |
| `openai_fine_tune` | Create a fine-tuning job |
| `openai_list_fine_tunes` | List fine-tuning jobs |
| `openai_moderation` | Check text against content policy |
