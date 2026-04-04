/**
 * Notion Plugin
 *
 * Search, read, and create pages and databases in Notion.
 * Requires a Notion Integration API key.
 *
 * Setup:
 *   1. Go to https://www.notion.so/my-integrations and create an integration
 *   2. Copy the "Internal Integration Token" (starts with ntn_)
 *   3. Share each workspace page/db you want to access with your integration
 *   4. Run: conductor plugins config notion token <YOUR_TOKEN>
 *      OR set it during install when prompted
 *
 * Stored in keychain as: notion / api_key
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
export declare class NotionPlugin implements Plugin {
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
            description: string;
        }[];
        setupInstructions: string;
    };
    private keychain;
    initialize(conductor: Conductor): Promise<void>;
    isConfigured(): boolean;
    private getToken;
    private notionFetch;
    /** Extract plain text from Notion rich_text blocks */
    private richText;
    /** Extract plain text from a block's content */
    private blockText;
    /** Format a page for clean output */
    private formatPage;
    getTools(): PluginTool[];
}
export {};
