/**
 * GitHub Actions Plugin — TheAlxLabs / Conductor
 *
 * Full GitHub CI/CD and project management:
 * - Workflow runs: trigger, monitor, cancel, get logs
 * - Pull requests: list, create, review, merge
 * - Issues: create, update, comment, assign, label
 * - Releases: list, create, publish
 * - Notifications: check what needs attention
 * - Code search across your repos
 *
 * Extends the existing github plugin (which handles public data).
 * This plugin focuses on authenticated, write, and Actions operations.
 *
 * Setup:
 *   1. https://github.com/settings/tokens → Fine-grained or classic PAT
 *   2. Scopes needed: repo, workflow, read:user, notifications
 *   3. Run: conductor plugins config github_actions token <YOUR_TOKEN>
 *
 * Keychain: github / token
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
export declare class GitHubActionsPlugin implements Plugin {
    name: string;
    description: string;
    version: string;
    private keychain;
    initialize(conductor: Conductor): Promise<void>;
    isConfigured(): boolean;
    private getToken;
    private ghFetch;
    private formatRun;
    private formatPR;
    private formatIssue;
    getTools(): PluginTool[];
}
export {};
