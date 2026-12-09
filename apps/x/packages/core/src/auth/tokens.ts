import container from '../di/container.js';
import { IOAuthRepo, isAppSignIn, rowboatSession } from './repo.js';
import { IClientRegistrationRepo } from './client-repo.js';
import { getProviderConfig } from './providers.js';
import * as oauthClient from './oauth-client.js';
import { exchangeForSpaces } from './spaces-exchange.js';
import { OAuthTokens } from './types.js';

// The Rowboat session, and its two uses (2026-09-14). The `rowboat` provider
// entry holds ONE set of tokens from the deployment's login desk (Supabase
// Auth). Those tokens are both the app's account (gateway models, billing,
// connectors) and the identity every managed Spaces org trusts — the same
// issuer, the same subject. Two getters keep the uses apart:
//
//   getAccessToken()         the APP's view — refuses a spaces-only session,
//                            so no app feature ever rides a session the
//                            person opened just to join a space.
//   getSessionAccessToken()  the IDENTITY — any healthy session, flag or not.
//                            Spaces calls this; nothing else should.
//
// Refresh is shared and single-flight: rotating refresh tokens mean two
// parallel refreshes would kill each other's result.

let refreshInFlight: Promise<OAuthTokens> | null = null;

async function performRefresh(tokens: OAuthTokens): Promise<OAuthTokens> {
    console.log("Refreshing rowboat access token");
    if (!tokens.refresh_token) {
        throw new Error('Rowboat token expired and no refresh token available. Please sign in again.');
    }

    const providerConfig = await getProviderConfig('rowboat');
    if (providerConfig.discovery.mode !== 'issuer') {
        throw new Error('Rowboat provider requires issuer discovery mode');
    }

    const clientRepo = container.resolve<IClientRegistrationRepo>('clientRegistrationRepo');
    const registration = await clientRepo.getClientRegistration('rowboat');
    if (!registration) {
        throw new Error('Rowboat client not registered. Please sign in again.');
    }

    const config = await oauthClient.discoverConfiguration(
        providerConfig.discovery.issuer,
        registration.client_id,
    );

    const oauthRepo = container.resolve<IOAuthRepo>('oauthRepo');
    let refreshed: OAuthTokens;
    try {
        refreshed = await oauthClient.refreshTokens(
            config,
            tokens.refresh_token,
            tokens.scopes,
        );
    } catch (err) {
        if (!isInvalidGrant(err)) throw err;
        // DJAZZI(09/12/2026): another process may have rotated the refresh
        // token meanwhile (the record then holds a newer one): that is not a
        // dead session.
        const latest = (await oauthRepo.read('rowboat')).tokens;
        if (latest?.refresh_token && latest.refresh_token !== tokens.refresh_token) return latest;
        // The login desk no longer knows this session (revoked, or signed
        // out elsewhere). Mark it: every caller then stops at once instead of
        // asking again every few seconds, and the sidebar, settings and
        // Spaces show "Sign in again" (auth/repo.ts `error`). A sign-in
        // clears the mark (oauth-flows.ts).
        await oauthRepo.upsert('rowboat', { error: SESSION_EXPIRED });
        throw new Error(SESSION_EXPIRED);
    }

    await oauthRepo.upsert('rowboat', { tokens: refreshed, error: null });

    return refreshed;
}

const SESSION_EXPIRED = 'Your session has expired. Sign in again.';

/** The token endpoint refused the refresh token itself (RFC 6749 §5.2). */
function isInvalidGrant(err: unknown): boolean {
    const e = err as { error?: unknown; cause?: { error?: unknown } } | null;
    return e?.error === 'invalid_grant' || e?.cause?.error === 'invalid_grant';
}

async function sessionToken(tokens: OAuthTokens, opts?: { forceRefresh?: boolean }): Promise<string> {
    if (!opts?.forceRefresh && !oauthClient.isTokenExpired(tokens)) {
        return tokens.access_token;
    }

    if (!refreshInFlight) {
        refreshInFlight = performRefresh(tokens).finally(() => {
            refreshInFlight = null;
        });
    }
    const refreshed = await refreshInFlight;
    return refreshed.access_token;
}

/** The app's account token. Throws when signed out — including a spaces-only session. */
export async function getAccessToken(): Promise<string> {
    const oauthRepo = container.resolve<IOAuthRepo>('oauthRepo');
    const connection = await oauthRepo.read('rowboat');
    const session = rowboatSession(connection);
    if (!session || !isAppSignIn(connection)) {
        throw new Error('Not signed into Rowboat');
    }
    if (session.error) throw new Error(session.error);
    return sessionToken(session.tokens);
}

/**
 * The identity token for Spaces: any session, spaces-only or not. `forceRefresh`
 * is the 401 path — the token we just used was rejected, get a new one.
 */
export async function getSessionAccessToken(opts?: { forceRefresh?: boolean }): Promise<string> {
    const oauthRepo = container.resolve<IOAuthRepo>('oauthRepo');
    const session = rowboatSession(await oauthRepo.read('rowboat'));
    if (!session) {
        throw new Error('Sign in with your Rowboat account to use Spaces');
    }
    if (session.error) throw new Error(session.error);
    // A cloud instance trades its never-expiring session for a Spaces token.
    const exchange = process.env.DJAZZI_SPACES_TOKEN_URL;
    if (exchange) return exchangeForSpaces(exchange, await sessionToken(session.tokens), opts);
    return sessionToken(session.tokens, opts);
}

export interface SessionState {
    /** The session is the app's sign-in (auth/repo.ts isAppSignIn), not spaces-only. */
    appSignedIn: boolean;
    /** Set when the last refresh failed: the session needs a re-login. */
    error?: string;
}

/** Does a Rowboat session exist at all, and in which use? Null = signed out everywhere. */
export async function readSession(): Promise<SessionState | null> {
    const oauthRepo = container.resolve<IOAuthRepo>('oauthRepo');
    const connection = await oauthRepo.read('rowboat');
    const session = rowboatSession(connection);
    if (!session) return null;
    return { appSignedIn: isAppSignIn(connection), ...(session.error ? { error: session.error } : {}) };
}
