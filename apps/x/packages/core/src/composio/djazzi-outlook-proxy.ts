import { activeComposioAccount, composioProxy } from './djazzi-composio-proxy.js';

// DJAZZI(03/12/2026): Outlook connected through Composio serves as the
// mailbox and the calendar until Djazzi has Microsoft sign-in of its own (the
// founder's call). The Outlook code calls Microsoft Graph through
// `OutlookClientFactory.graphFetch` only; with no Microsoft token of its own,
// the factory hands out the marker below as its token and sends each request
// here, answered as a `Response` so the rest of graphFetch (429, 401, JSON)
// stays as it is (docs/djazzi/DIVERGENCES.md).

/** Stands for the token while Outlook goes through Composio; never sent anywhere. */
export const COMPOSIO_OUTLOOK_TOKEN = 'composio-outlook';

/** What Composio's managed Outlook app is granted, as the core names it. */
const SCOPES = [
    'https://graph.microsoft.com/Mail.ReadWrite',
    'https://graph.microsoft.com/Mail.Send',
    'https://graph.microsoft.com/Calendars.Read',
];

/** The Graph scopes Composio's Outlook connection gives, empty when it is not connected. */
export function composioOutlookScopes(): string[] {
    return activeComposioAccount('outlook') ? [...SCOPES] : [];
}

/** Microsoft Graph through Composio, with fetch's shape. */
export async function composioGraphFetch(url: string, init: RequestInit = {}): Promise<Response> {
    const account = activeComposioAccount('outlook');
    if (!account) return Response.json({ error: { message: 'Outlook is not connected through Composio.' } }, { status: 401 });

    // Composio signs the request: only the headers Graph reads are passed on.
    const headers: Record<string, string> = {};
    new Headers(init.headers).forEach((value, key) => {
        if (key !== 'authorization' && key !== 'content-type') headers[key] = value;
    });
    let body: unknown;
    if (typeof init.body === 'string') {
        try { body = JSON.parse(init.body); } catch { body = init.body; }
    }

    const res = await composioProxy({ accountId: account.id, url, method: init.method ?? 'GET', body, headers });
    // A status a Response cannot carry is a failed call, like any other.
    const status = res.status >= 200 && res.status <= 599 ? res.status : 502;
    const outHeaders = new Headers();
    if (res.headers['retry-after']) outHeaders.set('Retry-After', res.headers['retry-after']);
    // These carry no body (a send, a deletion…).
    if ([202, 204, 205, 304].includes(status) || res.data === null || res.data === '') {
        return new Response(null, { status, headers: outHeaders });
    }
    if (typeof res.data === 'string') {
        outHeaders.set('Content-Type', 'text/plain');
        return new Response(res.data, { status, headers: outHeaders });
    }
    outHeaders.set('Content-Type', 'application/json');
    return new Response(JSON.stringify(res.data), { status, headers: outHeaders });
}
