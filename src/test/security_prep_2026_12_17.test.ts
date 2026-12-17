import { describe, it, expect } from "bun:test";
import crypto from "node:crypto";
import { createOAuthServer, clientsFromEnv } from "../func/oauth";
import {
  createRealtime,
  defaultTopicJoinAllowed,
  isPrivateTopic,
} from "../types/realtime";
import { defaultRealtimeJoinAllowed } from "../func/realtime";
import {
  createMCPHandler,
  surfaceFromTables,
  mcpPrincipalCanWrite,
  type McpTable,
} from "../func/mcp";
import {
  createAuth,
  MemoryAuthStore,
  MemoryChallengeStore,
  MemoryRateLimitStore,
} from "../types/auth";
import { createMailer } from "../types/mail";
import { envMode, isProductionLike } from "../types/env_mode";
import { fleetWorkerEnv } from "../../core_runtime/scheduler";
import { createDoHHandler } from "../func/doh";
import { createWebFingerHandler } from "../func/webfinger";
import { rememberPeerAddress } from "../func/peer";

/*
 * Pre-1.1.0 security decision items (2026-12-17): OAuth consent,
 * realtime topic authorization, MCP write gating, passkey enrolment
 * session binding, refresh-token CAS, fleet env allowlist,
 * fail-closed NODE_ENV, DoH/WebFinger rate limits.
 */

const VERIFIER = "yatta-test-verifier-0123456789abcdefghijklmnop";
const challenge = crypto
  .createHash("sha256")
  .update(VERIFIER)
  .digest("base64url");

function authorizeUrl(extra: Record<string, string> = {}): string {
  const params = new URLSearchParams({
    response_type: "code",
    client_id: "third-party",
    redirect_uri: "https://client.example/callback",
    scope: "openid profile",
    state: "xyz",
    code_challenge: challenge,
    code_challenge_method: "S256",
    ...extra,
  });
  return `http://x/oauth/authorize?${params.toString()}`;
}

function consentFields(html: string): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const match of html.matchAll(
    /<input type="hidden" name="([^"]+)" value="([^"]*)">/g,
  )) {
    fields[match[1]!] = match[2]!
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, "&");
  }
  return fields;
}

describe("1. OAuth consent", () => {
  function serverWith(userId: string | null = "user-1") {
    const server = createOAuthServer({
      issuer: "http://x",
      resolveUser: async () => userId,
    });
    server.registerClient({
      id: "third-party",
      redirectUris: ["https://client.example/callback"],
      name: "Third Party",
    });
    server.registerClient({
      id: "first-party",
      trusted: true,
      redirectUris: ["https://client.example/callback"],
    });
    return server;
  }

  it("a cross-site GET renders consent instead of issuing a code", async () => {
    const server = serverWith();
    const res = await server.handleAuthorize(new Request(authorizeUrl()));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");
    expect(res.headers.get("location")).toBeNull();
    const html = await res.text();
    expect(html).toContain("Third Party");
    expect(html).toContain("openid");
    expect(consentFields(html).consent_token).toBeTruthy();
  });

  it("approving the consent page issues the code; the token is single-use", async () => {
    const server = serverWith();
    const page = await server.handleAuthorize(new Request(authorizeUrl()));
    const fields = consentFields(await page.text());
    const post = (decision: string) =>
      server.handleAuthorize(
        new Request("http://x/oauth/authorize", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ ...fields, decision }).toString(),
        }),
      );
    const approved = await post("approve");
    expect(approved.status).toBe(302);
    const location = new URL(approved.headers.get("Location")!);
    expect(location.searchParams.get("code")).toBeTruthy();
    expect(location.searchParams.get("state")).toBe("xyz");
    // Replay of the same consent submission is refused.
    const replay = await post("approve");
    expect(replay.status).toBe(400);
  });

  it("denying redirects access_denied; a forged token is refused", async () => {
    const server = serverWith();
    const page = await server.handleAuthorize(new Request(authorizeUrl()));
    const fields = consentFields(await page.text());
    const denied = await server.handleAuthorize(
      new Request("http://x/oauth/authorize", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ ...fields, decision: "deny" }).toString(),
      }),
    );
    expect(denied.status).toBe(302);
    expect(
      new URL(denied.headers.get("Location")!).searchParams.get("error"),
    ).toBe("access_denied");

    const forged = await server.handleAuthorize(
      new Request("http://x/oauth/authorize", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          ...fields,
          consent_token: "forged",
          decision: "approve",
        }).toString(),
      }),
    );
    expect(forged.status).toBe(400);
  });

  it("consent cannot be spent on different scopes than the user saw", async () => {
    const server = serverWith();
    const page = await server.handleAuthorize(new Request(authorizeUrl()));
    const fields = consentFields(await page.text());
    const tampered = await server.handleAuthorize(
      new Request("http://x/oauth/authorize", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          ...fields,
          scope: "openid admin",
          decision: "approve",
        }).toString(),
      }),
    );
    expect(tampered.status).toBe(400);
  });

  it("trusted first-party clients skip consent; prompt=none fails closed", async () => {
    const server = serverWith();
    const trusted = await server.handleAuthorize(
      new Request(authorizeUrl({ client_id: "first-party" })),
    );
    expect(trusted.status).toBe(302);
    expect(
      new URL(trusted.headers.get("Location")!).searchParams.get("code"),
    ).toBeTruthy();

    const none = await server.handleAuthorize(
      new Request(authorizeUrl({ prompt: "none" })),
    );
    expect(none.status).toBe(302);
    expect(new URL(none.headers.get("Location")!).searchParams.get("error")).toBe(
      "interaction_required",
    );
  });

  it("OAUTH_CLIENTS parses trusted only as an explicit boolean", () => {
    const clients = clientsFromEnv({
      OAUTH_CLIENTS: JSON.stringify([
        { id: "a", redirectUris: ["https://a.example/cb"], trusted: true },
        { id: "b", redirectUris: ["https://b.example/cb"], trusted: "yes" },
      ]),
    });
    expect(clients[0]?.trusted).toBe(true);
    expect(clients[1]?.trusted).toBeUndefined();
  });
});

describe("2. Realtime topic authorization", () => {
  it("engine default refuses private topics, allows public and own", () => {
    expect(isPrivateTopic("admin")).toBe(true);
    expect(isPrivateTopic("user:someone-else")).toBe(true);
    expect(defaultTopicJoinAllowed("me", "user:me")).toBe(true);
    expect(defaultTopicJoinAllowed("me", "user:me:notifications")).toBe(true);
    expect(defaultTopicJoinAllowed("me", "user:other")).toBe(false);
    expect(defaultTopicJoinAllowed("me", "admin")).toBe(false);
    expect(defaultTopicJoinAllowed("me", "private:room-1")).toBe(false);
    expect(defaultTopicJoinAllowed("me", "global")).toBe(true);
    expect(defaultTopicJoinAllowed("me", "public:announcements")).toBe(true);
    expect(defaultTopicJoinAllowed("me", "room:101", ["room:"])).toBe(true);
  });

  it("shipped /realtime allowlists; env opt-ins widen explicitly", () => {
    expect(defaultRealtimeJoinAllowed("me", "global", {})).toBe(true);
    expect(defaultRealtimeJoinAllowed("me", "user:me", {})).toBe(true);
    expect(defaultRealtimeJoinAllowed("me", "user:other", {})).toBe(false);
    expect(defaultRealtimeJoinAllowed("me", "admin", {})).toBe(false);
    // Not declared public = not public, even with a harmless name.
    expect(defaultRealtimeJoinAllowed("me", "room:101", {})).toBe(false);
    expect(
      defaultRealtimeJoinAllowed("me", "room:101", {
        REALTIME_PUBLIC_TOPICS: "room:,lobby",
      }),
    ).toBe(true);
    expect(
      defaultRealtimeJoinAllowed("me", "admin", {
        REALTIME_ALLOW_ANY_TOPIC: "1",
      }),
    ).toBe(true);
  });

  it("SSE joins run the same default guard", async () => {
    const realtime = createRealtime<{ userId: string }>({
      authenticate: async () => ({ userId: "me" }),
      logger: { warn() {}, info() {}, error() {}, debug() {} } as never,
    });
    const denied = await realtime.connect(
      new Request("http://x/realtime?topic=user:other", {
        headers: { accept: "text/event-stream" },
      }),
      {} as never,
    );
    expect(denied).toBeInstanceOf(Response);
    expect((denied as Response).status).toBe(403);
  });
});

describe("3. MCP write gating", () => {
  const table: McpTable = {
    primaryKeyColumn: "id",
    findMany: async () => [{ id: "1" }],
    findFirst: async () => ({ id: "1" }),
    insert: async (data) => ({ id: "2", ...data }),
    update: async () => ({ changes: 1 }),
    delete: async () => ({ changes: 1 }),
  };

  function handlerFor(principal: {
    userId: string;
    roles?: string[];
    scopes?: string[];
  }) {
    return createMCPHandler({
      resolveUser: async () => principal.userId,
      resolvePrincipal: async () => principal,
      canWrite: (p) => mcpPrincipalCanWrite(p),
      getSurface: () => surfaceFromTables({ posts: table }),
    });
  }

  async function rpc(
    handler: ReturnType<typeof handlerFor>,
    method: string,
    params: Record<string, unknown> = {},
  ) {
    const res = await handler(
      new Request("http://x/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      }),
    );
    return (await res.json()) as {
      result?: {
        tools?: Array<{ name: string }>;
        content?: Array<{ text: string }>;
        isError?: boolean;
      };
    };
  }

  it("plain signed-in users see and call only read tools", async () => {
    const handler = handlerFor({ userId: "u1", roles: ["user"] });
    const list = await rpc(handler, "tools/list");
    const names = list.result!.tools!.map((t) => t.name);
    expect(names).toContain("list_posts");
    expect(names).not.toContain("create_posts");
    expect(names).not.toContain("delete_posts");

    const read = await rpc(handler, "tools/call", {
      name: "list_posts",
      arguments: {},
    });
    expect(read.result?.isError).toBeUndefined();

    const write = await rpc(handler, "tools/call", {
      name: "delete_posts",
      arguments: { id: "1" },
    });
    // Not listed, so the call is an unknown-tool error, never executed.
    expect(JSON.stringify(write)).toContain("Unknown tool");
  });

  it("admin role and mcp:write scope unlock write tools", async () => {
    for (const principal of [
      { userId: "a", roles: ["admin"] },
      { userId: "b", scopes: ["mcp:write"] },
    ]) {
      const handler = handlerFor(principal);
      const list = await rpc(handler, "tools/list");
      expect(list.result!.tools!.map((t) => t.name)).toContain("delete_posts");
      const write = await rpc(handler, "tools/call", {
        name: "create_posts",
        arguments: { fields: { title: "hi" } },
      });
      expect(write.result?.isError).toBeUndefined();
    }
    expect(mcpPrincipalCanWrite({ userId: "x", scopes: ["openid"] })).toBe(false);
  });
});

async function seededAuth(passkeyOptions?: {
  allowUnboundRegistration?: boolean;
}) {
  const store = new MemoryAuthStore();
  const auth = createAuth({
    secret: "super-secret-cryptographic-signing-key-32-chars-minimum",
    store,
    challengeStore: new MemoryChallengeStore(),
    rateLimitStore: new MemoryRateLimitStore(),
    security: { allowUnverifiedSession: true },
    email: {
      mailer: createMailer({ mode: "memory" }),
      appUrl: "https://app.test",
    },
    passkeys: {
      rpName: "Test",
      rpID: "app.test",
      origin: "https://app.test",
      ...passkeyOptions,
    },
  });
  const user = await store.createUser({
    id: crypto.randomUUID(),
    email: `u-${crypto.randomUUID()}@t.dev`,
    roles: ["user"],
    emailVerified: true,
    twoFactorEnabled: false,
    credentialVersion: 1,
  } as never);
  const result = await auth.createAuthResult(user, { ip: "203.0.113.7" });
  const req = new Request("https://app.test", {
    headers: { authorization: `Bearer ${result.tokens.accessToken}` },
  });
  return { auth, store, user, result, req };
}

describe("4. Passkey enrolment session binding", () => {
  it("refuses enrolment from a bare user id", async () => {
    const { auth, user } = await seededAuth();
    await expect(
      auth.passkey.generateRegistrationOptions(user.id),
    ).rejects.toThrow(/authenticated session/);
  });

  it("refuses another user's session and stale sessions", async () => {
    const { auth, user, req } = await seededAuth();
    const other = await seededAuth();
    // Same auth instance, other user's request: seed a second user.
    const otherUser = await auth.store.createUser({
      id: crypto.randomUUID(),
      email: `o-${crypto.randomUUID()}@t.dev`,
      roles: ["user"],
      emailVerified: true,
      twoFactorEnabled: false,
      credentialVersion: 1,
    } as never);
    const otherResult = await auth.createAuthResult(otherUser, {
      ip: "203.0.113.8",
    });
    const otherReq = new Request("https://app.test", {
      headers: { authorization: `Bearer ${otherResult.tokens.accessToken}` },
    });
    await expect(
      auth.passkey.generateRegistrationOptions(user.id, otherReq),
    ).rejects.toThrow(/does not belong/);
    void other;

    // Stale session: age lastAuthenticatedAt past the window.
    const session = await auth.getSession(req, { autoRefresh: false });
    await auth.store.updateSession(session!.session.id, {
      lastAuthenticatedAt: new Date(Date.now() - 20 * 60_000),
    });
    await expect(
      auth.passkey.generateRegistrationOptions(user.id, req),
    ).rejects.toThrow(/Recent authentication/);
  });

  it("binds the challenge to the session that started it", async () => {
    const { auth, user, req } = await seededAuth();
    const options = await auth.passkey.generateRegistrationOptions(
      user.id,
      req,
    );
    expect(options.challenge).toBeTruthy();
    // A second session for the same user cannot finish enrolment.
    const second = await auth.createAuthResult(
      (await auth.store.findUserById(user.id))!,
      { ip: "203.0.113.9" },
    );
    const secondReq = new Request("https://app.test", {
      headers: { authorization: `Bearer ${second.tokens.accessToken}` },
    });
    await expect(
      auth.passkey.verifyRegistration(
        user.id,
        {} as never,
        options.challenge,
        "Key",
        secondReq,
      ),
    ).rejects.toThrow(/session that started it/);
  });
});

describe("5. Refresh-token rotation CAS", () => {
  it("concurrent refreshes of one token cannot both mint from the same version", async () => {
    const { auth, store, result } = await seededAuth();
    const refreshToken = result.tokens.refreshToken;
    const outcomes = await Promise.allSettled([
      auth.refresh(refreshToken),
      auth.refresh(refreshToken),
    ]);
    const fulfilled = outcomes.filter((o) => o.status === "fulfilled");
    // Without an identified client the grace window is shut, so the
    // loser is a replay: exactly one success, session revoked.
    expect(fulfilled.length).toBe(1);
    const sessions = await store.listSessionsByUserId(result.user.id);
    expect(sessions.length).toBe(0);
  });

  it("rotateSession is a real CAS on version and hash", async () => {
    const { store, result } = await seededAuth();
    const session = (await store.listSessionsByUserId(result.user.id))[0]!;
    const wrong = await store.rotateSession!(
      session.id,
      { refreshVersion: session.refreshVersion + 5 },
      { refreshVersion: session.refreshVersion + 6 },
    );
    expect(wrong).toBeNull();
    const right = await store.rotateSession!(
      session.id,
      {
        refreshVersion: session.refreshVersion,
        refreshTokenHash: session.refreshTokenHash,
      },
      { refreshVersion: session.refreshVersion + 1 },
    );
    expect(right?.refreshVersion).toBe(session.refreshVersion + 1);
  });

  it("sequential rotation still works and records previous hash", async () => {
    const { auth, store, result } = await seededAuth();
    const rotated = await auth.refresh(result.tokens.refreshToken);
    expect(rotated.tokens.refreshToken).not.toBe(result.tokens.refreshToken);
    const session = (await store.listSessionsByUserId(result.user.id))[0]!;
    expect(session.previousRefreshTokenHash).toBeTruthy();
    expect(session.rotatedAt).toBeInstanceOf(Date);
    expect(session.refreshVersion).toBe(1);
  });
});

describe("6. Fleet worker env allowlist", () => {
  it("secrets do not ride along; allowlisted keys do", () => {
    const env = fleetWorkerEnv([], {
      NODE_ENV: "production",
      PATH: "/usr/bin",
      STORAGE_SECRET: "signing",
      AUTH_SECRET: "nope",
      DATABASE_URL: "postgres://secret",
      OPENAI_API_KEY: "nope",
    });
    expect(env.NODE_ENV).toBe("production");
    expect(env.PATH).toBe("/usr/bin");
    expect(env.STORAGE_SECRET).toBe("signing");
    expect(env.AUTH_SECRET).toBeUndefined();
    expect(env.DATABASE_URL).toBeUndefined();
    expect(env.OPENAI_API_KEY).toBeUndefined();
    expect(env.YATTA_FLEET_THREAD).toBe("1");
  });

  it("explicit allowlist (option or env) is the opt-in", () => {
    const byOption = fleetWorkerEnv(["DATABASE_URL"], {
      DATABASE_URL: "sqlite://app.db",
    });
    expect(byOption.DATABASE_URL).toBe("sqlite://app.db");
    const byEnv = fleetWorkerEnv([], {
      YATTA_FLEET_ENV_ALLOW: "APP_URL, DATABASE_URL",
      APP_URL: "https://app.test",
      DATABASE_URL: "sqlite://app.db",
      AUTH_SECRET: "nope",
    });
    expect(byEnv.APP_URL).toBe("https://app.test");
    expect(byEnv.AUTH_SECRET).toBeUndefined();
  });
});

describe("7. Fail-closed NODE_ENV", () => {
  it("unset and unknown are production-like; dev/test are explicit", () => {
    expect(envMode(undefined)).toBe("unknown");
    expect(envMode("")).toBe("unknown");
    expect(envMode("staging")).toBe("unknown");
    expect(envMode("development")).toBe("development");
    expect(envMode("production")).toBe("production");
    const saved = process.env.NODE_ENV;
    try {
      delete process.env.NODE_ENV;
      expect(isProductionLike()).toBe(true);
      process.env.NODE_ENV = "development";
      expect(isProductionLike()).toBe(false);
    } finally {
      if (saved === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = saved;
    }
  });
});

describe("8. DoH/WebFinger rate limits", () => {
  it("DoH answers 429 past the per-IP budget, other IPs unaffected", async () => {
    const handler = createDoHHandler(
      async (name, type) => [{ name, type, ttl: 60, address: "192.0.2.1" }],
      { rateLimit: { limit: 2, windowMs: 60_000 } },
    );
    const reqFor = (ip: string) => {
      const req = new Request("http://x/dns-query?name=example.com&type=A");
      rememberPeerAddress(req, ip);
      return req;
    };
    expect((await handler(reqFor("198.51.100.1"))).status).toBe(200);
    expect((await handler(reqFor("198.51.100.1"))).status).toBe(200);
    const limited = await handler(reqFor("198.51.100.1"));
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBeTruthy();
    expect((await handler(reqFor("198.51.100.2"))).status).toBe(200);
  });

  it("WebFinger answers 429 past the per-IP budget", async () => {
    const handler = createWebFingerHandler(async () => null, {
      rateLimit: { limit: 2, windowMs: 60_000 },
    });
    const reqFor = () => {
      const req = new Request(
        "http://x/.well-known/webfinger?resource=acct:a@example.com",
      );
      rememberPeerAddress(req, "198.51.100.3");
      return req;
    };
    expect((await handler(reqFor())).status).toBe(404);
    expect((await handler(reqFor())).status).toBe(404);
    const limited = await handler(reqFor());
    expect(limited.status).toBe(429);
    expect(limited.headers.get("access-control-allow-origin")).toBe("*");
  });
});
