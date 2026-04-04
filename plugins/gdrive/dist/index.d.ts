/**
 * Google Drive Plugin
 *
 * List, search, read, upload, and manage Google Drive files.
 * Requires Google OAuth — google / access_token in keychain.
 *
 * Scopes needed:
 *   https://www.googleapis.com/auth/drive.readonly       (for read-only)
 *   https://www.googleapis.com/auth/drive                (for full access)
 *   https://www.googleapis.com/auth/drive.file           (for files created by the app)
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
export declare class GoogleDrivePlugin implements Plugin {
    name: string;
    description: string;
    version: string;
    private keychain;
    initialize(conductor: Conductor): Promise<void>;
    isConfigured(): boolean;
    private getToken;
    private driveFetch;
    private formatFile;
    getTools(): PluginTool[];
}
export {};
