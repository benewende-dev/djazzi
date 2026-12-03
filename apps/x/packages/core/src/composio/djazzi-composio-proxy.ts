import { z } from 'zod';
import { composioApiCall } from './client.js';
import { composioAccountsRepo } from './repo.js';

// DJAZZI(03/12/2026): one request to a provider's API, signed by Composio with
// the account connected there (`POST /tools/execute/proxy`, which the control
// plane lets through for the account's own connections). Gmail and Google
// Calendar (djazzi-google-proxy.ts) and Outlook (djazzi-outlook-proxy.ts) use
// it while Djazzi has no sign-in of its own with Google or Microsoft.

export interface ProxyAnswer {
    status: number;
    data: unknown;
    headers: Record<string, string>;
}

const ZProxyResponse = z.object({
    data: z.unknown().optional(),
    status: z.number(),
    headers: z.record(z.string(), z.unknown()).optional(),
}).passthrough();

/** The connected account of a toolkit, when it is ACTIVE. */
export function activeComposioAccount(slug: string): { id: string } | null {
    const account = composioAccountsRepo.getAccount(slug);
    return account && account.status === 'ACTIVE' ? { id: account.id } : null;
}

/**
 * Sends the request through Composio. A refusal from Composio itself
 * (connection expired, quota…) comes back as a 502, so callers treat it like
 * any failed call of the provider, never as a crash.
 */
export async function composioProxy(req: {
    accountId: string;
    url: string;
    method: string;
    body?: unknown;
    headers?: Record<string, string>;
}): Promise<ProxyAnswer> {
    const parameters = Object.entries(req.headers ?? {}).map(([name, value]) => ({ name, value, type: 'header' as const }));
    try {
        const res = await composioApiCall(ZProxyResponse, '/tools/execute/proxy', {}, {
            method: 'POST',
            body: JSON.stringify({
                connected_account_id: req.accountId,
                user_id: 'rowboat-user',
                endpoint: req.url,
                method: req.method.toUpperCase(),
                ...(req.body !== undefined ? { body: req.body } : {}),
                ...(parameters.length > 0 ? { parameters } : {}),
            }),
        });
        const headers: Record<string, string> = {};
        for (const [key, value] of Object.entries(res.headers ?? {})) {
            if (value !== undefined && value !== null) headers[key.toLowerCase()] = String(value);
        }
        return { status: res.status, data: res.data ?? null, headers };
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return { status: 502, data: { error: { message } }, headers: {} };
    }
}
