/**
 * HomeKit Plugin — TheAlxLabs / Conductor
 *
 * Control HomeKit smart home devices via the Homebridge UI REST API
 * (homebridge-config-ui-x). Requires Homebridge with the UI plugin installed.
 *
 * Setup:
 *   1. Install Homebridge: https://homebridge.io
 *      (homebridge-config-ui-x is included by default with most install methods)
 *   2. Run: conductor plugins config homekit base_url http://homebridge.local:8581
 *   3. Run: conductor plugins config homekit username admin
 *   4. Run: conductor plugins config homekit password <YOUR_PASSWORD>
 *
 * Keychain entries: homekit/base_url, homekit/username, homekit/password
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
export declare class HomeKitPlugin implements Plugin {
    name: string;
    description: string;
    version: string;
    configSchema: {
        fields: ({
            key: string;
            label: string;
            type: "string";
            required: boolean;
            secret: boolean;
            description: string;
            service?: undefined;
        } | {
            key: string;
            label: string;
            type: "password";
            required: boolean;
            secret: boolean;
            service: string;
            description?: undefined;
        })[];
        setupInstructions: string;
    };
    private keychain;
    private cachedToken;
    private tokenExpiry;
    initialize(conductor: Conductor): Promise<void>;
    isConfigured(): boolean;
    private getCredentials;
    /** Authenticate with Homebridge UI and return a JWT token (cached). */
    private getToken;
    private homebridgeFetch;
    private formatAccessory;
    getTools(): PluginTool[];
}
export {};
