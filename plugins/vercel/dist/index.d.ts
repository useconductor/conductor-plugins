/**
 * Vercel Plugin — TheAlxLabs / Conductor
 *
 * Full Vercel project and deployment management:
 * - Deployments: list, inspect, redeploy, cancel, rollback
 * - Projects: list, create, update settings
 * - Domains: list, add, verify, check DNS
 * - Environment variables: read, add, update, delete (all environments)
 * - Logs: stream deployment build logs
 * - Teams: list projects across teams
 * - Aliases: manage custom domains on deployments
 *
 * Setup:
 *   1. https://vercel.com/account/tokens → Create Token
 *   2. Run: conductor plugins config vercel token <YOUR_TOKEN>
 *
 * Keychain: vercel / token
 * Optional: vercel / team_id (for team scoping)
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
export declare class VercelPlugin implements Plugin {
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
            description: string;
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
    private getAuth;
    private vercelFetch;
    private formatDeployment;
    private formatProject;
    getTools(): PluginTool[];
}
export {};
