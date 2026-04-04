/**
 * X (Twitter) Plugin
 *
 * Post tweets, search X, get user info, manage timeline.
 * Uses X API v2 with a Bearer Token (read) and OAuth 1.0a (write).
 *
 * Setup:
 *   For read-only (search, timeline, user lookup):
 *     1. Go to https://developer.x.com and create a project + app
 *     2. Copy the Bearer Token
 *     3. Run: conductor plugins config x bearer_token <YOUR_TOKEN>
 *
 *   For posting (tweets, likes, follows):
 *     Also needed: API Key, API Secret, Access Token, Access Token Secret
 *     These use OAuth 1.0a for user-level write access.
 *     Run: conductor plugins config x api_key <KEY>
 *          conductor plugins config x api_secret <SECRET>
 *          conductor plugins config x access_token <TOKEN>
 *          conductor plugins config x access_secret <SECRET>
 *
 * Stored in keychain as: x / bearer_token, x / api_key, etc.
 *
 * Note: X API free tier allows ~500k tweet reads/month and posting.
 *       Basic plan ($100/mo) removes most limits.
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
export declare class XPlugin implements Plugin {
    name: string;
    description: string;
    version: string;
    configSchema: {
        fields: {
            key: string;
            label: string;
            type: "password";
            required: boolean;
            secret: boolean;
            service: string;
        }[];
        setupInstructions: string;
    };
    private keychain;
    initialize(conductor: Conductor): Promise<void>;
    isConfigured(): boolean;
    private getBearerToken;
    private getOAuthCreds;
    /** Bearer token fetch (read operations) */
    private xFetch;
    /** OAuth 1.0a HMAC-SHA1 signature for write operations */
    private buildOAuthHeader;
    /** OAuth 1.0a signed POST (write operations) */
    private xPost;
    /** Format tweet fields for output */
    private formatTweet;
    getTools(): PluginTool[];
}
export {};
