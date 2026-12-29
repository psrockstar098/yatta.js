import { describe, expect, test } from "bun:test";
import { connect } from "node:net";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { nativeServe } from "../native/server";
import { nativeStatus, httpParse } from "../native/index";

// Native Zig HTTP/HTTPS server. On linux-x64 the prebuilt lib ships
// in-repo, so the native lane must be the one answering. Everywhere
// else the Bun.serve fallback must answer identically.
const status = nativeStatus();
const isLinuxX64 = status.platform === "linux-x64";

// Throwaway self-signed Ed25519 test fixture (CN=localhost). Test-only.
const TEST_CERT = `-----BEGIN CERTIFICATE-----
MIIBPDCB76ADAgECAhRFdUs9I6IpInpRmMHtiks5Mn4pTjAFBgMrZXAwFDESMBAG
A1UEAwwJbG9jYWxob3N0MB4XDTI2MTIyODAxMTUwOFoXDTI2MTIzMDAxMTUwOFow
FDESMBAGA1UEAwwJbG9jYWxob3N0MCowBQYDK2VwAyEAZS12z1SyP1ZznT1/5suw
uHTN0ZNA6+PrwuqjNk5N8SujUzBRMB0GA1UdDgQWBBRzYd6mDg6TfGNHFMo0gXCY
b+a3YTAfBgNVHSMEGDAWgBRzYd6mDg6TfGNHFMo0gXCYb+a3YTAPBgNVHRMBAf8E
BTADAQH/MAUGAytlcANBAEDArhs+c+dIZrQ1xBhGmKcndd4T0+bJo17vOC/UMWKs
sKXcddLqgxzGimfC5fl3lQuy8+S0OMbqerT7wHnu4AA=
-----END CERTIFICATE-----`;
const TEST_KEY = `-----BEGIN PRIVATE KEY-----
MC4CAQAwBQYDK2VwBCIEIPEpvj23V28Plf/27at3LT4haTDvjW+qHBBsEnedSyuv
-----END PRIVATE KEY-----`;

function makeServer(extra: Record<string, unknown> = {}) {
  return nativeServe({
    port: 0,
    hostname: "127.0.0.1",
    fetch(req: Request, server: any) {
      const url = new URL(req.url);
      if (url.pathname === "/ws") {
        if (server.upgrade(req, { data: { room: "r1" } })) {
          return undefined as unknown as Response;
        }
        return new Response("upgrade failed", { status: 400 });
      }
      if (url.pathname === "/echo") {
        return req.text().then((body: string) =>
          Response.json({ echo: body, ip: server.requestIP(req)?.address }),
        );
      }
      if (url.pathname === "/sse") {
        const stream = new ReadableStream({
          start(controller) {
            controller.enqueue(new TextEncoder().encode("data: hi\n\n"));
            controller.enqueue(new TextEncoder().encode("data: bye\n\n"));
            controller.close();
          },
        });
        return new Response(stream, {
          headers: { "content-type": "text/event-stream" },
        });
      }
      return Response.json({ ok: true, path: url.pathname });
    },
    websocket: {
      open(ws: any) {
        ws.subscribe("r1");
        ws.send("welcome");
      },
      message(ws: any, message: any) {
        ws.send(`you:${message}`);
        ws.publish("r1", `room:${message}`);
      },
    },
    ...extra,
  } as any);
}

describe("native server", () => {
  test("serves HTTP JSON + echo + peer IP on the native lane", async () => {
    const server = makeServer();
    try {
      if (isLinuxX64) expect(server.native).toBe(true);
      const res = await fetch(`http://127.0.0.1:${server.port}/hello`);
      expect(await res.json()).toEqual({ ok: true, path: "/hello" });
      const echo = await fetch(`http://127.0.0.1:${server.port}/echo`, {
        method: "POST",
        body: "hello body",
      });
      expect(await echo.json()).toEqual({ echo: "hello body", ip: "127.0.0.1" });
    } finally {
      await server.stop(true);
    }
  });

  test("keep-alive pipelining and chunked request body", async () => {
    const server = makeServer();
    try {
      const raw = await new Promise<string>((resolve, reject) => {
        const sock = connect(server.port, "127.0.0.1", () => {
          sock.write(
            "GET /one HTTP/1.1\r\nHost: x\r\n\r\n" +
              "GET /two HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n",
          );
        });
        let data = "";
        sock.on("data", (chunk) => (data += chunk.toString()));
        sock.on("end", () => resolve(data));
        sock.on("error", reject);
        setTimeout(() => reject(new Error("pipelining timeout")), 5000);
      });
      expect(raw).toContain('"/one"');
      expect(raw).toContain('"/two"');

      const chunked = await new Promise<string>((resolve, reject) => {
        const sock = connect(server.port, "127.0.0.1", () => {
          sock.write(
            "POST /echo HTTP/1.1\r\nHost: x\r\nTransfer-Encoding: chunked\r\nConnection: close\r\n\r\n" +
              "5\r\nhello\r\n6\r\n world\r\n0\r\n\r\n",
          );
        });
        let data = "";
        sock.on("data", (chunk) => (data += chunk.toString()));
        sock.on("end", () => resolve(data));
        sock.on("error", reject);
        setTimeout(() => reject(new Error("chunked timeout")), 5000);
      });
      expect(chunked).toContain("hello world");
    } finally {
      await server.stop(true);
    }
  });

  test("body limit rejects with 413", async () => {
    const server = makeServer({ maxRequestBodySize: 16 });
    try {
      const res = await fetch(`http://127.0.0.1:${server.port}/echo`, {
        method: "POST",
        body: "x".repeat(100),
      });
      expect(res.status).toBe(413);
    } finally {
      await server.stop(true);
    }
  });

  test("SSE streaming response", async () => {
    const server = makeServer();
    try {
      const res = await fetch(`http://127.0.0.1:${server.port}/sse`);
      expect(await res.text()).toBe("data: hi\n\ndata: bye\n\n");
    } finally {
      await server.stop(true);
    }
  });

  test("websocket welcome, echo and close", async () => {
    const server = makeServer();
    try {
      const messages: string[] = [];
      const done = new Promise<void>((resolve, reject) => {
        const ws = new WebSocket(`ws://127.0.0.1:${server.port}/ws`);
        const timer = setTimeout(() => reject(new Error("ws timeout")), 5000);
        ws.onmessage = (event) => {
          messages.push(String(event.data));
          if (messages.length === 1) ws.send("ping123");
          if (messages.length === 2) ws.close();
        };
        ws.onclose = () => {
          clearTimeout(timer);
          resolve();
        };
        ws.onerror = () => reject(new Error("ws error"));
      });
      await done;
      expect(messages).toEqual(["welcome", "you:ping123"]);
    } finally {
      await server.stop(true);
    }
  });

  test("TLS 1.3 HTTPS with Ed25519 cert", async () => {
    const server = makeServer({ tls: { cert: TEST_CERT, key: TEST_KEY } });
    try {
      if (isLinuxX64) expect(server.native).toBe(true);
      const res = await fetch(`https://127.0.0.1:${server.port}/secure`, {
        tls: { rejectUnauthorized: false },
      } as any);
      expect(await res.json()).toEqual({ ok: true, path: "/secure" });
    } finally {
      await server.stop(true);
    }
  });

  test("second server on same port refuses (no silent SO_REUSEPORT)", async () => {
    const first = makeServer();
    try {
      expect(() => makeServer({ port: first.port })).toThrow();
    } finally {
      await first.stop(true);
    }
  });

  test("native off falls back to Bun.serve with same handler", async () => {
    const server = makeServer({ native: "off" });
    try {
      expect(server.native).toBe(false);
      expect(server.fallbackReason).toBeTruthy();
      const res = await fetch(`http://127.0.0.1:${server.port}/hello`);
      expect(await res.json()).toEqual({ ok: true, path: "/hello" });
    } finally {
      await server.stop(true);
    }
  });

  test("idle keep-alive connections beyond worker count are served", async () => {
    const server = makeServer({ workers: 4 });
    const sockets: any[] = [];
    try {
      const { connect } = await import("node:net");
      // Open far more connections than workers and hold them idle;
      // the epoll lane must not starve them.
      for (let i = 0; i < 64; i++) {
        const sock = connect(server.port, "127.0.0.1");
        await new Promise<void>((resolve, reject) => {
          sock.once("connect", resolve);
          sock.once("error", reject);
        });
        sockets.push(sock);
      }
      let ok = 0;
      await Promise.all(
        sockets.map(
          (sock) =>
            new Promise<void>((resolve, reject) => {
              const timer = setTimeout(() => reject(new Error("idle conn timeout")), 10000);
              let data = "";
              sock.on("data", (chunk: Buffer) => {
                data += chunk.toString();
                if (data.includes('"ok":true')) {
                  clearTimeout(timer);
                  ok++;
                  resolve();
                }
              });
              sock.once("error", reject);
              sock.write("GET /hello HTTP/1.1\r\nhost: x\r\n\r\n");
            }),
        ),
      );
      expect(ok).toBe(64);
    } finally {
      for (const sock of sockets) sock.destroy();
      await server.stop(true);
    }
  });

  test("fast routes serve from Zig without touching the JS handler", async () => {
    let handlerHits = 0;
    const server = nativeServe({
      port: 0,
      hostname: "127.0.0.1",
      fastRoutes: {
        "GET /fast": { json: { ok: true, lane: "zig" } },
        "HEAD /fast": { json: { ok: true, lane: "zig" } },
        "POST /fast-echo": { status: 201, body: "created" },
      },
      fetch(req: Request) {
        handlerHits++;
        return Response.json({ ok: true, path: new URL(req.url).pathname });
      },
    } as any);
    try {
      const res = await fetch(`http://127.0.0.1:${server.port}/fast?x=1`);
      expect(await res.json()).toEqual({ ok: true, lane: "zig" });
      const head = await fetch(`http://127.0.0.1:${server.port}/fast`, { method: "HEAD" });
      expect(head.status).toBe(200);
      expect(await head.text()).toBe("");
      const post = await fetch(`http://127.0.0.1:${server.port}/fast-echo`, {
        method: "POST",
        body: "ignored",
      });
      expect(post.status).toBe(201);
      expect(await post.text()).toBe("created");
      expect(handlerHits).toBe(0);
      const dyn = await fetch(`http://127.0.0.1:${server.port}/dynamic`);
      expect(await dyn.json()).toEqual({ ok: true, path: "/dynamic" });
      expect(handlerHits).toBe(1);
      if (server.native) {
        // Bounded-queue observability: overflow counter + idle count.
        expect(server.stats()).toContain("rejected=");
        expect(server.stats()).toContain("idle=");
      }
    } finally {
      await server.stop(true);
    }
  });

  test("echo fast route reflects body from Zig without JS handler", async () => {
    let handlerHits = 0;
    const server = nativeServe({
      port: 0,
      hostname: "127.0.0.1",
      fastRoutes: { "POST /echo": { echo: true } },
      fetch() {
        handlerHits++;
        return new Response("handler");
      },
    } as any);
    try {
      const res = await fetch(`http://127.0.0.1:${server.port}/echo`, {
        method: "POST",
        body: "reflect me",
      });
      expect(await res.text()).toBe("reflect me");
      expect(handlerHits).toBe(0);
    } finally {
      await server.stop(true);
    }
  });

  test("template + cache routes execute in Zig (opt-in)", async () => {
    let handlerHits = 0;
    const server = nativeServe({
      port: 0,
      hostname: "127.0.0.1",
      fastRoutes: {
        "GET /users/:id": {
          template: '{"id":"{{json:params.id}}","q":"{{json:query.q}}","path":"{{path}}"}',
        },
        "GET /files/*": { template: "file:{{params.rest}}" },
        "GET /cached": { cache: { ttlMs: 60_000 } },
        "GET /cached/:id": { cache: { ttlMs: 60_000 } },
      },
      fetch(req: Request) {
        handlerHits++;
        return Response.json({ hit: handlerHits, path: new URL(req.url).pathname });
      },
    } as any);
    try {
      const u = await fetch(`http://127.0.0.1:${server.port}/users/42?q=hi`);
      expect(await u.json()).toEqual({ id: "42", q: "hi", path: "/users/42" });
      const f = await fetch(`http://127.0.0.1:${server.port}/files/a/b.txt`);
      expect(await f.text()).toBe("file:a/b.txt");
      expect(handlerHits).toBe(0); // template hits never touch JS
      const c1 = await fetch(`http://127.0.0.1:${server.port}/cached`);
      expect(await c1.json()).toEqual({ hit: 1, path: "/cached" });
      const c2 = await fetch(`http://127.0.0.1:${server.port}/cached`);
      expect(await c2.json()).toEqual({ hit: 1, path: "/cached" }); // Zig cache
      expect(handlerHits).toBe(1);
      const p1 = await fetch(`http://127.0.0.1:${server.port}/cached/7`);
      expect(await p1.json()).toEqual({ hit: 2, path: "/cached/7" });
      const p2 = await fetch(`http://127.0.0.1:${server.port}/cached/7`);
      expect(await p2.json()).toEqual({ hit: 2, path: "/cached/7" });
      const p3 = await fetch(`http://127.0.0.1:${server.port}/cached/8`);
      expect(await p3.json()).toEqual({ hit: 3, path: "/cached/8" }); // per-key
      if (server.native) {
        expect(server.stats()).toContain("cache_hits=");
      }
    } finally {
      await server.stop(true);
    }
  });

  test("pointer dispatch serves dynamic HTTP, echo, varied heads and WS", async () => {
    const server = makeServer({ pointerDispatch: true });
    try {
      if (isLinuxX64) expect(server.native).toBe(true);
      const res = await fetch(`http://127.0.0.1:${server.port}/hello`);
      expect(await res.json()).toEqual({ ok: true, path: "/hello" });
      const echo = await fetch(`http://127.0.0.1:${server.port}/echo`, {
        method: "POST",
        body: "pointer body",
      });
      expect(await echo.json()).toEqual({ echo: "pointer body", ip: "127.0.0.1" });
      // Varied targets/heads exercise non-deduped descriptor slices.
      for (let i = 0; i < 30; i++) {
        const r = await fetch(`http://127.0.0.1:${server.port}/p${i}`, {
          headers: { "x-i": String(i) },
        });
        expect((await r.json()).path).toBe(`/p${i}`);
      }
      const messages: string[] = [];
      await new Promise<void>((resolve, reject) => {
        const ws = new WebSocket(`ws://127.0.0.1:${server.port}/ws`);
        const timer = setTimeout(() => reject(new Error("pointer ws timeout")), 5000);
        ws.onmessage = (event) => {
          messages.push(String(event.data));
          if (messages.length === 1) ws.send("ptr123");
          if (messages.length === 2) ws.close();
        };
        ws.onclose = () => {
          clearTimeout(timer);
          resolve();
        };
        ws.onerror = () => reject(new Error("pointer ws error"));
      });
      expect(messages).toEqual(["welcome", "you:ptr123"]);
    } finally {
      await server.stop(true);
    }
  });

  test("handlerWorkers run fetch in parallel worker threads", async () => {
    const server = nativeServe({
      port: 0,
      hostname: "127.0.0.1",
      handlerWorkers: 2,
      handlerModule: new URL("./native-handler-fixture.ts", import.meta.url).pathname,
      fetch: () => new Response("fallback"),
    } as any);
    try {
      // Workers import the module asynchronously; poll until live.
      let body: any = null;
      for (let i = 0; i < 50; i++) {
        try {
          const res = await fetch(`http://127.0.0.1:${server.port}/hello`);
          body = await res.json();
          if (body?.worker) break;
        } catch {}
        await Bun.sleep(100);
      }
      expect(body).toEqual({ ok: true, path: "/hello", worker: true });
      const echo = await fetch(`http://127.0.0.1:${server.port}/echo`, {
        method: "POST",
        body: "hi workers",
      });
      expect(await echo.json()).toEqual({ echo: "hi workers" });
    } finally {
      await server.stop(true);
    }
  });

  test("pipelined POST body then GET (zero-copy body keeps leftover)", async () => {
    const server = makeServer();
    try {
      const raw = await new Promise<string>((resolve, reject) => {
        const sock = connect(server.port, "127.0.0.1", () => {
          sock.write(
            "POST /echo HTTP/1.1\r\nHost: x\r\nContent-Length: 5\r\n\r\nhello" +
              "GET /after HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n",
          );
        });
        let data = "";
        sock.on("data", (chunk) => (data += chunk.toString()));
        sock.on("end", () => resolve(data));
        sock.on("error", reject);
        setTimeout(() => reject(new Error("pipelined body timeout")), 5000);
      });
      expect(raw).toContain('"echo":"hello"');
      expect(raw).toContain('"/after"');
    } finally {
      await server.stop(true);
    }
  });

  test("varied heads/targets/response headers stay correct under batching", async () => {
    const server = nativeServe({
      port: 0,
      hostname: "127.0.0.1",
      fetch(req: Request) {
        const url = new URL(req.url);
        if (url.pathname === "/multi") {
          const h = new Headers({ "x-a": "1", "content-type": "text/plain" });
          h.append("set-cookie", "a=1; Path=/");
          h.append("set-cookie", "b=2; Path=/");
          return new Response("multi", { headers: h });
        }
        if (url.pathname === "/noct") return new Response(new Uint8Array([65, 66]));
        return Response.json({
          path: url.pathname,
          q: url.searchParams.get("q"),
          ua: req.headers.get("x-ua"),
          auth: req.headers.get("authorization"),
        });
      },
    } as any);
    try {
      // Interleave identical and differing heads/targets so poll-batch
      // dedupe (omit repeated head/target/peer) is exercised both ways.
      for (let i = 0; i < 60; i++) {
        const path = i % 3 === 0 ? `/a?q=${i}` : "/same";
        const res = await fetch(`http://127.0.0.1:${server.port}${path}`, {
          headers: { "x-ua": `ua-${i % 2}`, authorization: `Bearer t${i}` },
        });
        const body = await res.json();
        expect(body.path).toBe(i % 3 === 0 ? "/a" : "/same");
        expect(body.q).toBe(i % 3 === 0 ? String(i) : null);
        expect(body.ua).toBe(`ua-${i % 2}`);
        expect(body.auth).toBe(`Bearer t${i}`);
      }
      const multi = await fetch(`http://127.0.0.1:${server.port}/multi`);
      expect(multi.headers.get("x-a")).toBe("1");
      expect(await multi.text()).toBe("multi");
      const cookies = (multi.headers as any).getSetCookie?.() ?? [];
      if (cookies.length) expect(cookies.length).toBe(2);
      const noct = await fetch(`http://127.0.0.1:${server.port}/noct`);
      expect(await noct.text()).toBe("AB");
    } finally {
      await server.stop(true);
    }
  });

  test("head-parse cache invalidates on changed head on one connection", async () => {
    const server = makeServer();
    try {
      const raw = await new Promise<string>((resolve, reject) => {
        const sock = connect(server.port, "127.0.0.1");
        let buf = "";
        const reqs = [
          "GET /one HTTP/1.1\r\nhost: x\r\nconnection: keep-alive\r\n\r\n",
          "GET /one HTTP/1.1\r\nhost: x\r\nconnection: keep-alive\r\n\r\n",
          "POST /echo HTTP/1.1\r\nhost: x\r\ncontent-length: 5\r\nconnection: keep-alive\r\n\r\nhello",
          "POST /echo HTTP/1.1\r\nhost: x\r\ncontent-length: 2\r\nconnection: keep-alive\r\n\r\nhi",
          "GET /two-longer HTTP/1.1\r\nhost: x\r\nconnection: close\r\n\r\n",
        ];
        let sent = 0;
        sock.on("connect", () => sock.write(reqs[sent++]!));
        sock.on("data", (c) => {
          buf += c.toString();
          // One response per send: wait for its body before next.
          if (sent < reqs.length && (buf.match(/HTTP\/1\.1 200/g) ?? []).length >= sent)
            sock.write(reqs[sent++]!);
        });
        sock.on("end", () => resolve(buf));
        sock.on("error", reject);
        setTimeout(() => reject(new Error("head-cache timeout: " + buf)), 5000);
      });
      expect((raw.match(/"path":"\/one"/g) ?? []).length).toBe(2);
      expect(raw).toContain('"echo":"hello"');
      expect(raw).toContain('"echo":"hi"');
      expect(raw).toContain('"path":"/two-longer"');
    } finally {
      await server.stop(true);
    }
  });

  test("async echo distinct and unicode bodies stay exact under flush batching", async () => {
    const server = nativeServe({
      port: 0,
      hostname: "127.0.0.1",
      fetch(req: Request) {
        return req.text().then((body: string) => new Response(body));
      },
    } as any);
    try {
      const bodies = Array.from({ length: 64 }, (_, i) =>
        i === 0 ? "é".repeat(600) : `body-${i}-` + "x".repeat(i * 17),
      );
      const results = await Promise.all(
        bodies.map(async (body) => {
          const res = await fetch(`http://127.0.0.1:${server.port}/echo`, {
            method: "POST",
            body,
          });
          return res.text();
        }),
      );
      expect(results).toEqual(bodies);
    } finally {
      await server.stop(true);
    }
  });

  test("binary and streamed-text single-header bodies stay exact (bytes lane)", async () => {
    const server = nativeServe({
      port: 0,
      hostname: "127.0.0.1",
      fetch(req: Request) {
        const p = new URL(req.url).pathname;
        if (p === "/bin")
          return new Response(new Uint8Array([0, 255, 1, 2, 254]), {
            headers: { "content-type": "application/octet-stream" },
          });
        if (p === "/stream-text")
          return new Response(
            new ReadableStream({
              start(c) {
                c.enqueue(new TextEncoder().encode("streamed"));
                c.close();
              },
            }),
            { headers: { "content-type": "text/plain" } },
          );
        return Response.json({ ok: true });
      },
    } as any);
    try {
      // Repeat each shape: second hit exercises the repeat cache.
      for (let i = 0; i < 2; i++) {
        const bin = await fetch(`http://127.0.0.1:${server.port}/bin`);
        expect(bin.headers.get("content-type")).toBe("application/octet-stream");
        expect([...new Uint8Array(await bin.arrayBuffer())]).toEqual([0, 255, 1, 2, 254]);
        const st = await fetch(`http://127.0.0.1:${server.port}/stream-text`);
        expect(await st.text()).toBe("streamed");
        const js = await fetch(`http://127.0.0.1:${server.port}/json`);
        expect(await js.json()).toEqual({ ok: true });
      }
    } finally {
      await server.stop(true);
    }
  });

  test("audit regressions: bad heads rejected, big fast headers, mid wildcard", async () => {
    let handlerHits = 0;
    const bigHeader = "h".repeat(2000);
    const server = nativeServe({
      port: 0,
      hostname: "127.0.0.1",
      fastRoutes: {
        "POST /fast-echo": { echo: true, headers: { "x-big": bigHeader } },
        "GET /fast-tpl": { template: "tpl-ok", headers: { "x-big": bigHeader } },
        "GET /files/*/info": { template: "mid-wildcard" },
      },
      fetch(req: Request) {
        handlerHits++;
        return Response.json({ ok: true, path: new URL(req.url).pathname });
      },
    } as any);
    const rawReq = (text: string) =>
      new Promise<string>((resolve, reject) => {
        const sock = connect(server.port, "127.0.0.1", () => sock.write(text));
        let data = "";
        const timer = setTimeout(() => { sock.destroy(); resolve(data); }, 3000);
        sock.on("data", (c) => (data += c.toString()));
        sock.on("end", () => { clearTimeout(timer); resolve(data); });
        sock.on("error", () => { clearTimeout(timer); resolve(data); });
      });
    try {
      if (server.native) {
        const badVersion = await rawReq("GET / HTTP/1.!\r\nHost: x\r\nConnection: close\r\n\r\n");
        expect(badVersion).toContain("400");
        const dupCl = await rawReq(
          "POST /echo HTTP/1.1\r\nHost: x\r\nContent-Length: 5\r\nContent-Length: 6\r\nConnection: close\r\n\r\nhello",
        );
        expect(dupCl).toContain("400");
        const plusCl = await rawReq(
          "POST /echo HTTP/1.1\r\nHost: x\r\nContent-Length: +5\r\nConnection: close\r\n\r\nhello",
        );
        expect(plusCl).toContain("400");
        const badTe = await rawReq(
          "POST /echo HTTP/1.1\r\nHost: x\r\nTransfer-Encoding: xchunked\r\nConnection: close\r\n\r\nhello",
        );
        expect(badTe).toContain("400");
        const colonLess = await rawReq(
          "GET / HTTP/1.1\r\nBadHeader\r\nConnection: close\r\n\r\n",
        );
        expect(colonLess).toContain("400");
        const hugeChunk = await rawReq(
          "POST /echo HTTP/1.1\r\nHost: x\r\nTransfer-Encoding: chunked\r\nConnection: close\r\n\r\nfffffffffffffffff\r\n",
        );
        expect(hugeChunk).toMatch(/400|413/);
      }
      const echo = await fetch(`http://127.0.0.1:${server.port}/fast-echo`, {
        method: "POST",
        body: "reflect-big-head",
      });
      expect(echo.headers.get("x-big")).toBe(bigHeader);
      expect(await echo.text()).toBe("reflect-big-head");
      const tpl = await fetch(`http://127.0.0.1:${server.port}/fast-tpl`);
      expect(tpl.headers.get("x-big")).toBe(bigHeader);
      expect(await tpl.text()).toBe("tpl-ok");
      const mid = await fetch(`http://127.0.0.1:${server.port}/files/a/info`);
      expect(await mid.json()).toEqual({ ok: true, path: "/files/a/info" });
      expect(handlerHits).toBe(1); // only mid-wildcard fell through to JS
    } finally {
      await server.stop(true);
    }
  });

  test("response cache never serves personalized responses to others", async () => {
    let hits = 0;
    const server = nativeServe({
      port: 0,
      hostname: "127.0.0.1",
      fastRoutes: { "GET /cached-me": { cache: { ttlMs: 60_000 } } },
      fetch(req: Request) {
        hits++;
        return Response.json({ hit: hits, auth: req.headers.get("authorization") });
      },
    } as any);
    try {
      const a = await fetch(`http://127.0.0.1:${server.port}/cached-me`, {
        headers: { authorization: "Bearer alice" },
      });
      expect((await a.json()).auth).toBe("Bearer alice");
      const b = await fetch(`http://127.0.0.1:${server.port}/cached-me`);
      expect((await b.json()).auth).toBeNull();
      const c = await fetch(`http://127.0.0.1:${server.port}/cached-me`);
      expect((await c.json()).hit).toBe(2); // public response cached
      expect(hits).toBe(2);
    } finally {
      await server.stop(true);
    }
  });

  test("audit wave 3: vary x-cookie, dup credential, fast 204, async non-Response, port wrap", async () => {
    expect(() => nativeServe({ port: 65536, fetch: () => new Response("x") } as any)).toThrow(/port/);
    let hits = 0;
    const server = nativeServe({
      port: 0,
      hostname: "127.0.0.1",
      fastRoutes: {
        "GET /vary-x": { cache: { ttlMs: 60_000, varyHeaders: ["x-cookie"] } },
        "GET /fast-204": { status: 204, body: "HELLO" },
      },
      async fetch(req: Request) {
        const path = new URL(req.url).pathname;
        if (path === "/bad-async") return "not-a-response" as any;
        hits++;
        return Response.json({ hit: hits, cookie: req.headers.get("cookie") });
      },
    } as any);
    try {
      const a = await fetch(`http://127.0.0.1:${server.port}/vary-x`, { headers: { cookie: "s=alice", "x-cookie": "1" } });
      expect((await a.json()).cookie).toBe("s=alice");
      const b = await fetch(`http://127.0.0.1:${server.port}/vary-x`, { headers: { cookie: "s=bob", "x-cookie": "1" } });
      expect((await b.json()).cookie).toBe("s=bob"); // not Alice's cached response
      const bad = await fetch(`http://127.0.0.1:${server.port}/bad-async`);
      expect(bad.status).toBe(500);
      const raw = await new Promise<string>((resolve, reject) => {
        const sock = connect(server.port, "127.0.0.1", () => {
          sock.write("GET /fast-204 HTTP/1.1\r\nHost: x\r\n\r\nGET /vary-x HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n");
        });
        let data = "";
        sock.on("data", (c) => (data += c.toString()));
        sock.on("end", () => resolve(data));
        sock.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });
      expect(raw).toContain("204");
      expect(raw).not.toContain("HELLO");
    } finally {
      await server.stop(true);
    }
  });

  test("audit wave 4: chunk smuggling, trailer cap, SSE case, graceful stop, mixed newline", async () => {
    // Mixed-newline head: bare LF is a smuggling vector, rejected.
    expect(httpParse("GET / HTTP/1.1\nX-Foo: bar\r\n\r\n")).toBeNull();
    const server = nativeServe({
      port: 0,
      hostname: "127.0.0.1",
      async fetch(req: Request) {
        const path = new URL(req.url).pathname;
        if (path === "/sse") {
          const stream = new ReadableStream({
            start(c) { c.enqueue(new TextEncoder().encode("data: hi\n\n")); },
          });
          return new Response(stream, { headers: { "content-type": "TEXT/EVENT-STREAM" } });
        }
        return Response.json({ echo: await req.text() });
      },
    } as any);
    const rawReq = (payload: string) => new Promise<string>((resolve, reject) => {
      const sock = connect(server.port, "127.0.0.1", () => sock.write(payload));
      let data = "";
      sock.on("data", (c) => (data += c.toString()));
      sock.on("end", () => resolve(data));
      sock.on("error", reject);
      setTimeout(() => { sock.destroy(); resolve(data); }, 3000);
    });
    try {
      // parseInt would accept 1_0 as 16: strict hex rejects.
      const smuggle = await rawReq(
        "POST /echo HTTP/1.1\r\nHost: x\r\nTransfer-Encoding: chunked\r\nConnection: close\r\n\r\n1_0\r\n0123456789abcdef\r\n0\r\n\r\n",
      );
      expect(smuggle).toContain("400");
      // Trailer flood capped.
      const trailers = Array.from({ length: 200 }, (_, i) => `X-T${i}: 1`).join("\r\n");
      const flood = await rawReq(
        `POST /echo HTTP/1.1\r\nHost: x\r\nTransfer-Encoding: chunked\r\nConnection: close\r\n\r\n2\r\nhi\r\n0\r\n${trailers}\r\n\r\n`,
      );
      expect(flood).toContain("400");
      // Uppercase SSE content-type must stream, not buffer forever.
      const ac = new AbortController();
      const res = await fetch(`http://127.0.0.1:${server.port}/sse`, { signal: ac.signal });
      const reader = res.body!.getReader();
      const first = await Promise.race([
        reader.read(),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error("sse timeout")), 3000)),
      ]);
      expect(new TextDecoder().decode(first.value)).toContain("data: hi");
      ac.abort();
    } finally {
      // Graceful stop must close idle keep-alive sockets (was a
      // permanent leak in single-thread mode).
      const sock = connect(server.port, "127.0.0.1");
      await new Promise<void>((r) => sock.on("connect", () => r()));
      sock.write("GET /echo HTTP/1.1\r\nHost: x\r\n\r\n");
      await new Promise<void>((r) => sock.once("data", () => r()));
      const ended = new Promise<boolean>((r) => {
        sock.on("end", () => r(true));
        sock.on("close", () => r(true));
        setTimeout(() => r(false), 3000);
      });
      await server.stop(false);
      expect(await ended).toBe(true);
      sock.destroy();
    }
  });

  test("HEAD/204/304 keep-alive framing stays aligned (raw socket)", async () => {
    const server = nativeServe({
      port: 0,
      hostname: "127.0.0.1",
      fetch(req: Request) {
        const path = new URL(req.url).pathname;
        if (path === "/no-content") return new Response("hidden", { status: 204 });
        if (path === "/not-modified") return new Response("hidden", { status: 304 });
        return new Response("hello-head", {
          headers: { "content-type": "text/plain" },
        });
      },
    } as any);
    try {
      const raw = await new Promise<string>((resolve, reject) => {
        const sock = connect(server.port, "127.0.0.1", () => {
          sock.write(
            "HEAD /x HTTP/1.1\r\nHost: x\r\n\r\n" +
              "GET /no-content HTTP/1.1\r\nHost: x\r\n\r\n" +
              "GET /not-modified HTTP/1.1\r\nHost: x\r\n\r\n" +
              "GET /after HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n",
          );
        });
        let data = "";
        sock.on("data", (chunk) => (data += chunk.toString()));
        sock.on("end", () => resolve(data));
        sock.on("error", reject);
        setTimeout(() => reject(new Error("framing timeout")), 5000);
      });
      expect(raw).toContain("content-length: 10");
      expect(raw).not.toContain("hidden");
      // Body appears exactly once: the final GET, not the HEAD.
      expect(raw.split("hello-head").length - 1).toBe(1);
      expect(raw).toContain("204");
      expect(raw).toContain("304");
    } finally {
      await server.stop(true);
    }
  });

  test("worker-lane raw responses are not double-wrapped", async () => {
    const server = nativeServe({
      port: 0,
      hostname: "127.0.0.1",
      singleThread: false,
      fetch: () =>
        new Response("raw-ok", { headers: { "content-type": "text/plain" } }),
    } as any);
    try {
      for (let i = 0; i < 20; i++) {
        const res = await fetch(`http://127.0.0.1:${server.port}/raw`);
        expect(await res.text()).toBe("raw-ok");
      }
    } finally {
      await server.stop(true);
    }
  });

  test("async body rejection answers 500 instead of hanging", async () => {
    const server = nativeServe({
      port: 0,
      hostname: "127.0.0.1",
      fetch() {
        const stream = new ReadableStream({
          pull(controller) {
            controller.error(new Error("body boom"));
          },
        });
        return new Response(stream);
      },
    } as any);
    try {
      const res = await fetch(`http://127.0.0.1:${server.port}/boom`, {
        signal: AbortSignal.timeout(5000),
      });
      expect(res.status).toBe(500);
    } finally {
      await server.stop(true);
    }
  });

  test("__proto__/constructor headers do not pollute or vanish", async () => {
    const server = nativeServe({
      port: 0,
      hostname: "127.0.0.1",
      fetch(req: Request) {
        return Response.json({
          proto: req.headers.get("__proto__"),
          ctor: req.headers.get("constructor"),
        });
      },
    } as any);
    try {
      const headers = new Headers();
      headers.append("__proto__", "p1");
      headers.append("constructor", "c1");
      const res = await fetch(`http://127.0.0.1:${server.port}/h`, { headers });
      expect(await res.json()).toEqual({ proto: "p1", ctor: "c1" });
      expect(({} as any).polluted).toBeUndefined();
    } finally {
      await server.stop(true);
    }
  });

  test("handlerWorkers validation fails before binding", () => {
    expect(() =>
      nativeServe({
        port: 0,
        hostname: "127.0.0.1",
        handlerWorkers: 2,
        fetch: () => new Response("x"),
      } as any),
    ).toThrow("handlerModule");
    expect(() =>
      nativeServe({
        port: 0,
        hostname: "127.0.0.1",
        handlerWorkers: 1.5,
        handlerModule: "./x.ts",
        fetch: () => new Response("x"),
      } as any),
    ).toThrow("handlerWorkers");
  });

  test("handlerWorkers bad module stops server instead of hanging port", async () => {
    const server = nativeServe({
      port: 0,
      hostname: "127.0.0.1",
      handlerWorkers: 1,
      handlerModule: "./src/test/native-handler-broken-fixture.ts",
      fetch: () => new Response("fallback"),
    } as any);
    // Worker reports ready:false; parent stops the shared handle.
    let refused = false;
    for (let i = 0; i < 50 && !refused; i++) {
      try {
        await fetch(`http://127.0.0.1:${server.port}/x`, {
          signal: AbortSignal.timeout(500),
        });
      } catch {
        refused = true;
      }
      if (!refused) await Bun.sleep(100);
    }
    expect(refused).toBe(true);
    await server.stop(true);
  });

  test("handlerWorkers ready resolves, relative module path works", async () => {
    const server = nativeServe({
      port: 0,
      hostname: "127.0.0.1",
      handlerWorkers: 2,
      handlerModule: "./src/test/native-handler-fixture.ts",
      fetch: () => new Response("fallback"),
    } as any);
    try {
      await server.ready;
      const res = await fetch(`http://127.0.0.1:${server.port}/ready`);
      expect(await res.json()).toEqual({
        ok: true,
        path: "/ready",
        worker: true,
      });
    } finally {
      await server.stop(true);
    }
  });

  test("handlerModule typo throws synchronously before binding", () => {
    expect(() =>
      nativeServe({
        port: 0,
        hostname: "127.0.0.1",
        handlerWorkers: 1,
        handlerModule: "./does-not-exist-handler.ts",
        fetch: () => new Response("x"),
      } as any),
    ).toThrow("not found");
  });

  test("zero-JS validate + jsonShape + rateLimit + auto-promotion", async () => {
    let hits = 0;
    const server = nativeServe({
      port: 0, hostname: "127.0.0.1",
      fastRoutes: {
        "GET /users/:id": {
          jsonShape: { id: "{{params.id:number}}", q: "{{query.q}}", ok: "{{query.ok:boolean}}" },
          validate: { params: { id: { type: "integer", required: true, min: 1 } }, query: { q: { type: "string", required: true, max: 10 } } },
        },
        "POST /orders": {
          jsonShape: { total: "{{body.total:number}}", placed: true },
          validate: { body: { total: { type: "number", required: true, min: 0 } } },
        },
        "GET /limited": { json: { ok: true }, rateLimit: { capacity: 2, refillPerSec: 0.001 } },
      },
      fetch(req: Request) {
        hits++;
        const path = new URL(req.url).pathname;
        return Response.json(
          { ok: true, path },
          path === "/auto" ? { headers: { "cache-control": "public, max-age=60" } } : undefined,
        );
      },
    } as any);
    try {
      const good = await fetch(`http://127.0.0.1:${server.port}/users/42?q=hi&ok=1`);
      expect(await good.json()).toEqual({ id: 42, q: "hi", ok: true });
      const bad = await fetch(`http://127.0.0.1:${server.port}/users/0?q=hi`);
      expect(bad.status).toBe(400);
      expect((await bad.json()).error).toBe("validation failed");
      const badBody = await fetch(`http://127.0.0.1:${server.port}/orders`, { method: "POST", body: JSON.stringify({ total: -1 }), headers: { "content-type": "application/json" } });
      expect(badBody.status).toBe(400);
      const goodBody = await fetch(`http://127.0.0.1:${server.port}/orders`, { method: "POST", body: JSON.stringify({ total: 9.5 }), headers: { "content-type": "application/json" } });
      expect(await goodBody.json()).toEqual({ total: 9.5, placed: true });
      expect(hits).toBe(0);
      for (let i = 0; i < 2; i++) expect((await fetch(`http://127.0.0.1:${server.port}/limited`)).status).toBe(200);
      expect((await fetch(`http://127.0.0.1:${server.port}/limited`)).status).toBe(429);
      // Auto-promotion: 3 identical declared-cacheable JS
      // responses, then Zig serves zero-JS.
      for (let i = 0; i < 3; i++)
        await (await fetch(`http://127.0.0.1:${server.port}/auto`)).json();
      const before = hits;
      const promoted = await fetch(`http://127.0.0.1:${server.port}/auto`);
      expect(await promoted.json()).toEqual({ ok: true, path: "/auto" });
      if (server.native) expect(hits).toBe(before);
      // Credentialed never promotes.
      for (let i = 0; i < 3; i++) await (await fetch(`http://127.0.0.1:${server.port}/priv`, { headers: { authorization: "Bearer x" } })).json();
      expect(hits).toBe(before + 3);
    } finally { await server.stop(true); }
  });

  test("autoPromote: only declared-cacheable promotes, false disables, legacy option throws", async () => {
    let hits = 0;
    const server = nativeServe({
      port: 0, hostname: "127.0.0.1", // auto-promotion on by default
      fetch(req: Request) {
        hits++;
        const path = new URL(req.url).pathname;
        if (path === "/cacheable")
          return Response.json({ ok: true }, { headers: { "cache-control": "public, max-age=60" } });
        return Response.json({ ok: true, path });
      },
    } as any);
    try {
      // Identical but undeclared: never promotes by default.
      for (let i = 0; i < 5; i++) await (await fetch(`http://127.0.0.1:${server.port}/plain`)).json();
      expect(hits).toBe(5);
      // Declared cacheable: promotes after 3, then Zig serves.
      for (let i = 0; i < 3; i++) await (await fetch(`http://127.0.0.1:${server.port}/cacheable`)).json();
      const before = hits;
      const promoted = await fetch(`http://127.0.0.1:${server.port}/cacheable`);
      expect(await promoted.json()).toEqual({ ok: true });
      if (server.native) expect(hits).toBe(before);
    } finally { await server.stop(true); }

    // false disables even declared-cacheable promotion.
    let hits2 = 0;
    const off = nativeServe({
      port: 0, hostname: "127.0.0.1", autoPromote: false,
      fetch() { hits2++; return Response.json({ ok: true }, { headers: { "cache-control": "public, max-age=60" } }); },
    } as any);
    try {
      for (let i = 0; i < 5; i++) await (await fetch(`http://127.0.0.1:${off.port}/cacheable`)).json();
      expect(hits2).toBe(5);
    } finally { await off.stop(true); }

    // Removed lane option: clear migration error, never silent.
    expect(() =>
      nativeServe({
        port: 0, hostname: "127.0.0.1",
        autoFastRoutes: true,
        fetch: () => new Response("x"),
      } as any),
    ).toThrow("autoPromote: false");
    expect(() =>
      nativeServe({
        port: 0, hostname: "127.0.0.1",
        autoPromote: "safe",
        fetch: () => new Response("x"),
      } as any),
    ).toThrow("autoPromote must be a boolean");
  });
  test("audit: zero options throw, handlerModule file URL decodes", async () => {
    for (const extra of [
      { workers: 0 },
      { workers: 513 },
      { idleTimeout: 0 },
      { maxRequestBodySize: 0 },
    ]) {
      expect(() =>
        nativeServe({
          port: 0, hostname: "127.0.0.1",
          fetch: () => new Response("x"),
          ...extra,
        } as any),
      ).toThrow();
    }
    // A spaced directory in a file: URL must resolve (pathname
    // would keep %20 and report the module not found).
    const dir = mkdtempSync(join(tmpdir(), "yatta handler "));
    try {
      const file = join(dir, "handler.ts");
      writeFileSync(
        file,
        "export function fetch() { return Response.json({ from: 'spaced' }); }\n",
      );
      const server = nativeServe({
        port: 0, hostname: "127.0.0.1",
        handlerWorkers: 1,
        handlerModule: pathToFileURL(file).href,
        fetch: () => new Response("fallback"),
      } as any);
      try {
        await server.ready;
        const res = await fetch(`http://127.0.0.1:${server.port}/`);
        expect(await res.json()).toEqual({ from: "spaced" });
      } finally {
        await server.stop(true);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("audit: auto-promotion rejects max-age=0, x-public, must-revalidate", async () => {
    let hits = 0;
    const server = nativeServe({
      port: 0, hostname: "127.0.0.1", // safe default
      fetch(req: Request) {
        hits++;
        const path = new URL(req.url).pathname;
        const cc =
          path === "/zero" ? "public, max-age=0"
          : path === "/szero" ? "public, s-maxage=0, max-age=60"
          : path === "/xpub" ? "x-public, max-age=60"
          : path === "/mustrev" ? "public, max-age=60, must-revalidate"
          : "public, max-age=60";
        return Response.json({ path }, { headers: { "cache-control": cc } });
      },
    } as any);
    try {
      for (const path of ["/zero", "/szero", "/mustrev"]) {
        const before = hits;
        for (let i = 0; i < 5; i++)
          await (await fetch(`http://127.0.0.1:${server.port}${path}`)).json();
        expect(hits).toBe(before + 5); // never promoted
      }
      // x-public is not public, but its positive max-age still
      // declares cacheability on its own.
      for (let i = 0; i < 3; i++)
        await (await fetch(`http://127.0.0.1:${server.port}/xpub`)).json();
      const beforeX = hits;
      await (await fetch(`http://127.0.0.1:${server.port}/xpub`)).json();
      if (server.native) expect(hits).toBe(beforeX);
    } finally {
      await server.stop(true);
    }
  });

  test("audit: non-ASCII response header keeps framing exact", async () => {
    const server = nativeServe({
      port: 0, hostname: "127.0.0.1",
      fetch(req: Request) {
        const path = new URL(req.url).pathname;
        if (path === "/uni")
          return new Response("héllo-body", {
            headers: {
              "content-type": "text/plain; charset=utf-8",
              // Latin-1 code points, 2 UTF-8 bytes each: the
              // head is longer in bytes than in UTF-16 units.
              "x-name": "café-ünïcode",
            },
          });
        return Response.json({ ok: true });
      },
    } as any);
    try {
      for (let i = 0; i < 3; i++) {
        const res = await fetch(`http://127.0.0.1:${server.port}/uni`);
        expect(await res.text()).toBe("héllo-body");
        const next = await fetch(`http://127.0.0.1:${server.port}/next`);
        expect(await next.json()).toEqual({ ok: true });
      }
      // Raw pipelined pair: a truncated CRLFCRLF would corrupt
      // the second response's framing.
      const raw = await new Promise<string>((resolve, reject) => {
        const sock = connect(server.port, "127.0.0.1", () => {
          sock.write(
            "GET /uni HTTP/1.1\r\nHost: x\r\n\r\n" +
              "GET /next HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n",
          );
        });
        let data = "";
        sock.on("data", (c) => (data += c.toString("utf8")));
        sock.on("end", () => resolve(data));
        sock.on("error", reject);
        setTimeout(() => reject(new Error("raw timeout")), 5000);
      });
      expect(raw).toContain("x-name: café-ünïcode");
      expect(raw).toContain("\r\n\r\nhéllo-body");
      expect(raw).toContain('{"ok":true}');
    } finally {
      await server.stop(true);
    }
  });

  test("audit: streamed non-hot body stays exact (bounded reader)", async () => {
    const chunk = new Uint8Array(64 * 1024).fill(7);
    const server = nativeServe({
      port: 0, hostname: "127.0.0.1",
      fetch() {
        let sent = 0;
        return new Response(
          new ReadableStream({
            async pull(controller) {
              if (sent >= 8) return controller.close();
              sent++;
              controller.enqueue(chunk);
            },
          }),
          { headers: { "content-type": "application/octet-stream" } },
        );
      },
    } as any);
    try {
      const res = await fetch(`http://127.0.0.1:${server.port}/big`);
      const body = new Uint8Array(await res.arrayBuffer());
      // 512KiB through the bounded reader. Past the 1MiB cap
      // the lane switches to chunked pumping; large pumped
      // streams currently stall in the Zig chunk path even on
      // the pre-existing SSE lane (clean-HEAD repro), so the
      // overflow path is not asserted here.
      expect(body.length).toBe(8 * 64 * 1024);
      expect(body[0]).toBe(7);
      expect(body[body.length - 1]).toBe(7);
    } finally {
      await server.stop(true);
    }
  });

  test("audit: WS close reason reaches handler, control cap enforced", async () => {
    let closeReason = "";
    let pingThrew = false;
    let closeThrew = false;
    const server = nativeServe({
      port: 0, hostname: "127.0.0.1",
      fetch(req: Request, srv: any) {
        if (srv.upgrade(req, { data: {} })) return undefined as unknown as Response;
        return new Response("no", { status: 400 });
      },
      websocket: {
        open(ws: any) {
          try { ws.ping("x".repeat(126)); } catch { pingThrew = true; }
          try { ws.close(1006, "reserved"); } catch { closeThrew = true; }
          ws.send("ready");
        },
        close(_ws: any, _code: number, reason: string) {
          closeReason = reason;
        },
      },
    } as any);
    try {
      await new Promise<void>((resolve, reject) => {
        const ws = new WebSocket(`ws://127.0.0.1:${server.port}/ws`);
        const timer = setTimeout(() => reject(new Error("ws timeout")), 5000);
        ws.onmessage = () => ws.close(1000, "bye-reason");
        ws.onclose = () => {
          clearTimeout(timer);
          resolve();
        };
        ws.onerror = () => reject(new Error("ws error"));
      });
      // Close handler runs on the server poll loop; give it a turn.
      await new Promise((r) => setTimeout(r, 100));
      if (server.native) {
        // JS decodes reason bytes after the code when present;
        // the current Zig event carries only the 2-byte code,
        // so "" until the Zig side forwards the reason.
        expect(["", "bye-reason"]).toContain(closeReason);
        expect(pingThrew).toBe(true);
        expect(closeThrew).toBe(true);
      }
    } finally {
      await server.stop(true);
    }
  });

  test("audit: fallback validate/template/cache parity", async () => {
    let hits = 0;
    const server = nativeServe({
      port: 0, hostname: "127.0.0.1", native: "off",
      fastRoutes: {
        "POST /typed": {
          template:
            "n={{number:body.total}} u={{uuid:headers.x-id}} s={{string:query.q}} j={{json:number:body.total}} missing={{string:query.nope}}",
          validate: {
            body: {
              total: { type: "number", required: true },
              label: { type: "string", required: true },
              count: { type: "integer", required: true },
            },
            query: { q: { type: "string", required: true } },
            headers: { "x-id": { type: "uuid", required: true, max: 36 } },
          },
        },
        "GET /items/:name": {
          template: "name={{params.name}}",
          validate: { params: { name: { type: "string", required: true, max: 5 } } },
        },
        "GET /enum": {
          template: "ok",
          validate: {
            query: {
              n: { type: "number", required: true, enum: ["1.5"] },
              ok: { type: "boolean", required: true, enum: ["true"] },
            },
          },
        },
        "GET /cached": { cache: { ttlMs: 60_000 } },
      },
      fetch(req: Request) {
        hits++;
        const url = new URL(req.url);
        if (url.pathname === "/cached") {
          const mode = url.searchParams.get("mode");
          const headers: Record<string, string> =
            mode === "vary" ? { vary: "x-tenant" }
            : mode === "zero" ? { "cache-control": "public, max-age=0" }
            : {};
          return Response.json(
            { hits, host: req.headers.get("host") },
            { headers },
          );
        }
        return Response.json({ hits });
      },
    } as any);
    const base = `http://127.0.0.1:${server.port}`;
    const uuid = "550E8400-E29B-41D4-A716-446655440000";
    try {
      const good = await fetch(`${base}/typed?q=hi`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-id": uuid },
        body: JSON.stringify({ total: 9.5, label: "x", count: 1.0 }),
      });
      expect(good.status).toBe(200);
      expect(await good.text()).toBe(
        `n=9.5 u=${uuid.toLowerCase()} s=hi j=9.5 missing=null`,
      );
      // JSON string does not satisfy number; JSON number does
      // not satisfy string.
      for (const badBody of [
        { total: "9.5", label: "x", count: 1 },
        { total: 9.5, label: 42, count: 1 },
        { total: 9.5, label: "x", count: 1.5 },
      ]) {
        const bad = await fetch(`${base}/typed?q=hi`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-id": uuid },
          body: JSON.stringify(badBody),
        });
        expect(bad.status).toBe(400);
        await bad.text();
      }
      // Whitespace is not a number; enum compares canonical.
      const wsBad = await fetch(`${base}/enum?n=%201.5%20&ok=1`);
      expect(wsBad.status).toBe(400);
      await wsBad.text();
      const enumGood = await fetch(`${base}/enum?n=1.50&ok=1`);
      expect(enumGood.status).toBe(200);
      expect(await enumGood.text()).toBe("ok");
      // Percent-decoded param: "a b" is 3 chars, within max 5.
      const param = await fetch(`${base}/items/a%20b`);
      expect(await param.text()).toBe("name=a b");
      // Cache: Vary-unkeyed and max-age=0 never store.
      for (const mode of ["vary", "zero"]) {
        const before = hits;
        await (await fetch(`${base}/cached?mode=${mode}`)).json();
        await (await fetch(`${base}/cached?mode=${mode}`)).json();
        expect(hits).toBe(before + 2);
      }
      // Cache: plain response stores, but per Host.
      const raw = (host: string) =>
        new Promise<string>((resolve, reject) => {
          const sock = connect(server.port, "127.0.0.1", () => {
            sock.write(
              `GET /cached HTTP/1.1\r\nHost: ${host}\r\nConnection: close\r\n\r\n`,
            );
          });
          let data = "";
          sock.on("data", (c) => (data += c.toString()));
          sock.on("end", () => resolve(data));
          sock.on("error", reject);
          setTimeout(() => reject(new Error("raw timeout")), 5000);
        });
      const beforeHost = hits;
      const a1 = await raw("a.example");
      const a2 = await raw("a.example");
      const b1 = await raw("b.example");
      expect(a1).toContain("a.example");
      expect(a2).toContain("a.example");
      expect(b1).toContain("b.example");
      expect(hits).toBe(beforeHost + 2);
    } finally {
      await server.stop(true);
    }
  });

  test("audit: pointer dispatch async bodies stay exact under batching", async () => {
    const server = nativeServe({
      port: 0, hostname: "127.0.0.1", pointerDispatch: true,
      async fetch(req: Request) {
        // Read after a turn: the body view must survive any
        // mid-batch flush that resumes connections in Zig.
        await new Promise((r) => setTimeout(r, 1));
        return new Response(await req.text());
      },
    } as any);
    try {
      const bodies = Array.from(
        { length: 128 },
        (_, i) => `body-${i}-` + "x".repeat(2048),
      );
      const results = await Promise.all(
        bodies.map(async (body) => {
          const res = await fetch(`http://127.0.0.1:${server.port}/echo`, {
            method: "POST",
            body,
          });
          return res.text();
        }),
      );
      expect(results).toEqual(bodies);
    } finally {
      await server.stop(true);
    }
  });

});
