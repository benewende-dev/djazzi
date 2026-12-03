import { composioConnectBus } from '../auth/connector-events.js';
import { openLoopback } from '../auth/loopback-server.js';
import * as composioClient from '../composio/client.js';
import { composioAccountsRepo } from '../composio/repo.js';
import { invalidateCopilotInstructionsCache } from '../runtime/assembly/copilot/instructions.js';
import { CURATED_TOOLKIT_SLUGS } from '@x/shared/dist/composio.js';
import type { LocalConnectedAccount, Toolkit } from '../composio/types.js';
import { triggerSync as triggerGmailSync } from '../knowledge/sync_gmail.js';
import { triggerSync as triggerCalendarSync } from '../knowledge/sync_calendar.js';
import { triggerSync as triggerOutlookSync } from '../knowledge/sync_outlook.js';
import { triggerSync as triggerOutlookCalendarSync } from '../knowledge/sync_outlook_calendar.js';

const REDIRECT_URI = 'http://localhost:8081/oauth/callback';

// Store active OAuth flows (keyed by toolkitSlug to prevent concurrent flows for the same toolkit)
const activeFlows = new Map<string, {
    toolkitSlug: string;
    connectedAccountId: string;
    authConfigId: string;
    server: import('../auth/loopback-server.js').LoopbackHandle;
    timeout: NodeJS.Timeout;
}>();

function emitComposioEvent(event: { toolkitSlug: string; success: boolean; error?: string }): void {
    composioConnectBus.publish(event);
}

/**
 * Check if Composio is configured with an API key
 */
export async function isConfigured(): Promise<{ configured: boolean }> {
    return { configured: await composioClient.isConfigured() };
}

/**
 * Set the Composio API key
 */
export function setApiKey(apiKey: string): { success: boolean; error?: string } {
    try {
        composioClient.setApiKey(apiKey);
        invalidateCopilotInstructionsCache();
        return { success: true };
    } catch (error) {
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Failed to set API key',
        };
    }
}

/**
 * Initiate OAuth connection for a toolkit
 */
export async function initiateConnection(toolkitSlug: string): Promise<{
    success: boolean;
    redirectUrl?: string;
    connectedAccountId?: string;
    error?: string;
}> {
    try {
        console.log(`[Composio] Initiating connection for ${toolkitSlug}...`);

        // Check if already connected
        if (composioAccountsRepo.isConnected(toolkitSlug)) {
            return { success: true };
        }

        // Get toolkit to check auth schemes
        const toolkit = await composioClient.getToolkit(toolkitSlug);

        // Check for managed OAuth2
        if (!toolkit.composio_managed_auth_schemes?.includes('OAUTH2')) {
            return {
                success: false,
                error: `Toolkit ${toolkitSlug} does not support managed OAuth2`,
            };
        }

        // Find or create managed OAuth2 auth config
        const authConfigs = await composioClient.listAuthConfigs(toolkitSlug, null, true);
        let authConfigId: string;

        const managedOauth2 = authConfigs.items.find(
            cfg => cfg.auth_scheme === 'OAUTH2' && cfg.is_composio_managed
        );

        if (managedOauth2) {
            authConfigId = managedOauth2.id;
        } else {
            // Create new managed auth config
            const created = await composioClient.createAuthConfig({
                toolkit: { slug: toolkitSlug },
                auth_config: {
                    type: 'use_composio_managed_auth',
                    name: `rowboat-${toolkitSlug}`,
                },
            });
            authConfigId = created.auth_config.id;
        }

        // 2026-11-11: Composio-managed OAuth must use the hosted consent link.
        const response = await composioClient.linkConnectedAccount({
            auth_config_id: authConfigId,
            user_id: 'rowboat-user',
            callback_url: REDIRECT_URI,
        });
        const connectedAccountId = response.connected_account_id;
        const redirectUrl = response.redirect_url;

        // Abort any existing flow for this toolkit before starting a new one
        const existingFlow = activeFlows.get(toolkitSlug);
        if (existingFlow) {
            console.log(`[Composio] Aborting existing flow for ${toolkitSlug}`);
            clearTimeout(existingFlow.timeout);
            existingFlow.server.close();
            activeFlows.delete(toolkitSlug);
        }

        // Save initial account state
        const account: LocalConnectedAccount = {
            id: connectedAccountId,
            authConfigId,
            status: 'INITIATED',
            toolkitSlug,
            createdAt: new Date().toISOString(),
            lastUpdatedAt: new Date().toISOString(),
        };
        composioAccountsRepo.saveAccount(account);

        // Set up callback server
        const timeoutRef: { current: NodeJS.Timeout | null } = { current: null };
        let callbackHandled = false;
        const pollRef: { current: NodeJS.Timeout | null } = { current: null };
        const settle = async () => {
            // Guard against duplicate callbacks (browser may send multiple requests)
            if (callbackHandled) return;
            callbackHandled = true;
            if (pollRef.current) clearInterval(pollRef.current);
            // OAuth callback received - sync the account status
            try {
                const accountStatus = await composioClient.getConnectedAccount(connectedAccountId);
                composioAccountsRepo.updateAccountStatus(toolkitSlug, accountStatus.status);

                if (accountStatus.status === 'ACTIVE') {
                    // Invalidate instructions cache so the copilot knows about the new connection
                    invalidateCopilotInstructionsCache();
                    emitComposioEvent({ toolkitSlug, success: true });
                    if (toolkitSlug === 'gmail') {
                        triggerGmailSync();
                    }
                    if (toolkitSlug === 'googlecalendar') {
                        triggerCalendarSync();
                    }
                    // DJAZZI(03/12/2026): Outlook through Composio is the mailbox and calendar (composio/djazzi-outlook-proxy.ts).
                    if (toolkitSlug === 'outlook') {
                        triggerOutlookSync();
                        triggerOutlookCalendarSync();
                    }
                } else {
                    emitComposioEvent({
                        toolkitSlug,
                        success: false,
                        error: `Connection status: ${accountStatus.status}`,
                    });
                }
            } catch (error) {
                console.error('[Composio] Failed to sync account status:', error);
                emitComposioEvent({
                    toolkitSlug,
                    success: false,
                    error: error instanceof Error ? error.message : 'Unknown error',
                });
            } finally {
                activeFlows.delete(toolkitSlug);
                server.close();
                if (timeoutRef.current) clearTimeout(timeoutRef.current);
            }
        };
        const server = await openLoopback(8081, settle);

        // DJAZZI(28/11/2026): the browser may not come back to this machine's
        // loopback (the app runs on the account's online instance, the person
        // signs in on their phone or computer). Composio is asked meanwhile:
        // the flow ends as soon as the connection is no longer pending.
        pollRef.current = setInterval(() => {
            if (callbackHandled || activeFlows.get(toolkitSlug)?.connectedAccountId !== connectedAccountId) {
                if (pollRef.current) clearInterval(pollRef.current);
                return;
            }
            void composioClient.getConnectedAccount(connectedAccountId).then((current) => {
                if (current.status !== 'INITIATED' && current.status !== 'INITIALIZING') void settle();
            }).catch(() => { /* asked again at the next tick */ });
        }, 3000);

        // Timeout for abandoned flows (5 minutes)
        const cleanupTimeout = setTimeout(() => {
            if (activeFlows.has(toolkitSlug)) {
                console.log(`[Composio] Cleaning up abandoned flow for ${toolkitSlug}`);
                if (pollRef.current) clearInterval(pollRef.current);
                activeFlows.delete(toolkitSlug);
                server.close();
                emitComposioEvent({
                    toolkitSlug,
                    success: false,
                    error: 'OAuth flow timed out',
                });
            }
        }, 5 * 60 * 1000);
        timeoutRef.current = cleanupTimeout;

        // Store flow state (keyed by toolkit to prevent concurrent flows)
        activeFlows.set(toolkitSlug, {
            toolkitSlug,
            connectedAccountId,
            authConfigId,
            server,
            timeout: cleanupTimeout,
        });

        // DJAZZI(29/11/2026): no browser is opened from here. The app lists the
        // browsers installed and the person picks one (renderer
        // lib/connect-link-help.tsx): an ad blocker in the default one may cut
        // Composio's consent page (docs/djazzi/DIVERGENCES.md).

        return {
            success: true,
            redirectUrl,
            connectedAccountId,
        };
    } catch (error) {
        console.error('[Composio] Connection initiation failed:', error);
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error',
        };
    }
}

/**
 * Get connection status for a toolkit
 */
export async function getConnectionStatus(toolkitSlug: string): Promise<{
    isConnected: boolean;
    status?: string;
}> {
    const account = composioAccountsRepo.getAccount(toolkitSlug);
    if (!account) {
        return { isConnected: false };
    }
    return {
        isConnected: account.status === 'ACTIVE',
        status: account.status,
    };
}

/**
 * Sync connection status with Composio API
 */
export async function syncConnection(
    toolkitSlug: string,
    connectedAccountId: string
): Promise<{ status: string }> {
    try {
        const accountStatus = await composioClient.getConnectedAccount(connectedAccountId);
        composioAccountsRepo.updateAccountStatus(toolkitSlug, accountStatus.status);
        return { status: accountStatus.status };
    } catch (error) {
        console.error('[Composio] Failed to sync connection:', error);
        return { status: 'FAILED' };
    }
}

/**
 * Disconnect a toolkit
 */
export async function disconnect(toolkitSlug: string): Promise<{ success: boolean }> {
    try {
        const account = composioAccountsRepo.getAccount(toolkitSlug);
        if (account) {
            await composioClient.deleteConnectedAccount(account.id);
        }
    } catch (error) {
        console.error('[Composio] Disconnect failed:', error);
    } finally {
        // Always clean up local state, even if the API call fails
        composioAccountsRepo.deleteAccount(toolkitSlug);
        invalidateCopilotInstructionsCache();
    }
    return { success: true };
}

/**
 * List connected toolkits
 */
export function listConnected(): { toolkits: string[] } {
    return { toolkits: composioAccountsRepo.getConnectedToolkits() };
}

/**
 * List available Composio toolkits — filtered to curated list only.
 * Return type matches the ZToolkit schema from core/composio/types.ts.
 */
export async function listToolkits() {
    // Paginate through all API pages to collect every curated toolkit
    const allItems: Toolkit[] = [];
    let cursor: string | null = null;
    const maxPages = 10; // safety limit
    for (let page = 0; page < maxPages; page++) {
        const result = await composioClient.listToolkits(cursor);
        allItems.push(...result.items);
        cursor = result.next_cursor;
        if (!cursor) break;
    }
    const filtered = allItems.filter(item => CURATED_TOOLKIT_SLUGS.has(item.slug));
    return {
        items: filtered,
        nextCursor: null as string | null,
        totalItems: filtered.length,
    };
}

/**
 * Execute a Composio tool by slug on behalf of a Mini App. The toolkit must be
 * connected (ACTIVE). Mirrors the agent's composio-execute-tool builtin.
 */
export async function executeTool(
    toolkitSlug: string,
    toolSlug: string,
    args?: Record<string, unknown>,
): Promise<{ successful: boolean; data?: unknown; error?: string }> {
    const account = composioAccountsRepo.getAccount(toolkitSlug);
    if (!account || account.status !== 'ACTIVE') {
        return { successful: false, error: `Toolkit "${toolkitSlug}" is not connected.` };
    }
    try {
        const result = await composioClient.executeAction(toolSlug, {
            connected_account_id: account.id,
            user_id: 'rowboat-user',
            version: 'latest',
            arguments: args ?? {},
        });
        return { successful: result.successful, data: result.data, error: result.error ?? undefined };
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error(`[Composio] Mini App tool execution failed for ${toolSlug}:`, message);
        return { successful: false, error: `Failed to execute ${toolSlug}: ${message}` };
    }
}

/**
 * Search Composio tools within a toolkit so a Mini App can discover the right
 * tool slug + input schema at runtime (how generated apps will wire actions).
 */
export async function searchToolsInToolkit(
    toolkitSlug: string,
    query: string,
): Promise<{ tools: Array<{ slug: string; name: string; description?: string }>; error?: string }> {
    try {
        const { items } = await composioClient.searchTools(query, [toolkitSlug]);
        return {
            tools: items.map((t) => ({ slug: t.slug, name: t.name, description: t.description })),
        };
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return { tools: [], error: message };
    }
}
