/**
 * Gmail Plugin
 *
 * Read, search, send, and manage Gmail via the Gmail REST API.
 * Requires a Google OAuth access token stored in keychain as
 *   google / access_token
 *
 * Run `conductor ai setup google` or the OAuth flow to authenticate.
 *
 * Scopes needed:
 *   https://www.googleapis.com/auth/gmail.readonly
 *   https://www.googleapis.com/auth/gmail.send
 *   https://www.googleapis.com/auth/gmail.modify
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
export declare class GmailPlugin implements Plugin {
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
    private configDir;
    initialize(conductor: Conductor): Promise<void>;
    isConfigured(): boolean;
    private getToken;
    private gmailFetch;
    /** Decode base64url to string */
    private b64decode;
    /** Extract plain text body from a message payload */
    private extractBody;
    /** Get header value from message headers */
    private getHeader;
    /** Encode email as RFC 2822 base64url for Gmail API */
    private encodeEmail;
    getTools(): PluginTool[];
}
export {};
