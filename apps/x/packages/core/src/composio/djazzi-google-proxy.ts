import { OAuth2Client } from 'google-auth-library';
import { activeComposioAccount as activeAccount, composioProxy } from './djazzi-composio-proxy.js';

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

/** An error shaped like gaxios': the Gmail code reads `response.status`, `code` and `response.data.error`. */
function apiError(status: number, data: unknown, config: unknown, headers: Record<string, unknown> = {}): Error {
    const message = (data as { error?: { message?: unknown } } | null)?.error?.message;
    const error = new Error(typeof message === 'string' ? message : `Google API answered ${status} (through Composio)`);
    return Object.assign(error, { status, code: status, config, response: { status, data, headers, config } });
}

/** The part of googleapis' request options this client reads. */
interface RequestOptions {
    url?: string | URL;
    method?: string;
    params?: Record<string, unknown>;
    data?: unknown;
    retryConfig?: {
        currentRetryAttempt?: number;
        shouldRetry?: (err: never) => boolean | Promise<boolean>;
        retryBackoff?: (err: never, delayMs: number) => Promise<void>;
    };
}

/**
 * The caller's own retry hooks, as gaxios runs them (gaxios retry.ts). The
 * Gmail client puts its rate-limit handling there (GoogleClientFactory
 * .gmailClient): one short retry, then the cooldown the sync loops wait out.
 * Without this, a 429 through Composio never arms that cooldown and the sync
 * asks Gmail again every 30 s, which keeps Gmail's lockout running (08/12/2026).
 * Only callers that give a `shouldRetry` are retried; the rest fail at once.
 */
async function shouldRetry(opts: RequestOptions, error: Error): Promise<boolean> {
    const config = opts.retryConfig;
    if (!config?.shouldRetry) return false;
    config.currentRetryAttempt ??= 0;
    if (!(await config.shouldRetry(error as never))) return false;
    config.currentRetryAttempt += 1;
    await config.retryBackoff?.(error as never, 0);
    return true;
}

export class ComposioGoogleAuth extends OAuth2Client {
    // One implementation for both upstream overloads (promise, or callback).
    /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
    override request(opts: any, callback?: (err: any, res?: any) => void): any {
        const done = this.viaComposio(opts);
        if (!callback) return done;
        done.then((res) => callback(null, res), (err: Error) => callback(err));
    }

    private async viaComposio(opts: RequestOptions): Promise<unknown> {
        const url = absoluteUrl(opts.url ?? '', opts.params);
        const slug = toolkitFor(url);
        const account = slug ? activeAccount(slug) : null;
        if (!account) {
            throw apiError(403, { error: { message: 'This Google service is not connected through Composio.' } }, opts);
        }
        const res = await composioProxy({ accountId: account.id, url, method: opts.method ?? 'GET', body: opts.data });
        const headers = res.headers;
        if (res.status < 200 || (res.status >= 300 && res.status !== 304)) {
            const error = apiError(res.status, res.data, opts, headers);
            if (await shouldRetry(opts, error)) return this.viaComposio(opts);
            throw error;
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
