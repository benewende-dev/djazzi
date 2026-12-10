import { beforeEach, describe, expect, it, vi } from "vitest";
import { google } from "googleapis";

// Gmail through Composio's proxy (03/12/2026): the googleapis client is the
// one the whole Gmail code uses; only the auth differs.

const h = vi.hoisted(() => ({
    accounts: {} as Record<string, { id: string; status: string }>,
    calls: [] as Array<{ path: string; body: Record<string, unknown> }>,
    answer: { data: {}, status: 200, headers: {} } as unknown,
    fail: null as Error | null,
}));

vi.mock("./repo.js", () => ({
    composioAccountsRepo: { getAccount: (slug: string) => h.accounts[slug] ?? null },
}));
vi.mock("./client.js", () => ({
    composioApiCall: async (_schema: unknown, path: string, _params: unknown, init: RequestInit) => {
        h.calls.push({ path, body: JSON.parse(String(init.body)) });
        if (h.fail) throw h.fail;
        return h.answer;
    },
}));

const { composioGoogleAuth, composioGoogleScopes, absoluteUrl, toolkitFor } = await import("./djazzi-google-proxy.js");

beforeEach(() => {
    h.accounts = {};
    h.calls = [];
    h.answer = { data: {}, status: 200, headers: {} };
    h.fail = null;
});

describe("which Google services Composio serves", () => {
    it("serves nothing and gives no client when nothing is connected", () => {
        expect(composioGoogleAuth()).toBeNull();
        expect(composioGoogleScopes()).toEqual([]);
    });

    it("ignores a connection still pending", () => {
        h.accounts.gmail = { id: "ca_1", status: "INITIATED" };
        expect(composioGoogleAuth()).toBeNull();
    });

    it("gives Gmail's scope once Gmail is connected, and Calendar's once Calendar is", () => {
        h.accounts.gmail = { id: "ca_1", status: "ACTIVE" };
        expect(composioGoogleScopes()).toEqual(["https://www.googleapis.com/auth/gmail.modify"]);
        h.accounts.googlecalendar = { id: "ca_2", status: "ACTIVE" };
        expect(composioGoogleScopes()).toContain("https://www.googleapis.com/auth/calendar.events.readonly");
    });

    it("knows Gmail and Calendar URLs and no other", () => {
        expect(toolkitFor("https://gmail.googleapis.com/gmail/v1/users/me/threads")).toBe("gmail");
        expect(toolkitFor("https://www.googleapis.com/calendar/v3/calendars/primary/events")).toBe("googlecalendar");
        expect(toolkitFor("https://www.googleapis.com/drive/v3/files")).toBeNull();
    });

    it("keeps array query values as repeated keys", () => {
        const url = absoluteUrl("https://gmail.googleapis.com/gmail/v1/users/me/messages/1", { format: "metadata", metadataHeaders: ["From", "To"] });
        expect(new URL(url).searchParams.getAll("metadataHeaders")).toEqual(["From", "To"]);
    });
});

describe("a Gmail call through Composio", () => {
    beforeEach(() => {
        h.accounts.gmail = { id: "ca_1", status: "ACTIVE" };
    });

    it("sends the request to the proxy with the connected account, and returns Gmail's answer", async () => {
        h.answer = { data: { emailAddress: "me@example.com" }, status: 200, headers: {} };
        const gmail = google.gmail({ version: "v1", auth: composioGoogleAuth()! });
        const res = await gmail.users.getProfile({ userId: "me" });
        expect(res.data.emailAddress).toBe("me@example.com");
        expect(h.calls[0]!.path).toBe("/tools/execute/proxy");
        expect(h.calls[0]!.body).toMatchObject({ connected_account_id: "ca_1", method: "GET" });
        expect(String(h.calls[0]!.body.endpoint)).toMatch(/\/gmail\/v1\/users\/me\/profile$/);
    });

    it("passes a POST body through", async () => {
        const gmail = google.gmail({ version: "v1", auth: composioGoogleAuth()! });
        await gmail.users.threads.modify({ userId: "me", id: "t1", requestBody: { removeLabelIds: ["INBOX"] } });
        expect(h.calls[0]!.body).toMatchObject({ method: "POST", body: { removeLabelIds: ["INBOX"] } });
    });

    it("throws Gmail's status the way the sync reads it", async () => {
        h.answer = { data: { error: { message: "Not Found", errors: [{ reason: "notFound" }] } }, status: 404, headers: {} };
        const gmail = google.gmail({ version: "v1", auth: composioGoogleAuth()! });
        const err = await gmail.users.threads.get({ userId: "me", id: "gone" }).catch((e) => e);
        expect(err.response.status).toBe(404);
        expect(err.code).toBe(404);
        expect(err.message).toBe("Not Found");
    });

    it("turns a refusal from Composio into a 502, never a crash", async () => {
        h.fail = new Error("Composio API error: 401 Unauthorized");
        const gmail = google.gmail({ version: "v1", auth: composioGoogleAuth()! });
        const err = await gmail.users.getProfile({ userId: "me" }).catch((e) => e);
        expect(err.response.status).toBe(502);
    });

    it("runs the caller's retry hooks on an error, once, as gaxios does", async () => {
        h.answer = { data: { error: { message: "Backend Error" } }, status: 503, headers: {} };
        const seen: number[] = [];
        const gmail = google.gmail({
            version: "v1",
            auth: composioGoogleAuth()!,
            retryConfig: {
                retry: 1,
                shouldRetry: (err) => {
                    seen.push(err.config.retryConfig?.currentRetryAttempt ?? -1);
                    return (err.config.retryConfig?.currentRetryAttempt ?? 0) < 1;
                },
                retryBackoff: async () => {},
            },
        });
        const err = await gmail.users.getProfile({ userId: "me" }).catch((e) => e);
        expect(err.response.status).toBe(503);
        expect(seen).toEqual([0, 1]);
        expect(h.calls).toHaveLength(2);
    });

    it("leaves a call without retry hooks to fail at once", async () => {
        h.answer = { data: { error: { message: "Backend Error" } }, status: 503, headers: {} };
        const gmail = google.gmail({ version: "v1", auth: composioGoogleAuth()! });
        await gmail.users.getProfile({ userId: "me" }).catch(() => null);
        expect(h.calls).toHaveLength(1);
    });

    it("arms Gmail's cooldown on a rate limit, so the sync stops asking every 30 s (08/12/2026)", async () => {
        const { GoogleClientFactory } = await import("../knowledge/google-client-factory.js");
        const { gmailRateLimitCooldownMs, resetGmailRateLimitForTests } = await import("../knowledge/gmail-rate-limit.js");
        resetGmailRateLimitForTests();
        const until = new Date(Date.now() + 15 * 60_000).toISOString();
        h.answer = {
            data: { error: { code: 429, message: `User-rate limit exceeded.  Retry after ${until}`, errors: [{ reason: "rateLimitExceeded" }] } },
            status: 429,
            headers: {},
        };
        const gmail = GoogleClientFactory.gmailClient(composioGoogleAuth()!);
        const err = await gmail.users.threads.list({ userId: "me" }).catch((e) => e);
        expect(err.response.status).toBe(429);
        // Gmail's deadline is 15 min away: no in-request retry, straight to the cooldown.
        expect(h.calls).toHaveLength(1);
        expect(gmailRateLimitCooldownMs()).toBeGreaterThan(14 * 60_000);
        resetGmailRateLimitForTests();
    });

    it("refuses Calendar while only Gmail is connected", async () => {
        const calendar = google.calendar({ version: "v3", auth: composioGoogleAuth()! });
        const err = await calendar.events.list({ calendarId: "primary" }).catch((e) => e);
        expect(err.response.status).toBe(403);
        expect(h.calls).toHaveLength(0);
    });
});
