import { describe, it, expect } from "bun:test";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

import { Observer } from "../types/observe";
import { createDatabase, col } from "../types/db";
import { TEMPLATE_MAIN, devCommandNodeEnv } from "../cli";

/*
 * Observability wiring: the parts between createObserver() and a dashboard
 * that actually shows something.
 *
 * Four proven breaks, each pinned here:
 *
 * 1. The dashboard was development-only in func/observe, the scaffold
 *    template and the playground, while every entrypoint gate let
 *    YATTA_OBSERVE_TOKEN through in production — so the documented
 *    production path passed the gate and got "Dashboard disabled" from the
 *    router. The flag now follows the token; the gate still demands it.
 *    (Black-box proof against the real entrypoint lives in
 *    main_entrypoint.test.ts; the templates are string literals tsc never
 *    sees, so their wiring is pinned by source assertions here.)
 * 2. instrumentDb returned a Proxy for table handles and every caller
 *    discarded attach()'s return value, so the db handle the app held
 *    recorded no db.<table>.<op> spans and no slow queries. It wraps in
 *    place now, like every other subsystem.
 * 3. The scaffold/playground Bun.serve had no idleTimeout, so Bun's ~10s
 *    default killed the dashboard SSE stream between heartbeats.
 * 4. The scaffold/playground instrumented /_yatta/* itself, so dashboard
 *    polls recorded themselves as app transactions. fetch claims observer
 *    routes before the wrapper now, like the framework entrypoint.
 */

const repoRoot = join(import.meta.dir, "..", "..");
const read = (rel: string) => readFileSync(join(repoRoot, rel), "utf8");

describe("DB instrumentation wraps in place", () => {
  it("records table spans on the original handle when attach's return is discarded", () => {
    const observer = new Observer({ service: "wiring-db", tracesSampleRate: 1 });
    const db: any = createDatabase({
      path: ":memory:",
      forceNew: true,
      schema: {
        users: { id: col.uuid(), email: col.text().unique(), name: col.text() },
      },
    });

    // Exactly what attachSubsystems, the scaffold and the playground do:
    // attach, discard the return, keep using the original handle.
    observer.attach("db", db);

    db.users.insert({ email: "a@b.c", name: "A" });
    expect(db.users.findMany()).toHaveLength(1);
    expect(db.table("users").findMany()).toHaveLength(1);
    expect(db("users").findMany()).toHaveLength(1);
    // where() builds; the terminal call spans through findMany.
    expect(db.users.where({ email: "a@b.c" }).all()).toHaveLength(1);
    expect(db.users.count()).toBe(1);

    const names = observer.spans.all().map((s) => s.name);
    expect(names).toContain("db.users.insert");
    expect(names).toContain("db.users.count");
    // One span per findMany call above — repeat access through
    // db.users / db.table() / db() / where().all() must not re-wrap the
    // cached handle and double-record.
    expect(names.filter((n) => n === "db.users.findMany")).toHaveLength(4);
    // Raw SQL still spans through the in-place run() wrap.
    expect(names).toContain("db.query");

    // attach returns the same handle, and the registry holds that handle —
    // no Proxy identity surprises for anyone who does keep the return.
    expect(observer.subsystems.db).toBe(db);

    db.close();
    observer.stop();
  });

  it("records slow queries from table calls on a plain-object db", async () => {
    const observer = new Observer({
      service: "wiring-db-slow",
      tracesSampleRate: 1,
      slowQueryThresholdMs: 1,
    });
    const db: any = {
      users: {
        async findMany() {
          await new Promise((r) => setTimeout(r, 20));
          return [{ id: 1 }];
        },
        insert(row: unknown) {
          return row;
        },
      },
      run(sql: string) {
        return [{ sql }];
      },
    };

    observer.attach("db", db); // discarded, as every caller does

    expect(await db.users.findMany()).toEqual([{ id: 1 }]);
    expect(db.users.insert({ id: 2 })).toEqual({ id: 2 });

    const names = observer.spans.all().map((s) => s.name);
    expect(names).toContain("db.users.findMany");
    expect(names).toContain("db.users.insert");

    const state = await observer.getDeepApplicationState();
    const slow = state.slowQueries.find((q) => q.sql === "users.findMany()");
    expect(slow).toBeDefined();
    expect(slow!.table).toBe("users");
    expect(slow!.durationMs).toBeGreaterThanOrEqual(1);

    observer.stop();
  });

  it("instruments tables first reached through table()/unsafeTable() after attach", async () => {
    const observer = new Observer({ service: "wiring-db-accessor", tracesSampleRate: 1 });
    // Fresh handle per access: only the accessor wrap can instrument these,
    // schema/own-property discovery never sees them.
    const makeTable = () => ({
      findMany: () => [{ id: 1 }],
      insert: (row: unknown) => row,
    });
    const db: any = {
      table: (_name: string) => makeTable(),
      unsafeTable: (_name: string) => makeTable(),
    };

    observer.attach("db", db);

    expect(db.table("audit_log").findMany()).toEqual([{ id: 1 }]);
    expect(db.unsafeTable("events").insert({ id: 3 })).toEqual({ id: 3 });

    const names = observer.spans.all().map((s) => s.name);
    expect(names).toContain("db.audit_log.findMany");
    expect(names).toContain("db.events.insert");

    observer.stop();
  });

  it("still throws table errors to the caller and records them", () => {
    const observer = new Observer({ service: "wiring-db-error", tracesSampleRate: 1 });
    const db: any = {
      users: {
        findMany() {
          throw new Error("table exploded");
        },
        insert(row: unknown) {
          return row;
        },
      },
    };

    observer.attach("db", db);

    expect(() => db.users.findMany()).toThrow("table exploded");
    expect(observer.spans.all().map((s) => s.name)).toContain("db.users.findMany");

    observer.stop();
  });
});

describe("Dashboard follows the observe token", () => {
  const dashboardFlag = /dashboard:\s*\n?\s*process\.env\.NODE_ENV === "development" \|\|\s*\n?\s*Boolean\(process\.env\.YATTA_OBSERVE_TOKEN\)/;

  it("enables the dashboard in production when a token is configured (scaffold template)", () => {
    const cli = read("src/cli.ts");
    const template = cli.split("const TEMPLATE_FUNC_OBSERVE")[1]!.split("\n`;")[0]!;
    expect(template).toMatch(dashboardFlag);
    // The old development-only flag is what made prod+token 404.
    expect(template).not.toContain('dashboard: process.env.NODE_ENV === "development",');
  });

  it("enables the dashboard in production when a token is configured (playground)", () => {
    expect(read("playground/yatta/func/observe.ts")).toMatch(dashboardFlag);
  });

  it("enables the dashboard in production when a token is configured (framework)", () => {
    const funcObserve = read("src/func/observe.ts");
    expect(funcObserve).toContain(
      "isExplicitDevelopment() || Boolean(process.env.YATTA_OBSERVE_TOKEN)",
    );
  });

  it("keeps every entrypoint gate fail-closed without a token", () => {
    // Token enables the dashboard; it does not open it. Each gate must
    // still 404 the whole surface outside development with no token, and
    // demand the token when one is configured.
    for (const source of [TEMPLATE_MAIN, read("playground/yatta/main.ts")]) {
      expect(source).toContain(
        'process.env.NODE_ENV !== "development" && !observeToken',
      );
      expect(source).toContain('req.headers.get("x-yatta-observe-token")');
      expect(source).toContain("observeTokenMatches");
    }
    expect(read("src/main.ts")).toContain(
      'env.NODE_ENV !== "development" && !observeToken',
    );
  });
});

describe("Dev paths work without NODE_ENV set by hand", () => {
  it("yatta dev defaults an unset NODE_ENV to development, explicit values win", () => {
    expect(devCommandNodeEnv(undefined)).toBe("development");
    expect(devCommandNodeEnv("")).toBe("development");
    expect(devCommandNodeEnv("  ")).toBe("development");
    // Explicit production stays production: the dashboard then needs a
    // token, exactly like a deploy. Fail-closed is not overridden by `dev`.
    expect(devCommandNodeEnv("production")).toBe("production");
    expect(devCommandNodeEnv("test")).toBe("test");
    expect(devCommandNodeEnv("development")).toBe("development");
  });

  it("playground dev script loads .env.development like the scaffold", () => {
    const pkg = JSON.parse(read("playground/package.json"));
    expect(pkg.scripts.dev).toContain("--env-file=.env.development");
    expect(existsSync(join(repoRoot, "playground", ".env.development"))).toBe(true);
    expect(read("playground/.env.development")).toContain("NODE_ENV=development");
    // start stays production-like: no env file, no dashboard without token.
    expect(pkg.scripts.start).not.toContain(".env.development");
  });
});

describe("Scaffold and playground servers keep SSE alive and unpolluted", () => {
  const servers: Array<[string, string]> = [
    ["scaffold template", TEMPLATE_MAIN],
    ["playground", read("playground/yatta/main.ts")],
  ];

  for (const [label, source] of servers) {
    it(`${label}: Bun.serve idleTimeout is 255 so SSE survives heartbeats`, () => {
      expect(source).toContain("idleTimeout: 255");
    });

    it(`${label}: observer routes bypass instrumentation`, () => {
      // fetch claims /_yatta/* before the instrumented wrapper runs, so
      // dashboard polls never become app transactions. Pin the order, not
      // just the presence of both pieces.
      const fetchBody = source.split("fetch(req, srv)")[1]!;
      const claim = fetchBody.indexOf("observer.router.matches(url.pathname)");
      const instrumented = fetchBody.indexOf("return instrumented(req)");
      expect(claim).toBeGreaterThan(-1);
      expect(instrumented).toBeGreaterThan(-1);
      expect(claim).toBeLessThan(instrumented);
      expect(fetchBody).toContain("return dispatch(req, srv, url)");
    });
  }
});

describe("Scaffold production boot env", () => {
  it("scaffold template and playground pass subsystemEnv to every subsystem", async () => {
    const { readFileSync } = await import("node:fs");
    const cli = readFileSync(new URL("../cli.ts", import.meta.url), "utf8");
    const playground = readFileSync(new URL("../../playground/yatta/main.ts", import.meta.url), "utf8");
    for (const src of [cli, playground]) {
      expect(src).toContain("const subsystemEnv");
      expect(src).toContain('"AUTH_SECRET"');
      expect(src.split("env: subsystemEnv").length - 1).toBe(8);
    }
  });
});
