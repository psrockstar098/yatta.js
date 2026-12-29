// Bounded queue + shared deadline timer + low-core topology.
import { describe, expect, test } from "bun:test";
import { FrameworkRuntime, QueueFullError, TaskTimeoutError } from "../../core_runtime";

const fixture = new URL("./fixtures/bench_fixture.ts", import.meta.url);

describe("runtime backpressure/deadlines/topology", () => {
  test("low-core default topology is 1 CPU + 2 IO on 2 cores", () => {
    const rt = new FrameworkRuntime({ silent: true });
    const t = rt.getTopology();
    if (t.cpuCores === 2) {
      expect(t.cpuWorkers).toBe(1);
      expect(t.ioWorkers).toBe(2);
      expect(t.totalWorkers).toBe(3);
    } else if (t.cpuCores < 2) {
      expect(t.cpuWorkers).toBe(1);
      expect(t.ioWorkers).toBe(1);
    } else {
      expect(t.cpuWorkers).toBeGreaterThanOrEqual(1);
      expect(t.ioWorkers).toBeGreaterThanOrEqual(1);
    }
  });

  test("bounded queue rejects with QueueFullError past the bound", async () => {
    const rt = new FrameworkRuntime({
      cpuWorkers: 1, ioWorkers: 1, silent: true, maxQueuedPerWorker: 2,
    });
    await rt.start();
    try {
      const g = await rt.registerSubsystem({
        name: "bp-io", entrypoint: fixture.href, workload: "io",
      });
      // ioSimulation holds slots; flood well past active+queued bound.
      const results = await Promise.allSettled(
        Array.from({ length: 600 }, () => rt.execute(g, "ioSimulation", 50)),
      );
      const full = results.filter(
        (r) => r.status === "rejected" && r.reason instanceof QueueFullError,
      );
      const ok = results.filter((r) => r.status === "fulfilled");
      expect(full.length).toBeGreaterThan(0);
      expect(ok.length).toBeGreaterThan(0);
      expect(ok.length).toBeLessThanOrEqual(502);
    } finally {
      await rt.shutdown();
    }
  }, 30_000);

  test("shared deadline timer still times out slow tasks", async () => {
    const rt = new FrameworkRuntime({
      cpuWorkers: 1, ioWorkers: 1, silent: true, taskTimeoutMs: 60,
    });
    await rt.start();
    try {
      const g = await rt.registerSubsystem({
        name: "dl-io", entrypoint: fixture.href, workload: "io",
      });
      await expect(rt.execute(g, "ioSimulation", 5_000)).rejects.toBeInstanceOf(
        TaskTimeoutError,
      );
      // Fast tasks still succeed after an expiry scan.
      expect(await rt.execute(g, "fastPing", null)).toBe(1);
    } finally {
      await rt.shutdown();
    }
  }, 30_000);
});
