import { describe, expect, test } from "bun:test";
import { createHash, createHmac } from "node:crypto";
import {
  beatLane,
  beatPipeline,
  httpParse,
  nativeCache,
  nativeEvents,
  nativeJobs,
  observability,
  reliability,
  routeMatch,
  checksum,
  drakChecksum,
  hmacSha256,
  httpsGet,
  jsonCount,
  nativeStatus,
  sha256,
  sha256Many,
  nativeBatch,
  vectorScores,
} from "../native/index";

// Native spike tests. On linux-x64 the prebuilt Zig lib + Drak helper
// ship in-repo, so native must load. Everywhere else the JS twins must
// give identical answers — that is the whole design.
const status = nativeStatus();
const isLinuxX64 = status.platform === "linux-x64";

describe("yatta native", () => {
  test("status reports platform and load state honestly", () => {
    expect(status.platform).toContain("-");
    if (isLinuxX64 && process.env.YATTA_NATIVE !== "off") {
      expect(status.zig.loaded).toBe(true);
      expect(status.zig.abiVersion).toBe(1);
      expect(status.drak.available).toBe(true);
    }
  });

  test("sha256 matches node crypto", () => {
    const data = "yatta native ".repeat(1000);
    const expected = new Uint8Array(createHash("sha256").update(data).digest());
    expect(sha256(data)).toEqual(expected);
    expect(sha256("")).toEqual(new Uint8Array(createHash("sha256").update("").digest()));
  });

  test("hmacSha256 matches node crypto", () => {
    const expected = new Uint8Array(
      createHmac("sha256", "secret").update("header.payload").digest(),
    );
    expect(hmacSha256("secret", "header.payload")).toEqual(expected);
  });

  test("jsonCount counts values, rejects invalid", () => {
    expect(jsonCount('{"a":[1,2,{"b":"x"}],"c":true,"d":null}')).toBe(12);
    expect(jsonCount("[1,2,3]")).toBe(4);
    expect(jsonCount('"hello"')).toBe(1);
    expect(jsonCount("{not json")).toBe(-1);
    expect(jsonCount("")).toBe(-1);
  });

  test("vectorScores cosine ranking", () => {
    const dim = 4;
    const query = new Float32Array([1, 0, 0, 0]);
    const vectors = new Float32Array([
      1, 0, 0, 0, // identical -> 1
      0, 1, 0, 0, // orthogonal -> 0
      0.6, 0.8, 0, 0, // -> 0.6
    ]);
    const scores = vectorScores(query, vectors, dim);
    expect(scores.length).toBe(3);
    expect(scores[0]).toBeCloseTo(1, 5);
    expect(scores[1]).toBeCloseTo(0, 5);
    expect(scores[2]).toBeCloseTo(0.6, 5);
  });

  test("checksum is FNV-1a 64", () => {
    expect(checksum("hello")).toBe(11831194018420276491n);
    expect(checksum("")).toBe(14695981039346656037n);
  });

  test("drak helper checksum matches zig/js twin", async () => {
    const viaDrak = await drakChecksum("hello");
    if (isLinuxX64) {
      expect(viaDrak).toBe(checksum("hello"));
    } else {
      expect(viaDrak === null || viaDrak === checksum("hello")).toBe(true);
    }
  });

  test("beatPipeline against a BEAT-shaped server process", async () => {
    // Subprocess, not in-process: synchronous FFI blocks the JS thread,
    // so a same-process JS server could never reply. Real BEAT is its
    // own process too. (beat-zig binary on this VM SIGILLs — stale CPU
    // build; live BEAT proof runs via benchmarks/native-bench.ts.)
    const proc = Bun.spawn(["bun", "benchmarks/beat-shape-server.ts", "0"], {
      stdout: "pipe",
      stderr: "pipe",
    });
    try {
      const reader = proc.stdout.getReader();
      const { value } = await reader.read();
      const port = Number(new TextDecoder().decode(value).trim());
      expect(port).toBeGreaterThan(0);
      const replies = await beatPipeline("127.0.0.1", port, [
        "PING",
        "SET greeting hello",
        "GET greeting",
        "INCR counter",
        "INCR counter",
      ]);
      expect(replies).toEqual(["+PONG", "+OK", "$hello", ":1", ":2"]);
    } finally {
      proc.kill();
    }
  });

  test("httpsGet with private CA (Zig TLS) or JS fallback", async () => {
    // Self-signed cert via openssl when available; skip cleanly without it.
    const { mkdtempSync, readFileSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const dir = mkdtempSync(join(tmpdir(), "yatta-https-"));
    const gen = Bun.spawnSync([
      "openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes",
      "-keyout", join(dir, "key.pem"), "-out", join(dir, "cert.pem"),
      "-days", "1", "-subj", "/CN=localhost",
      "-addext", "subjectAltName=DNS:localhost,IP:127.0.0.1",
    ]);
    if (gen.exitCode !== 0) return; // no openssl here; live HTTPS in bench
    const cert = readFileSync(join(dir, "cert.pem"), "utf8");
    const key = readFileSync(join(dir, "key.pem"), "utf8");
    const { writeFileSync } = await import("node:fs");
    const script = join(dir, "https-server.ts");
    writeFileSync(script, `
      const server = Bun.serve({
        port: 0, hostname: "127.0.0.1",
        tls: { cert: Bun.file(${JSON.stringify(join(dir, "cert.pem"))}), key: Bun.file(${JSON.stringify(join(dir, "key.pem"))}) },
        fetch: () => new Response("hello https"),
      });
      console.log(server.port);
    `);
    const proc = Bun.spawn(["bun", script], { stdout: "pipe", stderr: "pipe" });
    try {
      const reader = proc.stdout.getReader();
      const { value } = await reader.read();
      const port = Number(new TextDecoder().decode(value).trim());
      const result = await httpsGet(`https://localhost:${port}/`, { caPem: cert });
      expect(result.status).toBe(200);
      expect(result.body).toBe("hello https");
      if (isLinuxX64 && process.env.YATTA_NATIVE !== "off") {
        expect(result.native).toBe(true);
      }
    } finally {
      proc.kill();
    }
  });

  test("routing match with params and wildcard", () => {
    expect(routeMatch(["/users/:id", "/health"], "/users/42")).toEqual({
      index: 0,
      params: { id: "42" },
    });
    expect(routeMatch(["/files/*"], "/files/a/b.txt")?.params["*"]).toBe("a/b.txt");
    expect(routeMatch(["/health"], "/nope")).toBeNull();
  });

  test("cache set/get/ttl/stats", () => {
    nativeCache.set("test:k", "v1", 60_000);
    expect(nativeCache.get("test:k")).toBe("v1");
    nativeCache.set("test:expired", "x", 1);
    expect(nativeCache.get("test:missing")).toBeNull();
    expect(nativeCache.stats().size).toBeGreaterThan(0);
    expect(nativeCache.del("test:k")).toBe(true);
    expect(nativeCache.get("test:k")).toBeNull();
  });

  test("jobs delay queue pops due in order", () => {
    const before = nativeJobs.count();
    nativeJobs.push(Date.now() + 60_000, "later");
    const dueId = nativeJobs.push(Date.now() - 1, "due-now");
    const popped = nativeJobs.popDue();
    expect(popped?.payload).toBe("due-now");
    expect(popped?.id).toBe(dueId);
    expect(nativeJobs.count()).toBe(before + 1);
  });

  test("events emit and poll with cursor", () => {
    const seq = nativeEvents.emit("test.topic", "hello");
    const events = nativeEvents.poll(seq - 1);
    expect(events.some((e) => e.seq === seq && e.payload === "hello")).toBe(true);
    expect(nativeEvents.poll(seq).every((e) => e.seq > seq)).toBe(true);
  });

  test("reliability rate limit, breaker, backoff", () => {
    const key = `test-ip-${Date.now()}`;
    expect(reliability.rateAllow(key, 2, 0)).toBe(true);
    expect(reliability.rateAllow(key, 2, 0)).toBe(true);
    expect(reliability.rateAllow(key, 2, 0)).toBe(false);
    const name = `test-breaker-${Date.now()}`;
    reliability.breakerRecord(name, false, 2);
    reliability.breakerRecord(name, false, 2);
    expect(reliability.breakerAllow(name, 2, 60_000)).toBe(false);
    reliability.breakerRecord(name, true, 2);
    expect(reliability.breakerAllow(name, 2, 60_000)).toBe(true);
    expect(reliability.backoffMs(0, 100, 30_000, 7n)).toBeGreaterThanOrEqual(100);
    expect(reliability.backoffMs(20, 100, 30_000, 7n)).toBeLessThanOrEqual(37_500);
  });

  test("observability counters and histogram", () => {
    const name = `test-req-${Date.now()}`;
    expect(observability.inc(name, 3)).toBe(3);
    expect(observability.inc(name)).toBe(4);
    expect(observability.get(name)).toBe(4);
    observability.observe(`${name}-lat`, 10);
    observability.observe(`${name}-lat`, 30);
    const h = observability.histogram(`${name}-lat`);
    expect(h?.count).toBe(2);
    expect(h?.avg).toBe(20);
  });

  test("httpParse request head", () => {
    expect(
      httpParse("POST /api/users HTTP/1.1\r\nHost: x\r\nContent-Length: 42\r\n\r\n"),
    ).toEqual({ method: "POST", path: "/api/users", headerCount: 2, contentLength: 42 });
    expect(httpParse("garbage")).toBeNull();
  });

  test("beatLane cache/metric/publish/job over BEAT wire", async () => {
    const proc = Bun.spawn(["bun", "benchmarks/beat-shape-server.ts", "0"], {
      stdout: "pipe",
      stderr: "pipe",
    });
    try {
      const reader = proc.stdout.getReader();
      const { value } = await reader.read();
      const addr = { host: "127.0.0.1", port: Number(new TextDecoder().decode(value).trim()) };
      await beatLane.cacheSet(addr, "greeting", "hello world");
      expect(await beatLane.cacheGet(addr, "greeting")).toBe("hello world");
      expect(await beatLane.cacheGet(addr, "missing")).toBeNull();
      expect(await beatLane.metricInc(addr, "hits")).toBe(1);
      expect(await beatLane.metricInc(addr, "hits")).toBe(2);
      expect(await beatLane.publish(addr, "news", "hi there")).toBe(0);
      expect(await beatLane.jobPush(addr, Date.now(), "send email")).toBe(1);
    } finally {
      proc.kill();
    }
  });

  test("sha256Many matches single hashes", () => {
    const items = ["a", "hello world", "x".repeat(5000), ""];
    expect(sha256Many(items)).toEqual(items.map((i) => sha256(i)));
  });

  test("jobs pop in run-at order at scale (heap)", () => {
    const base = Date.now() - 100_000;
    for (let i = 0; i < 2000; i++) nativeJobs.push(base + (2000 - i), `heap-${2000 - i}`);
    let last = 0;
    for (let i = 0; i < 2000; i++) {
      const job = nativeJobs.popDue(base + 10_000);
      expect(job).not.toBeNull();
      const n = Number(job!.payload.slice(5));
      expect(n).toBeGreaterThan(last);
      last = n;
    }
  });

  test("large cache value and job payload survive (buffer grow)", () => {
    const big = "y".repeat(200_000);
    nativeCache.set("big-value", big, 60_000);
    expect(nativeCache.get("big-value")).toBe(big);
    nativeJobs.push(Date.now() - 1, big);
    expect(nativeJobs.popDue()?.payload).toBe(big);
    const many = nativeBatch.cacheGetMany(["big-value", "missing-key"]);
    expect(many[0]).toBe(big);
    expect(many[1]).toBeNull();
  });

  test("events ring keeps newest, poll ordered", () => {
    let seq = 0;
    for (let i = 0; i < 1100; i++) seq = nativeEvents.emit("ring.test", `e${i}`);
    const events = nativeEvents.poll(seq - 10);
    expect(events.length).toBe(10);
    expect(events[9]!.payload).toBe("e1099");
    for (let i = 1; i < events.length; i++) expect(events[i]!.seq).toBe(events[i - 1]!.seq + 1);
  });

  test("httpParse rejects negative content-length and colon-less header", () => {
    expect(httpParse("POST /x HTTP/1.1\r\nContent-Length: -5\r\n\r\n")).toBeNull();
    expect(httpParse("GET /x HTTP/1.1\r\nBadHeader\r\n\r\n")).toBeNull();
  });

  test("audit regressions: wildcard bound, strict head, backoff, big event", () => {
    // Wildcard rest at/over the 2048 capture bound: no OOB, no match.
    expect(routeMatch(["/files/*"], "/files/" + "a".repeat(2048))?.params["*"]?.length).toBe(2048);
    expect(routeMatch(["/files/*"], "/files/" + "a".repeat(2049))).toBeNull();
    expect(routeMatch(["/files/*"], "/files/" + "a".repeat(3000))).toBeNull();
    expect(routeMatch(["/files/*"], "/files/" + "a".repeat(100))?.params["*"]?.length).toBe(100);
    // Strict HTTP version + digits-only, agreeing Content-Length.
    expect(httpParse("GET /x HTTP/1.!\r\nHost: x\r\n\r\n")).toBeNull();
    expect(httpParse("POST /x HTTP/1.1\r\nContent-Length: +5\r\n\r\n")).toBeNull();
    expect(httpParse("POST /x HTTP/1.1\r\nContent-Length: 5\r\nContent-Length: 6\r\n\r\n")).toBeNull();
    expect(httpParse("POST /x HTTP/1.1\r\nContent-Length: 5\r\nContent-Length: 5\r\n\r\n")?.contentLength).toBe(5);
    // Huge cap/attempt must saturate, never overflow negative.
    const huge = reliability.backoffMs(60, 100, 9_000_000_000_000_000, 7n);
    expect(huge).toBeGreaterThan(0);
    // Event payloads past the old 8192 drop and past 256KiB poll buffer.
    const big = "e".repeat(300_000);
    const seq = nativeEvents.emit("audit.big", big);
    const events = nativeEvents.poll(seq - 1);
    expect(events.some((e) => e.seq === seq && e.payload === big)).toBe(true);
  });

  test("second audit: batch empty/newline values, strict httpParse", () => {
    nativeBatch.cacheSetMany(
      [
        ["audit-empty", ""],
        ["audit-nl", "line1\nline2\n"],
        ["", "empty-key"],
        ["audit-spaces", "value  "],
      ],
      60_000,
    );
    expect(
      nativeBatch.cacheGetMany([
        "audit-empty",
        "audit-nl",
        "",
        "audit-spaces",
        "audit-missing",
      ]),
    ).toEqual(["", "line1\nline2\n", "empty-key", "value  ", null]);
    // CL 0 then CL 5 disagree; extra request-line token; chunked+CL.
    expect(
      httpParse("POST /x HTTP/1.1\r\nContent-Length: 0\r\nContent-Length: 5\r\n\r\n"),
    ).toBeNull();
    expect(httpParse("GET /x HTTP/1.1 extra\r\nHost: x\r\n\r\n")).toBeNull();
    expect(httpParse("GET /x HTTP/1.1\r\nBad : v\r\n\r\n")).toBeNull();
    expect(
      httpParse(
        "POST /x HTTP/1.1\r\nTransfer-Encoding: chunked\r\nContent-Length: 5\r\n\r\n",
      ),
    ).toBeNull();
    const longPath = "/" + "a".repeat(6000);
    expect(httpParse(`GET ${longPath} HTTP/1.1\r\nHost: x\r\n\r\n`)?.path).toBe(
      longPath,
    );
    // Event poll at max seq must not wrap into a full replay.
    expect(nativeEvents.poll(Number.MAX_SAFE_INTEGER)).toEqual([]);
  });
});
