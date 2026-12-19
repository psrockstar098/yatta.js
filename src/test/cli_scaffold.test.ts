import { describe, it, expect, afterAll } from "bun:test";
import { mkdtempSync, rmSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { scaffoldBlockers, scaffoldInto, writeYattaFolder, TEMPLATE_MAIN } from "../cli";

/*
 * `yatta new` produces the first project anyone touches, and it had thirteen
 * unresolved imports.
 *
 * `cmdNew` wrote `TEMPLATE_MAIN` to `src/main.ts` and handed it a package.json whose
 * scripts ran `yatta/main.ts`. That entrypoint's own header says `yatta/main.ts`, and
 * it imports eleven subsystems plus two backend files — none of which `new` wrote. So
 * a fresh project could not typecheck and could not start, and the "Next steps" it
 * printed led straight to the failure.
 *
 * The templates are string literals, so `tsc --noEmit` in this repo never sees them.
 * That is the whole reason this went unnoticed, and the reason these tests exist.
 */

const scratch = mkdtempSync(join(tmpdir(), "yatta-new-"));
const created: string[] = [];

afterAll(() => {
  for (const dir of created) rmSync(dir, { recursive: true, force: true });
  rmSync(scratch, { recursive: true, force: true });
});

/** A fresh project, exactly as `yatta new <name>` would leave it. */
function newProject(name: string): string {
  const dir = join(scratch, name);
  scaffoldInto(dir);
  created.push(dir);
  return dir;
}

/**
 * Every relative import in the project's TypeScript, resolved against the filesystem.
 *
 * This is the check that matters. A scaffold that only fails at runtime is worth
 * catching; one that fails to typecheck is worse, because the first thing a developer
 * runs is usually `check`.
 */
function unresolvedImports(dir: string): string[] {
  const missing: string[] = [];

  const walk = (folder: string): void => {
    for (const entry of require("node:fs").readdirSync(folder, { withFileTypes: true })) {
      if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;

      const path = join(folder, entry.name);

      if (entry.isDirectory()) {
        walk(path);
        continue;
      }

      if (!entry.name.endsWith(".ts")) continue;

      const source = readFileSync(path, "utf8");

      // Bare `yatta/...` specifiers need the dependency linked, which is a separate
      // concern from whether the files this project generates exist.
      for (const match of source.matchAll(/from\s+"(\.[^"]+)"/g)) {
        const specifier = match[1]!;
        const base = join(folder, specifier);
        const found =
          existsSync(base) ||
          existsSync(`${base}.ts`) ||
          existsSync(join(base, "index.ts"));

        if (!found) missing.push(`${path.slice(dir.length + 1)} → ${specifier}`);
      }
    }
  };

  walk(dir);
  return missing;
}

describe("A scaffolded project is complete", () => {
  it("writes the entrypoint where the scripts expect it", () => {
    const dir = newProject("layout");
    const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));

    // The scripts and the file have to agree. They did not: the scripts ran
    // `yatta/main.ts` and the file was written to `src/main.ts`.
    // The dev script opts into development by name (unset NODE_ENV
    // is production-like); the entrypoint follows the env assignment.
    expect(pkg.scripts.dev).toContain("--env-file=.env.development");
    expect(pkg.dependencies["yatta.js"]).toBeDefined();
    const entry = pkg.scripts.dev
      .replace("bun --watch --env-file=.env.development ", "");
    expect(existsSync(join(dir, entry))).toBe(true);
    expect(pkg.scripts.start.replace("bun ", "")).toBe(entry);
  });

  it("places the entrypoint where the template says it goes", () => {
    const dir = newProject("header");

    // The template's first line names its own path. Writing it anywhere else makes the
    // file lie about where it lives.
    const declared = TEMPLATE_MAIN.split("\n")[0]!.replace("// ", "");
    expect(declared).toBe("yatta/main.ts — the server entrypoint.");
    expect(existsSync(join(dir, "yatta", "main.ts"))).toBe(true);
  });

  it("has no unresolved relative imports", () => {
    const dir = newProject("imports");

    // This is the property that was broken. `yatta new` produced thirteen of these.
    expect(unresolvedImports(dir)).toEqual([]);
  });

  it("writes every file the entrypoint imports", () => {
    const dir = newProject("files");

    for (const file of [
      "yatta/main.ts",
      "yatta/backend/routes.ts",
      "yatta/backend/auth.ts",
      "yatta/backend/health.ts",
      "yatta/backend/index.ts",
      "yatta/backend/_router.ts",
      "yatta/func/peer.ts",
      "yatta/func/routerHelper.ts",
      "yatta/func/db.ts",
      "yatta/func/auth.ts",
      "yatta/func/cache.ts",
      "yatta/func/mail.ts",
      "yatta/func/storage.ts",
      "yatta/func/jobs.ts",
      "yatta/func/events.ts",
      "yatta/func/cron.ts",
      "yatta/func/workers.ts",
      "yatta/func/realtime.ts",
      "yatta/func/observe.ts",
    ]) {
      expect(existsSync(join(dir, file))).toBe(true);
    }
  });

  it("ships a working per-client address, so rate limits are per-IP", () => {
    const dir = newProject("peer");

    const main = readFileSync(join(dir, "yatta", "main.ts"), "utf8");
    const auth = readFileSync(join(dir, "yatta", "func", "auth.ts"), "utf8");
    const peer = readFileSync(join(dir, "yatta", "func", "peer.ts"), "utf8");

    /*
     * Without this every request is seen as 127.0.0.1 and the per-IP rate limits
     * collapse into one global limit — so one attacker guessing passwords locks out
     * every legitimate user at once. The framework warns at boot, and the production
     * Docker image logs that warning on every boot. A warning is not a default.
     *
     * The address has to be captured at the edge, because Bun keeps it on the server
     * rather than on the Request, and everything downstream only has the Request.
     */
    expect(auth).toContain("getClientIp: (req) => peerAddress(req)");
    expect(main).toContain("rememberPeerAddress(req, srv.requestIP(req)?.address)");

    // A WeakMap, so entries die with the request instead of accumulating.
    expect(peer).toContain("new WeakMap<Request, string>()");

    // And it must be silent when the address is unknown, rather than inventing one:
    // a route called in process has no peer, and reporting "local" would put every
    // such call in one bucket.
    expect(peer).toMatch(/return addresses\.get\(req\)/);
    expect(peer).not.toContain('?? "127.0.0.1"');
  });

  it("leaves no placeholder behind", () => {
    const dir = newProject("clean");

    // `src/hello.ts` was written next to an entrypoint that needs eleven subsystems —
    // a two-line subsystem beside a broken project.
    expect(existsSync(join(dir, "src"))).toBe(false);
  });
});

describe("`yatta new` and `yatta init` write the same folder", () => {
  it("produces an identical file set either way", () => {
    const viaNew = newProject("same-new");
    const viaInit = join(scratch, "same-init");
    writeYattaFolder(join(viaInit, "yatta"));

    const list = (dir: string): string[] => {
      const out: string[] = [];
      const walk = (folder: string, prefix: string): void => {
        for (const entry of require("node:fs").readdirSync(folder, { withFileTypes: true })) {
          if (entry.name === "node_modules") continue;
          const path = join(folder, entry.name);
          if (entry.isDirectory()) walk(path, `${prefix}${entry.name}/`);
          else out.push(`${prefix}${entry.name}`);
        }
      };
      walk(dir, "");
      return out.sort();
    };

    /*
     * They diverged: `new` wrote two files into `src/`, `init` wrote nineteen into
     * `yatta/`, and both went through the same templates. Two writers over one set of
     * templates is how the entrypoint ended up somewhere its own imports could not
     * reach.
     */
    expect(list(join(viaNew, "yatta"))).toEqual(list(join(viaInit, "yatta")));
  });
});

describe("The run commands find the entrypoint the scaffold wrote", () => {
  it("resolves yatta/main.ts in a project built by yatta new", () => {
    const dir = newProject("run-cmd");

    /*
     * `yatta dev`, `yatta start` and `yatta cluster` hardcoded `src/main.ts`, and every
     * scaffold writes `yatta/main.ts`. So `yatta new app && cd app && yatta dev`
     * answered "No src/main.ts found" — in a project that was sitting right there,
     * correctly scaffolded, whose own package.json `dev` script would have worked.
     *
     * `bun run dev` working while `yatta dev` did not is the worst shape of that bug:
     * two ways of starting the server disagreeing about where the server is.
     */
    expect(existsSync(join(dir, "yatta", "main.ts"))).toBe(true);

    // The CLI's own lookup, not a copy of the rule.
    const cli = readFileSync(new URL("../cli.ts", import.meta.url), "utf8");

    expect(cli).toContain("yatta/main.ts");
    // No hardcoded entrypoint left in the run commands.
    expect(cli).not.toMatch(/\["--watch",\s*"src\/main\.ts"\]/);
    expect(cli).not.toMatch(/\["run",\s*"src\/main\.ts"\]/);
  });

  it("still recognises src/main.ts, which the framework checkout uses", () => {
    const cli = readFileSync(new URL("../cli.ts", import.meta.url), "utf8");

    // `bun run dev` and `yatta check` have to keep working in this repo, whose own
    // entrypoint is `src/main.ts`. Dropping it to fix the scaffold would have traded
    // one broken command for another.
    expect(cli).toContain("src/main.ts");
    expect(existsSync(join(import.meta.dir, "..", "main.ts"))).toBe(true);
  });
});

describe("The scaffolded auth routes handle a second factor", () => {
  const route = readFileSync(new URL("../cli.ts", import.meta.url), "utf8");

  it("does not treat a pending second factor as a session", () => {
    const template = readFileSync(
      new URL("../cli.ts", import.meta.url),
      "utf8",
    ).split("const TEMPLATE_BACKEND_AUTH")[1]!.split("\n`;")[0]!;

    /*
     * `signIn` returns a ticket rather than a session when 2FA is on, and that object
     * has no `cookies`. The route built its response from `result.cookies`
     * unconditionally, so a 2FA user got a 500 from a fresh project.
     */
    expect(template).toContain("isMfaChallenge(result)");
    expect(template).toContain('api.post("/mfa"');
    expect(template).toContain("auth.completeMfa({ ticket, code, recoveryCode");
  });

  it("names the missing response shape", () => {
    // Guard against the helper being deleted while its call site stays.
    expect(route).toContain("function isMfaChallenge(");
  });
});

describe("The scaffolded server gates the observe surface", () => {
  it("fails the /_yatta routes closed outside development without a token", () => {
    // The template used to hand observer.router.handle() every /_yatta request
    // with no gate: the dashboard HTML 404d in production, but /api/* — telemetry,
    // traces, errors, logs, and POSTs that purge jobs and clear caches — answered
    // anyone. The framework's own entrypoint gates them; the scaffold must too.
    // The templates are string literals, so tsc never sees them; this pins the
    // gate's presence the way the import tests pin the file set. The gate logic
    // itself is black-box tested against src/main.ts in main_entrypoint.test.ts.
    expect(TEMPLATE_MAIN).toContain("observeTokenMatches");
    expect(TEMPLATE_MAIN).toContain(
      'process.env.NODE_ENV !== "development" && !observeToken',
    );
    expect(TEMPLATE_MAIN).toContain('req.headers.get("x-yatta-observe-token")');
    expect(TEMPLATE_MAIN).toContain('url.searchParams.get("token")');
    expect(TEMPLATE_MAIN).toContain('import crypto from "node:crypto"');
  });

  it("does not share its port or run Bun dev mode outside development", () => {
    // Same two entrypoint bugs, mirrored in the template: reusePort let a second
    // process silently share the port, and dev mode was on for every NODE_ENV
    // except production. The scaffold is single-node, so the port is not shared.
    expect(TEMPLATE_MAIN).not.toContain("reusePort: true");
    expect(TEMPLATE_MAIN).toContain("reusePort: false");
    expect(TEMPLATE_MAIN).toContain(
      'development: process.env.NODE_ENV === "development"',
    );
  });
});
describe("yatta new . guards", () => {
  it("scaffoldBlockers names the files that would be overwritten", () => {
    const dir = join(scratch, "guarded");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "keep-me" }));
    writeFileSync(join(dir, "tsconfig.json"), "{}");
    mkdirSync(join(dir, "yatta"), { recursive: true });
    writeFileSync(join(dir, "yatta", "main.ts"), "// mine\n");
    created.push(dir);
    expect(scaffoldBlockers(dir)).toEqual(["package.json", "tsconfig.json", "yatta/main.ts"]);
    expect(scaffoldBlockers(join(scratch, "nope"))).toEqual([]);
  });

  it("scaffoldInto refuses to overwrite instead of silently clobbering", () => {
    const dir = join(scratch, "guarded-2");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "keep-me" }));
    created.push(dir);
    expect(() => scaffoldInto(dir)).toThrow(/Refusing to scaffold over existing package\.json/);
    expect(JSON.parse(readFileSync(join(dir, "package.json"), "utf8")).name).toBe("keep-me");
  });
});

describe("ensureTsconfigCompatible preserves comments", () => {
  it("patches lib and paths without stripping user comments", async () => {
    const { ensureTsconfigCompatible } = await import("../cli");
    const dir = join(scratch, "tsconfig-comments");
    mkdirSync(dir, { recursive: true });
    created.push(dir);
    const original = [
      "{",
      '  // My own note about this project.',
      '  "compilerOptions": {',
      '    // Keep strict on.',
      '    "target": "ESNext",',
      '    "lib": ["ESNext"], // trailing comment',
      "  },",
      "}",
      "",
    ].join("\n");
    writeFileSync(join(dir, "tsconfig.json"), original);
    expect(ensureTsconfigCompatible(dir)).toBe(true);
    const patched = readFileSync(join(dir, "tsconfig.json"), "utf8");
    expect(patched).toContain("// My own note about this project.");
    expect(patched).toContain("// Keep strict on.");
    expect(patched).toContain("// trailing comment");
    expect(patched).toContain('"DOM"');
    expect(patched).toContain("undici-types");
    // And the result still parses as JSONC with the settings in place.
    const parsed = Bun.JSON5.parse(patched) as {
      compilerOptions: { lib: string[]; paths: Record<string, string[]> };
    };
    expect(parsed.compilerOptions.lib).toContain("DOM");
    expect(parsed.compilerOptions.paths["undici-types"]).toEqual(["./node_modules/undici-types"]);
  });

  it("leaves an already-compatible tsconfig untouched", async () => {
    const { ensureTsconfigCompatible } = await import("../cli");
    const dir = join(scratch, "tsconfig-ok");
    mkdirSync(dir, { recursive: true });
    created.push(dir);
    const original = JSON.stringify(
      {
        compilerOptions: {
          lib: ["ESNext", "DOM"],
          paths: { "undici-types": ["./node_modules/undici-types"] },
        },
      },
      null,
      2,
    );
    writeFileSync(join(dir, "tsconfig.json"), original);
    expect(ensureTsconfigCompatible(dir)).toBe(false);
    expect(readFileSync(join(dir, "tsconfig.json"), "utf8")).toBe(original);
  });
});
