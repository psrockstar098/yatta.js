# BEAT integration

[BEAT](https://github.com/psrockstar098/BEAT) is a Zig KV / pub-sub /
counter server. Yatta can use one BEAT server as the shared layer
between several Yatta processes or machines:

- **Shared L2 cache** — every instance reads/writes the same entries
  and tag invalidations, instead of per-machine SQLite L2.
- **Cluster event bus** — bus events fan out through BEAT pub/sub
  instead of the in-process hub or a WebSocket mesh.
- **Shared rate limiting** — one atomic counter budget for all
  instances, not one budget per process.

## Setup

The BEAT JS client is an **optional peer dependency** — Yatta installs
and runs without it. Until `beat-js` is on npm, install it from the
BEAT repo:

```sh
bun add ./path/to/BEAT/sdk/js
```

Start a BEAT server (default port 5555), then:

```ts
import { createBeat } from "yatta.js/beat";
import { createCache } from "yatta.js/cache";
import { attachClusterTransport } from "yatta.js/bus-cluster";

const beat = await createBeat({ addr: "127.0.0.1:5555", prefix: "myapp" });

const cache = createCache({ l2Storage: beat.cache });
attachClusterTransport(bus, beat.transport);

const { allowed, remaining } = await beat.rateLimiter.check(
  `ip:${ip}`,
  100,
  60_000,
);
```

Already have a connected client? Pass it in: `createBeat({ client })`.
One handle per process is the intended shape — the client multiplexes
concurrent calls on a single socket.

`prefix` namespaces every key/channel, so several apps can share one
BEAT server. Default is `"yatta"`.

## Live test

The adapter is proven against a real BEAT server (`beat-zig-2.2.1`,
protocol v2) with the real `beat-js` client — cache set/get/TTL/tag
invalidation/clear across two handles, cluster publish/subscribe
across two handles, and shared rate-limit allow/deny/window reset.
The live suite is opt-in so CI without a server skips it:

```sh
# BEAT server running, e.g. beat-zig --port 5555 --data-dir ./beat-data
YATTA_BEAT_LIVE=1 BEAT_ADDR=127.0.0.1:5555 \
BEAT_JS_MODULE=/path/to/BEAT/sdk/js/src/protocol.js \
bun test src/test/beat.test.ts
```

`BEAT_JS_MODULE` points the dynamic import at a BEAT checkout; drop
it once `beat-js` is installed as a package (it is not on npm yet).

## Honest limits

- **Pub/sub is at-most-once.** A slow subscriber is disconnected by
  the server, not buffered forever. Durable events still belong in
  the outbox (`publishDurable`); BEAT is the doorbell.
- **Sizes:** keys ≤ 1024 bytes (prefix included), values ≤ 1 MiB.
  Oversized writes are refused with a clear error before the wire.
- **No SCAN/KEYS in BEAT.** `cleanupExpired()` returns 0 because the
  server expires keys itself. `clear()` removes keys this process
  wrote; other processes' keys under the same prefix survive — use a
  fresh prefix for a hard reset.
- **Rate limiter window** opens on the first request. If that process
  crashes between the counter increment and setting the TTL, the key
  never expires; delete `<prefix>:rl:<key>` to reset it.
- BEAT is pre-1.0. The adapter talks to the protocol v2 client
  surface (`connectV2`); a future BEAT client major may need an
  adapter update.
