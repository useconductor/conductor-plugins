/**
 * Slack Plugin — TheAlxLabs / Conductor
 *
 * Send messages, read channels, search, and manage Slack workspaces.
 * Uses Slack Web API with a Bot User OAuth Token.
 *
 * Setup:
 *   1. Go to https://api.slack.com/apps and create an app
 *   2. Under "OAuth & Permissions", add these bot scopes:
 *      chat:write, channels:read, channels:history, users:read,
 *      search:read, files:write, reactions:write, im:write
 *   3. Install the app to your workspace and copy the Bot User OAuth Token
 *   4. Run: conductor slack setup
 *      (or: conductor plugins config slack bot_token xoxb-...)
 *
 * Keychain entry: slack/bot_token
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
export declare class SlackPlugin implements Plugin {
    name: string;
    description: string;
    version: string;
    private keychain;
    initialize(conductor: Conductor): Promise<void>;
    isConfigured(): boolean;
    private getToken;
    private slackFetch;
    getTools(): PluginTool[];
}
export {};
