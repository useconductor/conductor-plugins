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
export declare class GitHubPlugin implements Plugin {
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
    initialize(_conductor: Conductor): Promise<void>;
    isConfigured(): boolean;
    private ghFetch;
    getTools(): PluginTool[];
}
export {};
