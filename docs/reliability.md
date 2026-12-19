# Reliability building blocks

Inspired by the direction NestJS took in 2026 (first-party resilience,
idempotency, webhooks, HTTP client and i18n packages), implemented in
Yatta's own style: plain functions and middleware, no decorators, no
new dependencies. Each imports on its own.

## Standard Schema validation

`ctx.json(schema)`, `ctx.formData(schema)`, `ctx.validatedQuery(schema)`
and `ctx.validatedParams(schema)` accept a `.parse()` validator or any
[Standard Schema](https://standardschema.dev) — Zod, Valibot and ArkType
all qualify, sync or async. Failures are `400` with
`errorCode: "VALIDATION_ERROR"`. `HttpError` takes an `errorCode` too:

```ts
throw new HttpError(402, "Pay up", { errorCode: "BILLING_001" });
// → { "error": "Pay up", "errorCode": "BILLING_001" }
```

## Route conflicts and QUERY

Registering a route that duplicates or shadows an earlier one (same
method and shape; parameter names do not tell routes apart) warns by
default. `createAPI({ routeConflictPolicy: "throw" })` fails at
startup, `"allow"` silences it, `onRouteConflict` receives each one.

`api.query(path, handler)` registers the HTTP QUERY method (RFC 10008):
safe and idempotent like GET, with a body like POST — for searches too
complex for a query string.

## Resilience — `yatta.js/resilience`

```ts
import { resilient, CircuitBreaker, Bulkhead } from "yatta.js/resilience";

const breaker = new CircuitBreaker({ failureThreshold: 5, resetMs: 30_000 });
const data = await resilient((signal) => fetch(url, { signal }), {
  timeoutMs: 2_000,
  retry: { attempts: 3 },
  breaker,
  bulkhead: new Bulkhead(20, 50),
  fallback: () => cached,
});
```

`withTimeout`, `retry` (exponential backoff, full jitter),
`CircuitBreaker` and `Bulkhead` also stand alone. State is per-process.
Retry only what is safe to repeat.

## Idempotency — `yatta.js/idempotency`

```ts
import { idempotency } from "yatta.js/idempotency";

api.use(idempotency({ required: true }));
api.post("/orders", createOrder); // retry-safe with Idempotency-Key
```

The handler runs once per key; repeats (including concurrent ones)
replay the stored response with `Idempotency-Replayed: true`. 5xx is
never stored. The default store is in-memory; multi-instance apps
implement `IdempotencyStore` on shared storage.

## Webhooks — `yatta.js/webhooks`

```ts
import { sendWebhook, verifyWebhook } from "yatta.js/webhooks";

await sendWebhook(url, { event: "order.placed" }, { secret, id: eventId });

// receiving: verify against the RAW body, before parsing
if (!verifyWebhook(rawBody, ctx.header("yatta-signature"), secret)) {
  throw new HttpError(401, "Bad signature");
}
```

HMAC-SHA256 over `timestamp.body`, 5-minute replay window, constant-time
compare. Sending retries network errors and 5xx, returns 4xx. Pair
with `yatta.js/outbox` when delivery must survive your restart.

## HTTP client — `yatta.js/http-client`

```ts
import { createHttpClient } from "yatta.js/http-client";

const api = createHttpClient({ baseUrl: "https://api.example.com", timeoutMs: 5_000 });
const user = await api.get<User>("/users/1");
await api.post("/orders", { item: 1 }); // not retried by default
```

Retries repeat only safe/idempotent methods unless you opt in per call.
Non-2xx throws `HttpClientError` with `status` and `body`.

## i18n — `yatta.js/i18n`

```ts
import { createI18n } from "yatta.js/i18n";

const i18n = createI18n({
  fallbackLocale: "en",
  resources: {
    en: { hello: "Hello {name}", items: { one: "{count} item", other: "{count} items" } },
    fr: { hello: "Bonjour {name}" },
  },
});
i18n.t("hello", { name: "Ada" }, i18n.negotiate(ctx.header("accept-language")));
```

Interpolation, `Intl.PluralRules` plurals, `fr-CA → fr → en` fallback
chains and Accept-Language negotiation, no dependency.
