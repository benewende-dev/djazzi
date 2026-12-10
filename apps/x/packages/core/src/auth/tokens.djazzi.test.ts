import { beforeEach, describe, expect, it, vi } from "vitest";

// A refresh token the login desk no longer knows (09/12/2026): the session is
// marked expired once, and nothing asks the desk again until a sign-in.

type Record_ = { tokens?: Record<string, unknown> | null; error?: string | null; spacesOnly?: boolean };
let record: Record_;
const refreshTokens = vi.fn();

vi.mock("../di/container.js", () => ({
    default: {
        resolve: (name: string) => name === "oauthRepo"
            ? {
                read: async () => ({ ...record }),
                upsert: async (_p: string, patch: Record_) => { record = { ...record, ...patch }; },
            }
            : { getClientRegistration: async () => ({ client_id: "desk" }) },
    },
}));
vi.mock("./providers.js", () => ({
    getProviderConfig: async () => ({ discovery: { mode: "issuer", issuer: "https://desk.test" } }),
}));
vi.mock("./oauth-client.js", () => ({
    discoverConfiguration: async () => ({}),
    refreshTokens: (...args: unknown[]) => refreshTokens(...args),
    isTokenExpired: () => true,
}));

const expired = { access_token: "old", refresh_token: "r1", expires_at: 0 };
const invalidGrant = Object.assign(new Error("server responded with an error in the response body"), {
    error: "invalid_grant",
    cause: { error: "invalid_grant", error_description: "session not found" },
});

beforeEach(() => {
    vi.resetModules();
    refreshTokens.mockReset();
    record = { tokens: { ...expired } };
});

describe("a dead account session", () => {
    it("is marked expired, then refused without asking the login desk again", async () => {
        refreshTokens.mockRejectedValue(invalidGrant);
        const { getAccessToken, getSessionAccessToken, readSession } = await import("./tokens.js");
        await expect(getAccessToken()).rejects.toThrow("Your session has expired. Sign in again.");
        expect(record.error).toBe("Your session has expired. Sign in again.");
        expect(await readSession()).toMatchObject({ error: "Your session has expired. Sign in again." });

        await expect(getAccessToken()).rejects.toThrow("Your session has expired");
        await expect(getSessionAccessToken()).rejects.toThrow("Your session has expired");
        expect(refreshTokens).toHaveBeenCalledTimes(1);
    });

    it("is not marked when another process rotated the refresh token meanwhile", async () => {
        refreshTokens.mockImplementation(async () => {
            record = { tokens: { access_token: "new", refresh_token: "r2", expires_at: 9e12 } };
            throw invalidGrant;
        });
        const { getAccessToken } = await import("./tokens.js");
        expect(await getAccessToken()).toBe("new");
        expect(record.error).toBeUndefined();
    });

    it("keeps other refresh failures as they were (offline is not expired)", async () => {
        refreshTokens.mockRejectedValue(new Error("fetch failed"));
        const { getAccessToken } = await import("./tokens.js");
        await expect(getAccessToken()).rejects.toThrow("fetch failed");
        expect(record.error).toBeUndefined();
    });

    it("clears a stale mark on a successful refresh", async () => {
        record = { tokens: { ...expired }, error: null };
        refreshTokens.mockResolvedValue({ access_token: "fresh", refresh_token: "r2", expires_at: 9e12 });
        const { getAccessToken } = await import("./tokens.js");
        expect(await getAccessToken()).toBe("fresh");
        expect(record.error).toBeNull();
    });
});
