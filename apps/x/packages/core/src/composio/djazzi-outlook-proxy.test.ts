import { beforeEach, describe, expect, it, vi } from "vitest";

// Outlook through Composio's proxy (03/12/2026): graphFetch keeps its own
// handling of statuses; the proxy only has to answer like fetch would.

const h = vi.hoisted(() => ({
    accounts: {} as Record<string, { id: string; status: string }>,
    calls: [] as Array<Record<string, unknown>>,
    answer: { data: {}, status: 200, headers: {} } as unknown,
    fail: null as Error | null,
}));

vi.mock("./repo.js", () => ({
    composioAccountsRepo: { getAccount: (slug: string) => h.accounts[slug] ?? null },
}));
vi.mock("./client.js", () => ({
    composioApiCall: async (_schema: unknown, _path: string, _params: unknown, init: RequestInit) => {
        h.calls.push(JSON.parse(String(init.body)));
        if (h.fail) throw h.fail;
        return h.answer;
    },
}));

const { composioGraphFetch, composioOutlookScopes } = await import("./djazzi-outlook-proxy.js");

beforeEach(() => {
    h.accounts = {};
    h.calls = [];
    h.answer = { data: {}, status: 200, headers: {} };
    h.fail = null;
});

describe("Outlook through Composio", () => {
    it("gives no scope until Outlook is connected", () => {
        expect(composioOutlookScopes()).toEqual([]);
        h.accounts.outlook = { id: "ca_o", status: "ACTIVE" };
        expect(composioOutlookScopes()).toContain("https://graph.microsoft.com/Mail.ReadWrite");
        expect(composioOutlookScopes()).toContain("https://graph.microsoft.com/Calendars.Read");
    });

    it("answers 401 without calling Composio when Outlook is not connected", async () => {
        const res = await composioGraphFetch("https://graph.microsoft.com/v1.0/me");
        expect(res.status).toBe(401);
        expect(h.calls).toHaveLength(0);
    });

    describe("once connected", () => {
        beforeEach(() => {
            h.accounts.outlook = { id: "ca_o", status: "ACTIVE" };
        });

        it("passes the method, the JSON body and Prefer, never the Authorization header", async () => {
            h.answer = { data: { id: "m1" }, status: 201, headers: {} };
            const res = await composioGraphFetch("https://graph.microsoft.com/v1.0/me/messages", {
                method: "POST",
                body: JSON.stringify({ subject: "Bonjour" }),
                headers: { Authorization: "Bearer composio-outlook", Prefer: 'IdType="ImmutableId"', "Content-Type": "application/json" },
            });
            expect(res.status).toBe(201);
            await expect(res.json()).resolves.toEqual({ id: "m1" });
            expect(h.calls[0]).toMatchObject({
                connected_account_id: "ca_o",
                endpoint: "https://graph.microsoft.com/v1.0/me/messages",
                method: "POST",
                body: { subject: "Bonjour" },
                parameters: [{ name: "prefer", value: 'IdType="ImmutableId"', type: "header" }],
            });
        });

        it("answers a send (202) and a deletion (204) with no body", async () => {
            h.answer = { data: "", status: 202, headers: {} };
            expect((await composioGraphFetch("https://graph.microsoft.com/v1.0/me/sendMail", { method: "POST" })).status).toBe(202);
            h.answer = { data: null, status: 204, headers: {} };
            const res = await composioGraphFetch("https://graph.microsoft.com/v1.0/me/messages/m1", { method: "DELETE" });
            expect(res.status).toBe(204);
        });

        it("keeps Graph's 429 and its Retry-After, so the cooldown still works", async () => {
            h.answer = { data: { error: { code: "TooManyRequests" } }, status: 429, headers: { "Retry-After": "7" } };
            const res = await composioGraphFetch("https://graph.microsoft.com/v1.0/me/messages");
            expect(res.status).toBe(429);
            expect(res.headers.get("Retry-After")).toBe("7");
        });

        it("turns a refusal from Composio into a 502", async () => {
            h.fail = new Error("Composio API error: 401 Unauthorized");
            const res = await composioGraphFetch("https://graph.microsoft.com/v1.0/me");
            expect(res.status).toBe(502);
        });
    });
});
