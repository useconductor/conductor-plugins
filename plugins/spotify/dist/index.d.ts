/**
 * Spotify Plugin — TheAlxLabs / Conductor
 *
 * Full Spotify control: playback, search, playlists, queue, recommendations.
 * Uses Spotify Web API with OAuth 2.0 (Authorization Code + PKCE).
 *
 * Setup:
 *   1. https://developer.spotify.com/dashboard → Create App
 *   2. Add redirect URI: http://localhost:4839/spotify/callback
 *   3. Copy Client ID
 *   4. Run: conductor plugins auth spotify
 *      (opens browser for one-click OAuth — no client secret needed with PKCE)
 *
 * Keychain entries: spotify/access_token, spotify/refresh_token, spotify/client_id
 *
 * Auto-refreshes expired tokens transparently.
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
export declare class SpotifyPlugin implements Plugin {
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
            service?: undefined;
        } | {
            key: string;
            label: string;
            type: "password";
            required: boolean;
            secret: boolean;
            service: string;
        })[];
        setupInstructions: string;
    };
    private keychain;
    private configDir;
    initialize(conductor: Conductor): Promise<void>;
    isConfigured(): boolean;
    private getToken;
    /** Refresh the access token using the stored refresh token. */
    private refreshToken;
    private spotifyFetch;
    private formatTrack;
    private formatPlaylist;
    private msToTime;
    getTools(): PluginTool[];
}
export {};
