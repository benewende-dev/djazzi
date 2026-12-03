import { OAuth2Client } from 'google-auth-library';
import { z } from 'zod';
import { composioApiCall } from './client.js';
import { composioAccountsRepo } from './repo.js';

// DJAZZI(03/12/2026): Gmail (and Google Calendar) connected through Composio
// serve as the mailbox until Djazzi has Google sign-in of its own (the
// founder's call). The whole Gmail code (sync, send, drafts, archive) talks to
// googleapis with an OAuth2Client; this one keeps no token and sends each
// request through Composio's proxy (`POST /tools/execute/proxy`), which signs
// it with the connected account. googleapis hands every request to
// `auth.request()` (googleapis-common apirequest.js), so nothing else changes.
// The hooks are in knowledge/google-client-factory.ts and
// knowledge/email/active-provider.ts (docs/djazzi/DIVERGENCES.md).

type Toolkit = 'gmail' | 'googlecalendar';

/** What Composio's managed Gmail and Calendar apps are granted, as the core names it. */
const SCOPES: Record<Toolkit, string[]> = {
    gmail: ['https://www.googleapis.com/auth/gmail.modify'],
    googlecalendar: ['https://www.googleapis.com/auth/calendar.events.readonly'],
};

function activeAccount(slug: Toolkit): { id: string } | null {
    const account = composioAccountsRepo.getAccount(slug);
    return account && account.status === 'ACTIVE' ? { id: account.id } : null;
}

/** The toolkit a Google API URL belongs to; Drive, Docs and the rest have none. */
export function toolkitFor(url: string): Toolkit | null {
    const { hostname, pathname } = new URL(url);
    if (hostname === 'gmail.googleapis.com' || (hostname === 'www.googleapis.com' && pathname.startsWith('/gmail/'))) return 'gmail';
    if (hostname === 'www.googleapis.com' && pathname.startsWith('/calendar/')) return 'googlecalendar';
    return null;
}

/** The scopes Composio's connections give, empty when none is connected. */
export function composioGoogleScopes(): string[] {
    return (Object.keys(SCOPES) as Toolkit[]).flatMap((slug) => (activeAccount(slug) ? SCOPES[slug] : []));
}

/** The request's URL with its query, arrays as repeated keys (as gaxios sends them). */
export function absoluteUrl(url: string | URL, params?: Record<string, unknown>): string {
    const target = new URL(String(url));
    for (const [key, value] of Object.entries(params ?? {})) {
        if (value === undefined || value === null) continue;
        for (const item of Array.isArray(value) ? value : [value]) target.searchParams.append(key, String(item));
    }
    return target.toString();
}

const ZProxyResponse = z.object({
    data: z.unknown().optional(),
    status: z.number(),
    headers: z.record(z.string(), z.unknown()).optional(),
}).passthrough();

/** An error shaped like gaxios': the Gmail code reads `response.status`, `code` and `response.data.error`. */
function apiError(status: number, data: unknown, config: unknown, headers: Record<string, unknown> = {}): Error {
    const message = (data as { error?: { message?: unknown } } | null)?.error?.message;
    const error = new Error(typeof message === 'string' ? message : `Google API answered ${status} (through Composio)`);
    return Object.assign(error, { status, code: status, config, response: { status, data, headers, config } });
}

export class ComposioGoogleAuth extends OAuth2Client {
    // One implementation for both upstream overloads (promise, or callback).
    /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
    override request(opts: any, callback?: (err: any, res?: any) => void): any {
        const done = this.viaComposio(opts);
        if (!callback) return done;
        done.then((res) => callback(null, res), (err: Error) => callback(err));
    }

    private async viaComposio(opts: { url?: string | URL; method?: string; params?: Record<string, unknown>; data?: unknown }) {
        const url = absoluteUrl(opts.url ?? '', opts.params);
        const slug = toolkitFor(url);
        const account = slug ? activeAccount(slug) : null;
        if (!account) {
            throw apiError(403, { error: { message: 'This Google service is not connected through Composio.' } }, opts);
        }
        let res: z.infer<typeof ZProxyResponse>;
        try {
            res = await composioApiCall(ZProxyResponse, '/tools/execute/proxy', {}, {
                method: 'POST',
                body: JSON.stringify({
                    connected_account_id: account.id,
                    user_id: 'rowboat-user',
                    endpoint: url,
                    method: (opts.method ?? 'GET').toUpperCase(),
                    ...(opts.data !== undefined ? { body: opts.data } : {}),
                }),
            });
        } catch (error) {
            // Composio itself refused (connection expired, quota…): a 502 the
            // sync treats like any failed call, never a crash.
            const message = error instanceof Error ? error.message : String(error);
            throw apiError(502, { error: { message } }, opts);
        }
        const headers = res.headers ?? {};
        if (res.status < 200 || (res.status >= 300 && res.status !== 304)) {
            throw apiError(res.status, res.data, opts, headers);
        }
        return { data: res.data, status: res.status, statusText: '', headers, config: opts, request: { responseURL: url } };
    }
}

let shared: ComposioGoogleAuth | null = null;

/** A Google client through Composio when Gmail or Calendar is connected there, else null. */
export function composioGoogleAuth(): OAuth2Client | null {
    if (!activeAccount('gmail') && !activeAccount('googlecalendar')) return null;
    shared ??= new ComposioGoogleAuth();
    return shared;
}
