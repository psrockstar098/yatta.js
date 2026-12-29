// core_runtime/moduleGraph.ts

let warnedFallback = false;

/*
 * Host env keys a tenant graph may see. Deliberately small and
 * secret-free: NODE_ENV/YATTA_ENV (mode), TZ and locale (formatting),
 * nothing that can carry a credential or a connection string. A tenant
 * that needs a value (a database URL, an API key) must receive it
 * through its own subsystem `env`, where the deployer opts in per
 * tenant — the host's process.env is never the source.
 */
const TENANT_SAFE_ENV_KEYS = [
  "NODE_ENV",
  "YATTA_ENV",
  "TZ",
  "LANG",
  "LC_ALL",
  "LC_CTYPE",
] as const;

function tenantSafeEnv(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of TENANT_SAFE_ENV_KEYS) {
    const value = process.env[key];
    if (value !== undefined) out[key] = value;
  }
  return out;
}

function isThenable(v: unknown): v is PromiseLike<unknown> {
  return (
    v !== null &&
    (typeof v === "object" || typeof v === "function") &&
    typeof (v as any).then === "function"
  );
}

export class IsolatedAppGraph {
  public readonly id: string;
  private nativeGraph: any = null;
  private exports: any = null;
  private isDisposed = false;
  private inFlightAborts = new Set<(err: Error) => void>();

  constructor(
    id: string,
    private entrypoint: string,
    globals: Record<string, unknown> = {},
    onError?: (err: unknown, kind: string) => void,
  ) {
    this.id = id;

    const BunModuleGraph = (globalThis as any).Bun?.ModuleGraph;
    if (typeof BunModuleGraph === "function") {
      this.nativeGraph = new BunModuleGraph({
        globals: {
          ...globals,
          GRAPH_ID: id,
        },
        onError: (err: unknown, kind: string) => {
          if (onError) onError(err, kind);
          else
            console.error(
              `[ModuleGraph:${this.id} Uncaught Error (${kind})]:`,
              err,
            );
        },
      });
    } else {
      /*
       * Fallback (Bun without ModuleGraph, e.g. 1.4.2): the graph shares
       * this process, so the tenant env the deployer explicitly passed
       * must land on process.env before the entrypoint imports, or a
       * subsystem that re-validates its env (auth needs AUTH_SECRET)
       * fails boot even though the host supplied it. Not isolation —
       * the warning below says so — but explicit env must not vanish.
       */
      const tenantEnv = (globals as any)?.process?.env;
      if (tenantEnv && typeof tenantEnv === "object") {
        for (const [key, value] of Object.entries(tenantEnv)) {
          if (typeof value === "string") process.env[key] = value;
        }
      }
      if (!warnedFallback && process.env.YATTA_FLEET_THREAD !== "1") {
      /*
       * Every fleet worker thread copies this module registry, so without the
       * host-thread check the fallback note prints once per thread — three identical
       * lines for one unavailability. The host print is the one that matters. See
       * src/test/boot_warning.test.ts.
       */
      warnedFallback = true;
        console.warn(
          "[ModuleGraph] Bun.ModuleGraph is unavailable: graphs share one module " +
            "cache and per-tenant globals/env are NOT isolated.",
        );
      }
    }
  }

  public async initialize(): Promise<void> {
    if (this.isDisposed)
      throw new Error(`Cannot initialize disposed graph ${this.id}`);
    if (this.exports) return;

    if (this.nativeGraph) {
      this.exports = await this.nativeGraph.import(this.entrypoint);
    } else {
      this.exports = await import(this.entrypoint);
    }
  }

  /**
   * Runs `action` against the module exports. Sync results are returned
   * directly (no allocation); async results are wrapped so `dispose()` can
   * reject them while still in flight.
   */
  public runSafe<T>(
    action: (moduleExports: any) => Promise<T> | T,
  ): Promise<T> | T {
    if (this.isDisposed) {
      return Promise.reject(new Error(`Graph ${this.id} is already disposed.`));
    }
    const mod = this.exports;
    if (!mod) {
      return Promise.reject(new Error(`Graph ${this.id} is not initialized.`));
    }

    const result = this.nativeGraph
      ? this.nativeGraph.run(() => action(mod))
      : action(mod);

    // Duck-typed: a promise created inside another realm (a separate
    // ModuleGraph global) fails `instanceof Promise`.
    if (!isThenable(result)) return result as T;

    return new Promise<T>((resolve, reject) => {
      const abort = (err: Error) => {
        this.inFlightAborts.delete(abort);
        reject(err);
      };
      this.inFlightAborts.add(abort);
      result.then(
        (v) => {
          this.inFlightAborts.delete(abort);
          resolve(v as T);
        },
        (e) => {
          this.inFlightAborts.delete(abort);
          reject(e);
        },
      );
    });
  }

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;

    const err = new Error(`Graph ${this.id} was disposed.`);
    for (const abort of [...this.inFlightAborts]) abort(err);
    this.inFlightAborts.clear();

    try {
      if (this.nativeGraph) {
        this.nativeGraph.dispose();
      } else if (this.exports && typeof this.exports.dispose === "function") {
        this.exports.dispose();
      }
    } catch (e) {
      console.error(`[ModuleGraph:${this.id}] dispose failed:`, e);
    }

    this.nativeGraph = null;
    this.exports = null;
  }

  public get disposed(): boolean {
    return this.isDisposed;
  }
}

export class ModuleGraphManager {
  private graphs = new Map<string, IsolatedAppGraph>();
  private mounting = new Map<string, Promise<void>>();

  /** Idempotent and safe under concurrent calls for the same id. */
  public mount(
    graphId: string,
    entrypoint: string,
    env: Record<string, string> = {},
  ): Promise<void> {
    if (this.graphs.has(graphId)) return Promise.resolve();

    // Without this, two concurrent mounts both passed the `has` check, both
    // initialised, and the loser's native graph leaked.
    const inflight = this.mounting.get(graphId);
    if (inflight) return inflight;

    const p = this.doMount(graphId, entrypoint, env).finally(() =>
      this.mounting.delete(graphId),
    );
    this.mounting.set(graphId, p);
    return p;
  }

  private async doMount(
    graphId: string,
    entrypoint: string,
    env: Record<string, string>,
  ): Promise<void> {
    // Tenants get an allowlisted slice of the host env, never the whole
    // thing: spreading process.env handed every tenant the host's secrets
    // (DB URLs, signing/storage secrets, API keys). Only non-secret
    // locale/mode variables cross the boundary; everything a tenant
    // needs must come through its own `env` (the subsystem definition),
    // which the deployer chose explicitly, plus TENANT_ID.
    const tenantProcess = Object.create(process, {
      env: {
        value: { ...tenantSafeEnv(), ...env, TENANT_ID: graphId },
        enumerable: true,
      },
    });

    const graph = new IsolatedAppGraph(graphId, entrypoint, {
      process: tenantProcess,
    });

    try {
      await graph.initialize();
    } catch (err) {
      graph.dispose(); // don't leak the native graph of a failed import
      throw err;
    }
    this.graphs.set(graphId, graph);
  }

  /**
   * Sync handlers return directly (no promise hop per task);
   * async handlers return their promise. Callers check thenable.
   */
  public execute(
    graphId: string,
    handlerName: string,
    payload: unknown,
  ): Promise<unknown> | unknown {
    const graph = this.graphs.get(graphId);
    if (!graph) throw new Error(`Graph ${graphId} not found.`);

    return graph.runSafe((mod) => {
      const fn = mod[handlerName];
      // Reject inherited Object.prototype members ("constructor",
      // "toString", ...) so a handler name can't reach built-ins.
      const inheritedBuiltin =
        handlerName in Object.prototype && !Object.hasOwn(mod, handlerName);
      if (typeof fn !== "function" || inheritedBuiltin) {
        throw new Error(
          `Handler '${handlerName}' not found in graph ${graphId}`,
        );
      }
      return fn.call(mod, payload);
    });
  }

  public dispose(graphId: string): void {
    const graph = this.graphs.get(graphId);
    if (graph) {
      graph.dispose();
      this.graphs.delete(graphId);
    }
  }

  public disposeAll(): void {
    for (const [id, graph] of this.graphs.entries()) {
      graph.dispose();
      this.graphs.delete(id);
    }
  }

  public get count(): number {
    return this.graphs.size;
  }
}
