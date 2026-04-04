/**
 * n8n Plugin — TheAlxLabs / Conductor
 *
 * Full n8n automation platform integration:
 * - Workflows: list, activate/deactivate, get structure, trigger manually
 * - Executions: list, inspect, retry, delete
 * - Webhooks: trigger webhook-based workflows with custom payloads
 * - Credentials: list (no secrets exposed)
 * - Tags: organize and filter workflows by tag
 * - Health: instance status and queue metrics
 *
 * Works with both self-hosted n8n and n8n Cloud.
 *
 * Setup:
 *   1. n8n → Settings → API → Create API Key
 *   2. Run: conductor plugins config n8n api_key <YOUR_KEY>
 *   3. Run: conductor plugins config n8n base_url <YOUR_N8N_URL>
 *      e.g. https://n8n.yourdomain.com  or  https://app.n8n.cloud/api
 *
 * Keychain: n8n / api_key, n8n / base_url
 *
 * Note: Your n8n instance at n8n-alxstuff.zeabur.app is already supported.
 */
interface PluginConfigField {
    key: string;
    label: string;
    type: 'string' | 'password' | 'boolean' | 'select';
    required?: boolean;
    secret?: boolean;
    service?: string;
    description?: string;
    options?: string[];
}
interface PluginConfigSchema {
    fields: PluginConfigField[];
    setupInstructions?: string;
}
interface PluginTool {
    name: string;
    description: string;
    inputSchema: Record<string, unknown>;
    handler: (input: Record<string, unknown>) => Promise<unknown>;
    requiresApproval?: boolean;
}
interface Plugin {
    name: string;
    description: string;
    version: string;
    configSchema?: PluginConfigSchema;
    initialize(conductor: Conductor): Promise<void>;
    isConfigured(): boolean;
    getTools(): PluginTool[];
    getContext?(): Promise<string | null>;
}
interface ConfigManagerLike {
    get<T = string>(key: string): T | undefined;
    set(key: string, value: unknown): Promise<void>;
    getConfigDir(): string;
}
interface Conductor {
    getConfig(): ConfigManagerLike;
}
export declare class N8nPlugin implements Plugin {
    name: string;
    description: string;
    version: string;
    configSchema: {
        fields: ({
            key: string;
            label: string;
            type: "password";
            required: boolean;
            secret: boolean;
            service: string;
            description?: undefined;
        } | {
            key: string;
            label: string;
            type: "string";
            required: boolean;
            secret: boolean;
            description: string;
            service?: undefined;
        })[];
        setupInstructions: string;
    };
    private keychain;
    initialize(conductor: Conductor): Promise<void>;
    isConfigured(): boolean;
    private getConfig;
    private n8nFetch;
    /** Fire a webhook URL directly — used for webhook-triggered workflows */
    private webhookFetch;
    private formatWorkflow;
    private formatExecution;
    private detectTriggerType;
    private extractWebhookPath;
    getTools(): PluginTool[];
}
export {};
