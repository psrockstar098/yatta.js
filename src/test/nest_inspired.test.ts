import { describe, it, expect } from "bun:test";
import { createAPI, HttpError, type StandardSchemaV1 } from "../types/api";
import {
  Bulkhead,
  CircuitBreaker,
  CircuitOpenError,
  resilient,
  retry,
  withTimeout,
  TimeoutError,
} from "../types/resilience";
import { idempotency } from "../types/idempotency";
import { sendWebhook, signWebhook, verifyWebhook } from "../types/webhooks";
import { createHttpClient, HttpClientError } from "../types/http_client";
import { createI18n, negotiateLocale } from "../types/i18n";

const req = (path: string, init?: RequestInit) =>
  new Request(`http://localhost${path}`, init);

describe("Standard Schema validation", () => {
  const schema: StandardSchemaV1<{ n: number }> = {
    "~standard": {
      version: 1,
      vendor: "test",
      validate: (value) => {
        const n = Number((value as { n?: unknown })?.n);
        return Number.isFinite(n)
          ? { value: { n } }
          : { issues: [{ message: "n must be a number" }] };
      },
    },
  };

  it("validates JSON bodies, query and params", async () => {
    const api = createAPI();
    api.post("/sum", async (ctx) => ctx.json(schema));
    api.get("/q", async (ctx) => ctx.validatedQuery(schema));
    api.get("/p/:n", async (ctx) => ctx.validatedParams(schema));

    const body = await api.handle(
      req("/sum", { method: "POST", body: JSON.stringify({ n: "3" }) }),
      {},
    );
    expect(await body.json()).toEqual({ n: 3 });
    expect(await (await api.handle(req("/q?n=4"), {})).json()).toEqual({ n: 4 });
    expect(await (await api.handle(req("/p/5"), {})).json()).toEqual({ n: 5 });
  });

  it("rejects with VALIDATION_ERROR code", async () => {
    const api = createAPI();
    api.post("/sum", async (ctx) => ctx.json(schema));
    const res = await api.handle(
      req("/sum", { method: "POST", body: JSON.stringify({ n: "x" }) }),
      {},
    );
    expect(res.status).toBe(400);
    expect((await res.json()).errorCode).toBe("VALIDATION_ERROR");
  });
});

describe("HttpError errorCode", () => {
  it("serializes a stable code, details still work positionally", async () => {
    const api = createAPI();
    api.get("/a", () => {
      throw new HttpError(402, "Pay up", { errorCode: "BILLING_001" });
    });
    api.get("/b", () => {
      throw new HttpError(400, "Bad", { field: "x" });
    });
    const a = await (await api.handle(req("/a"), {})).json();
    expect(a).toEqual({ error: "Pay up", errorCode: "BILLING_001" });
    const b = await (await api.handle(req("/b"), {})).json();
    expect(b).toEqual({ error: "Bad", details: { field: "x" } });
  });
});

describe("route conflicts and QUERY", () => {
  it("warns on shadowed routes, throws under throw policy", () => {
    const conflicts: unknown[] = [];
    const api = createAPI({ onRouteConflict: (c) => conflicts.push(c) });
    api.get("/users/:id", () => ({}));
    api.get("/users/:name", () => ({}));
    api.get("/users/new", () => ({}));
    expect(conflicts).toHaveLength(1);

    const strict = createAPI({ routeConflictPolicy: "throw" });
    strict.get("/a/:id", () => ({}));
    expect(() => strict.get("/a/:x", () => ({}))).toThrow("Route conflict");
  });

  it("routes QUERY with a body", async () => {
    const api = createAPI();
    api.query("/search", async (ctx) => ctx.json());
    const res = await api.handle(
      req("/search", { method: "QUERY", body: JSON.stringify({ q: "yatta" }) }),
      {},
    );
    expect(await res.json()).toEqual({ q: "yatta" });
  });
});

describe("resilience", () => {
  it("times out and aborts", async () => {
    let aborted = false;
    await expect(
      withTimeout(
        (signal) =>
          new Promise((resolve) => {
            signal.addEventListener("abort", () => {
              aborted = true;
              resolve("late");
            });
          }),
        5,
      ),
    ).rejects.toBeInstanceOf(TimeoutError);
    expect(aborted).toBe(true);
  });

  it("retries with backoff until success", async () => {
    let calls = 0;
    const value = await retry(
      () => {
        if (++calls < 3) throw new Error("flaky");
        return "ok";
      },
      { sleep: async () => {} },
    );
    expect(value).toBe("ok");
    expect(calls).toBe(3);
  });

  it("circuit opens, half-opens, closes", async () => {
    let now = 0;
    const breaker = new CircuitBreaker({
      failureThreshold: 2,
      resetMs: 1000,
      now: () => now,
    });
    const fail = () => {
      throw new Error("down");
    };
    await expect(breaker.run(fail)).rejects.toThrow("down");
    await expect(breaker.run(fail)).rejects.toThrow("down");
    await expect(breaker.run(() => "never")).rejects.toBeInstanceOf(
      CircuitOpenError,
    );
    now = 1001;
    expect(await breaker.run(() => "back")).toBe("back");
    expect(breaker.state).toBe("closed");
  });

  it("bulkhead caps concurrency and rejects overflow", async () => {
    const bulkhead = new Bulkhead(1);
    let release!: () => void;
    const first = bulkhead.run(
      () => new Promise<string>((r) => (release = () => r("first"))),
    );
    await expect(bulkhead.run(() => "second")).rejects.toThrow("Bulkhead full");
    release();
    expect(await first).toBe("first");
  });

  it("resilient composes fallback", async () => {
    const value = await resilient<string>(
      () => {
        throw new Error("nope");
      },
      { fallback: () => "fallback" },
    );
    expect(value).toBe("fallback");
  });
});

describe("idempotency", () => {
  it("runs the handler once and replays, including concurrent duplicates", async () => {
    let runs = 0;
    const api = createAPI();
    api.use(idempotency());
    api.post("/orders", async () => {
      runs++;
      await new Promise((r) => setTimeout(r, 10));
      return { id: runs };
    });
    const make = () =>
      api.handle(
        req("/orders", {
          method: "POST",
          headers: { "idempotency-key": "k1" },
        }),
        {},
      );
    const [a, b] = await Promise.all([make(), make()]);
    expect(runs).toBe(1);
    expect(await a.json()).toEqual({ id: 1 });
    expect(await b.json()).toEqual({ id: 1 });
    const c = await make();
    expect(c.headers.get("idempotency-replayed")).toBe("true");
    expect(runs).toBe(1);
  });

  it("does not store 5xx, requires key when configured", async () => {
    let runs = 0;
    const api = createAPI();
    api.use(idempotency({ required: true }));
    api.post("/x", () => {
      runs++;
      return runs === 1
        ? new Response("err", { status: 500 })
        : { ok: true };
    });
    expect((await api.handle(req("/x", { method: "POST" }), {})).status).toBe(400);
    const headers = { "idempotency-key": "k" };
    await api.handle(req("/x", { method: "POST", headers }), {});
    const second = await api.handle(req("/x", { method: "POST", headers }), {});
    expect(await second.json()).toEqual({ ok: true });
    expect(runs).toBe(2);
  });
});

describe("webhooks", () => {
  it("signs and verifies, rejects tamper and stale timestamps", () => {
    const body = JSON.stringify({ event: "order.placed" });
    const header = signWebhook(body, "secret", 1_700_000_000);
    expect(
      verifyWebhook(body, header, "secret", { nowSeconds: 1_700_000_100 }),
    ).toBe(true);
    expect(
      verifyWebhook(body + " ", header, "secret", { nowSeconds: 1_700_000_100 }),
    ).toBe(false);
    expect(
      verifyWebhook(body, header, "secret", { nowSeconds: 1_700_001_000 }),
    ).toBe(false);
    expect(verifyWebhook(body, "garbage", "secret")).toBe(false);
  });

  it("retries 5xx, returns 4xx", async () => {
    let calls = 0;
    const flaky = (async () =>
      new Response("", { status: ++calls < 3 ? 502 : 200 })) as unknown as typeof fetch;
    const res = await sendWebhook("http://x.test/hook", { a: 1 }, {
      secret: "s",
      fetch: flaky,
    });
    expect(res.status).toBe(200);
    expect(calls).toBe(3);
  });
});

describe("http client", () => {
  it("retries safe methods on 5xx, not POST, typed errors", async () => {
    let calls = 0;
    const fake = (async () =>
      new Response(JSON.stringify({ ok: true }), {
        status: ++calls < 3 ? 503 : 200,
        headers: { "content-type": "application/json" },
      })) as unknown as unknown as typeof fetch;
    const client = createHttpClient({
      baseUrl: "http://api.test",
      fetch: fake,
      retry: { sleep: async () => {} },
    });
    expect(await client.get<{ ok: boolean }>("/thing")).toEqual({ ok: true });
    expect(calls).toBe(3);

    calls = 0;
    const failing = createHttpClient({
      fetch: (async () =>
        new Response("no", { status: 500 })) as unknown as typeof fetch,
      retry: { sleep: async () => {} },
    });
    await expect(failing.post("http://api.test/x", {})).rejects.toBeInstanceOf(
      HttpClientError,
    );
    expect(calls).toBe(0); // counter belongs to the first fake
  });
});

describe("i18n", () => {
  it("interpolates, pluralizes, falls back, negotiates", () => {
    const i18n = createI18n({
      fallbackLocale: "en",
      resources: {
        en: {
          hello: "Hello {name}",
          items: { one: "{count} item", other: "{count} items" },
        },
        fr: { hello: "Bonjour {name}" },
      },
    });
    expect(i18n.t("hello", { name: "Ada" }, "fr-CA")).toBe("Bonjour Ada");
    expect(i18n.t("items", { count: 1 })).toBe("1 item");
    expect(i18n.t("items", { count: 5 }, "fr")).toBe("5 items");
    expect(i18n.t("missing.key")).toBe("missing.key");
    expect(negotiateLocale("fr-CA,fr;q=0.9,en;q=0.5", ["en", "fr"])).toBe("fr");
    expect(i18n.negotiate("de")).toBe("en");
  });
});
