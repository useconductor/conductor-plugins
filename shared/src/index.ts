// Plugin interface — matches the interface in the main Conductor repo
export interface PluginConfigField {
  key: string;
  label: string;
  type: 'string' | 'password' | 'boolean' | 'select';
  required?: boolean;
  secret?: boolean;
  service?: string;
  description?: string;
  options?: string[];
}

export interface PluginConfigSchema {
  fields: PluginConfigField[];
  setupInstructions?: string;
}

export interface PluginTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  handler: (input: Record<string, unknown>) => Promise<unknown>;
  requiresApproval?: boolean;
}

export interface Plugin {
  name: string;
  description: string;
  version: string;
  configSchema?: PluginConfigSchema;
  initialize(conductor: Conductor): Promise<void>;
  isConfigured(): boolean;
  getTools(): PluginTool[];
  getContext?(): Promise<string | null>;
}

// Minimal Conductor interface that plugins need
export interface ConfigManagerLike {
  get<T = string>(key: string): T | undefined;
  set(key: string, value: unknown): Promise<void>;
  getConfigDir(): string;
}

export interface Conductor {
  getConfig(): ConfigManagerLike;
}

// Keychain — simple secret storage shim
export class Keychain {
  private dir: string;
  private store: Map<string, string> = new Map();

  constructor(configDir: string) {
    this.dir = configDir;
  }

  private key(service: string, account: string): string {
    return `${service}:${account}`;
  }

  async get(service: string, account: string): Promise<string | null> {
    // Try environment variable first (CI/CD friendly)
    const envKey = `CONDUCTOR_${service.toUpperCase()}_${account.toUpperCase().replace(/-/g, '_')}`;
    if (process.env[envKey]) return process.env[envKey]!;
    return this.store.get(this.key(service, account)) ?? null;
  }

  async set(service: string, account: string, value: string): Promise<void> {
    this.store.set(this.key(service, account), value);
  }

  async delete(service: string, account: string): Promise<void> {
    this.store.delete(this.key(service, account));
  }
}

// withRetry — simple exponential backoff retry helper
export async function withRetry<T>(
  fn: () => Promise<T>,
  maxAttempts = 3,
  baseDelayMs = 500
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err: any) {
      lastError = err;
      // Don't retry 4xx errors (except 429)
      if (err?.status && err.status >= 400 && err.status < 500 && err.status !== 429) {
        throw err;
      }
      if (attempt < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, baseDelayMs * Math.pow(2, attempt)));
      }
    }
  }
  throw lastError;
}
