import { describe, it, expect, afterEach } from "bun:test";
import crypto from "node:crypto";
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import routers from "../func/routerHelper";
import { realtimeOriginAllowed } from "../func/realtime";
import { rememberPeerAddress } from "../func/peer";
import { createRateLimit, collapseRouteParams } from "../func/ratelimit";
import { createAPI } from "../types/api";
import { Auth, MemoryAuthStore } from "../types/auth";
import { createStorage, LocalStorageDriver } from "../types/storage";
import { createJwtVerifier } from "../types/jwt";

/*
 * Regression tests for the 2026-12-11 security audit fixes. Each block
 * names the finding it pins; the PoCs that demonstrated them live
 * outside the repo. Env-gated behaviour (WebDAV/MCP) restores the
 * environment afterwards so test order cannot leak a setting.
 */

const savedEnv: Record<string, string | undefined> = {};
function setEnv(name: string, value: string | undefined) {
  if (!(name in savedEnv)) savedEnv[name] = process.env[name];
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}
afterEach(() => {
  for (const [name, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

describe("1. WebDAV mount requires a session by default", () => {
  const srv = {} as any;

  it("refuses unauthenticated PUT/GET/DELETE with 401", async () => {
    setEnv("WEBDAV_ALLOW_ANONYMOUS", undefined);
    setEnv("WEBDAV_ENABLED", undefined);
    const put = await routers(
      new Request("http://app.test/dav/pwned.txt", { method: "PUT", body: "x" }),
      srv,
    );
    expect(put.status).toBe(401);
    const get = await routers(new Request("http://app.test/dav/pwned.txt"), srv);
    expect(get.status).toBe(401);
    const del = await routers(
      new Request("http://app.test/dav/pwned.txt", { method: "DELETE" }),
      srv,
    );
    expect(del.status).toBe(401);
  });

  it("preserves the explicit anonymous opt-in", async () => {
    setEnv("WEBDAV_ALLOW_ANONYMOUS", "1");
    const name = `audit-probe-${Date.now()}.txt`;
    const put = await routers(
      new Request(`http://app.test/dav/${name}`, { method: "PUT", body: "hi" }),
      srv,
    );
    expect(put.status).toBe(201);
    const del = await routers(
      new Request(`http://app.test/dav/${name}`, { method: "DELETE" }),
      srv,
    );
    expect(del.status).toBe(204);
  });
});

describe("2. MCP is off by default", () => {
  it("does not serve /mcp unless MCP_ENABLED=1", async () => {
    setEnv("MCP_ENABLED", undefined);
    const res = await routers(
      new Request("http://app.test/mcp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
      }),
      {} as any,
    );
    // Falls through to file routing: no tool list, no handler.
    expect(res.status).toBe(404);
  });
});

describe("3. api.rateLimit default key is not spoofable", () => {
  it("ignores rotating X-Forwarded-For by default", async () => {
    const api = createAPI();
    api.rateLimit({ maxRequests: 2, windowMs: 60_000 });
    api.get("/login", () => new Response("ok"));
    const statuses: number[] = [];
    for (let i = 0; i < 4; i++) {
      const res = await api.handle(
        new Request("http://app.test/login", {
          headers: { "x-forwarded-for": `10.0.0.${i}` },
        }),
        {},
      );
      statuses.push(res.status);
    }
    expect(statuses).toEqual([200, 200, 429, 429]);
  });

  it("keys on the peer address when one is recorded", async () => {
    const api = createAPI();
    api.rateLimit({ maxRequests: 1, windowMs: 60_000 });
    api.get("/login", () => new Response("ok"));
    const hit = async (peer: string) => {
      const req = new Request("http://app.test/login", {
        headers: { "x-forwarded-for": "10.9.9.9" },
      });
      rememberPeerAddress(req, peer);
      return (await api.handle(req, {})).status;
    };
    expect(await hit("1.2.3.4")).toBe(200);
    expect(await hit("5.6.7.8")).toBe(200); // different peer, own bucket
    expect(await hit("1.2.3.4")).toBe(429);
    expect(await hit("::ffff:1.2.3.4")).toBe(429); // mapped spelling folds
  });

  it("trustProxy counts back from the right, never the leftmost entry", async () => {
    const api = createAPI();
    api.rateLimit({ maxRequests: 1, windowMs: 60_000, trustProxy: true, trustedProxyCount: 1 });
    api.get("/login", () => new Response("ok"));
    const hit = async (xff: string) =>
      (
        await api.handle(
          new Request("http://app.test/login", { headers: { "x-forwarded-for": xff } }),
          {},
        )
      ).status;
    // One trusted proxy appended the last entry; the client is the
    // entry before it. Forging the leftmost entry changes nothing.
    expect(await hit("forged-a, 1.2.3.4, 10.0.0.1")).toBe(200);
    expect(await hit("forged-b, 1.2.3.4, 10.0.0.1")).toBe(429);
    expect(await hit("forged-a, 5.6.7.8, 10.0.0.1")).toBe(200);
  });
});

describe("4. createRateLimit collapses parameter segments", () => {
  async function hit(mw: any, pathName: string, params: Record<string, string> = {}) {
    const req = new Request(`http://app.test${pathName}`);
    const ctx: any = { req, url: new URL(req.url), params, state: {} };
    return (await mw(ctx, async () => new Response("ok"))).status;
  }

  it("varied numeric ids share one bucket", async () => {
    const mw = createRateLimit({ limit: 2, windowSec: 60, getClientIp: () => "1.2.3.4" });
    const statuses: number[] = [];
    for (let i = 0; i < 4; i++) statuses.push(await hit(mw, `/users/${100 + i}`));
    expect(statuses).toEqual([200, 200, 429, 429]);
  });

  it("slug params collapse via ctx.params", async () => {
    const mw = createRateLimit({ limit: 1, windowSec: 60, getClientIp: () => "1.2.3.4" });
    expect(await hit(mw, "/posts/hello-world", { slug: "hello-world" })).toBe(200);
    expect(await hit(mw, "/posts/another-post", { slug: "another-post" })).toBe(429);
  });

  it("pattern override keys match collapsed routes", async () => {
    const mw = createRateLimit({
      limit: 100,
      windowSec: 60,
      getClientIp: () => "1.2.3.4",
      routes: { "/users/:id": { limit: 1, windowSec: 60 } },
    });
    expect(await hit(mw, "/users/1")).toBe(200);
    expect(await hit(mw, "/users/2")).toBe(429);
    expect(await hit(mw, "/health")).toBe(200);
  });

  it("collapseRouteParams leaves static routes alone", () => {
    expect(collapseRouteParams("/oauth/token")).toBe("/oauth/token");
    expect(collapseRouteParams("/Users/100/")).toBe("/users/:param");
    expect(collapseRouteParams("/users/:id")).toBe("/users/:param");
  });
});

describe("5+7+9. storage: chunked cap, symlink containment, signed URLs", () => {
  function fixture() {
    const base = mkdtempSync(path.join(tmpdir(), "yatta-audit-"));
    const root = path.join(base, "root");
    const outside = path.join(base, "outside");
    mkdirSync(root, { recursive: true });
    mkdirSync(outside, { recursive: true });
    writeFileSync(path.join(outside, "secret.txt"), "OUTSIDE-SECRET");
    symlinkSync(outside, path.join(root, "link"));
    return { base, root, outside };
  }

  it("refuses download/upload/delete through a symlink escape", async () => {
    const { root, outside } = fixture();
    const drv = new LocalStorageDriver({ baseDir: root, secret: "s".repeat(40) } as any);
    await expect(drv.download("link/secret.txt")).rejects.toThrow();
    await expect(drv.upload("link/planted.txt", "planted")).rejects.toThrow();
    expect(existsSync(path.join(outside, "planted.txt"))).toBe(false);
    await expect(drv.delete("link/secret.txt")).rejects.toThrow();
    expect(readFileSync(path.join(outside, "secret.txt"), "utf8")).toBe("OUTSIDE-SECRET");
    // Ordinary in-tree operations still work, including a link that
    // stays inside the tree.
    await drv.upload("real/file.txt", "inside");
    symlinkSync(path.join(root, "real"), path.join(root, "alias"));
    const dl = await drv.download("alias/file.txt");
    expect(await dl.text()).toBe("inside");
    const listed = await drv.list();
    expect(listed.map((f) => f.path)).not.toContain("link/secret.txt");
  });

  it("signed URL payload cannot be re-read with shifted fields", async () => {
    const { root } = fixture();
    const secret = "s".repeat(40);
    const drv = new LocalStorageDriver({ baseDir: root, secret } as any);
    const url = await drv.signedUrl("a:4102444800", {
      expiresIn: "1h",
      contentType: "text/plain",
    } as any);
    const params = new URL(url, "http://app.test").searchParams;
    const exp = Number(params.get("exp"));
    const sig = params.get("sig")!;
    expect(drv.verifySignedUrl("a:4102444800", exp, sig, "GET", "text/plain")).toBe(true);
    // The old colon-joined ambiguity: same signature, different key/exp/ct.
    expect(drv.verifySignedUrl("a", 4102444800, sig, "GET", `${exp}:text/plain`)).toBe(false);
    // Legacy colon-joined signatures no longer verify (documented break).
    const legacy = crypto
      .createHmac("sha256", secret)
      .update(`GET:a:${exp}:text/plain`)
      .digest("hex");
    expect(drv.verifySignedUrl("a", exp, legacy, "GET", "text/plain")).toBe(false);
  });

  it("caps a chunked (no Content-Length) multipart upload while streaming", async () => {
    const { root } = fixture();
    const storage = createStorage({
      driver: "local",
      baseDir: root,
      secret: "s".repeat(40),
      security: { maxUploadSize: 1024 },
      authorize: async () => true,
    } as any);
    const boundary = "----auditboundary";
    const big = "A".repeat(3_000_000);
    const bodyText = `--${boundary}\r\nContent-Disposition: form-data; name="path"\r\n\r\nbig.txt\r\n--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="big.txt"\r\nContent-Type: text/plain\r\n\r\n${big}\r\n--${boundary}--\r\n`;
    let pulled = 0;
    const stream = new ReadableStream({
      pull(controller) {
        if (pulled >= bodyText.length) {
          controller.close();
          return;
        }
        const chunk = bodyText.slice(pulled, pulled + 8192);
        pulled += chunk.length;
        controller.enqueue(new TextEncoder().encode(chunk));
      },
    });
    const req = new Request("http://app.test/storage/api/upload", {
      method: "POST",
      headers: { "content-type": `multipart/form-data; boundary=${boundary}` },
      body: stream,
      // @ts-expect-error duplex is required for stream bodies
      duplex: "half",
    });
    const res = await storage.handleRequest(req, "/storage");
    expect(res.status).toBe(413);
    // The stream was cut at the cap, not buffered whole.
    expect(pulled).toBeLessThan(bodyText.length);
  });
});

describe("6. Auth.refresh checks session expiry itself", () => {
  class NonFilteringStore extends MemoryAuthStore {
    override async findSessionById(id: string) {
      return (this as any).sessions.get(id) ?? null;
    }
  }

  function makeAuth(store: NonFilteringStore, sessionTtlSec: number) {
    return new Auth({
      secret: "a".repeat(40),
      store,
      security: { allowUnverifiedSession: true, getClientIp: () => "1.2.3.4" },
      session: { sessionTtlSec, refreshTokenTtlSec: 3600 },
    } as any);
  }

  it("refuses to refresh an expired session from a non-filtering store", async () => {
    const store = new NonFilteringStore();
    const auth = makeAuth(store, 1);
    const su: any = await auth.signUp({ email: "a@b.co", password: "correct horse battery" });
    await new Promise((r) => setTimeout(r, 1200));
    await expect(auth.refresh(su.tokens.refreshToken)).rejects.toThrow(/expired/i);
  });

  it("slides expiresAt forward on a successful refresh", async () => {
    const store = new NonFilteringStore();
    const auth = makeAuth(store, 3600);
    const su: any = await auth.signUp({ email: "b@b.co", password: "correct horse battery" });
    // Backdate the session so it is live but near expiry.
    const session = (store as any).sessions.get(su.session.id);
    const nearExpiry = new Date(Date.now() + 60_000);
    session.expiresAt = nearExpiry;
    const refreshed: any = await auth.refresh(su.tokens.refreshToken);
    expect(new Date(refreshed.session.expiresAt).getTime()).toBeGreaterThan(
      nearExpiry.getTime() + 3_000_000,
    );
  });
});

describe("8. realtime origin guard", () => {
  const req = (origin?: string, url = "http://app.test/realtime") =>
    new Request(url, { headers: origin ? { origin } : {} });

  it("allows same-origin and no-Origin, refuses cross-origin", () => {
    setEnv("APP_URL", undefined);
    expect(realtimeOriginAllowed(req("http://app.test"))).toBe(true);
    expect(realtimeOriginAllowed(req())).toBe(true);
    expect(realtimeOriginAllowed(req("https://evil.example"))).toBe(false);
    expect(realtimeOriginAllowed(req("https://app.test"))).toBe(false); // scheme switch
    expect(realtimeOriginAllowed(req("not a url"))).toBe(false);
  });

  it("allows the APP_URL origin behind a proxy", () => {
    setEnv("APP_URL", "https://public.example");
    expect(realtimeOriginAllowed(req("https://public.example"))).toBe(true);
    expect(realtimeOriginAllowed(req("https://evil.example"))).toBe(false);
  });
});

describe("10. JWT verifier: sub precision and secret floor", () => {
  const secret = "k".repeat(32);
  function mint(sub: string, key = secret) {
    const h = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
    const p = Buffer.from(
      JSON.stringify({ sub, username: "u", exp: Math.floor(Date.now() / 1000) + 3600 }),
    ).toString("base64url");
    const sig = crypto.createHmac("sha256", key).update(`${h}.${p}`).digest("base64url");
    return `${h}.${p}.${sig}`;
  }

  it("refuses secrets under 32 bytes", () => {
    expect(() => createJwtVerifier("k")).toThrow(TypeError);
    expect(() => createJwtVerifier("k".repeat(31))).toThrow(/32 bytes/);
    expect(() => createJwtVerifier(secret)).not.toThrow();
  });

  it("refuses subs that would alias through Number precision", () => {
    const verifier = createJwtVerifier(secret);
    expect(verifier.verifyToken(mint("9007199254740991"))).toEqual({
      ok: true,
      userId: 9007199254740991,
      username: "u",
    });
    expect(verifier.verifyToken(mint("9007199254740992")).ok).toBe(false);
    expect(verifier.verifyToken(mint("9007199254740993")).ok).toBe(false);
  });
});
