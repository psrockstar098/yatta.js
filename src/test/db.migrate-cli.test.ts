// End-to-end tests for scripts/db-migrate.ts, run as a subprocess:
// same-location refusal before opening anything, --tables "" failure,
// --flag=value form, and clean FAILED errors for bad input.
import { describe, it, expect, afterEach } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { createDatabase } from "../types/db";
import { schema } from "./fixtures/migrate-cli-schema";

const SCRIPT = join(import.meta.dir, "../../scripts/db-migrate.ts");
const SCHEMA_FILE = join(import.meta.dir, "fixtures/migrate-cli-schema.ts");

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function freshDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "yatta-db-migrate-cli-"));
  dirs.push(dir);
  return dir;
}

function runCli(dir: string, args: string[]): { status: number | null; out: string } {
  const proc = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: dir, encoding: "utf8" });
  return { status: proc.status, out: `${proc.stdout ?? ""}\n${proc.stderr ?? ""}` };
}

function seed(dir: string, file: string, rows: number): void {
  const db: any = createDatabase({ path: join(dir, file), schema, forceNew: true });
  try {
    for (let i = 1; i <= rows; i++) {
      db.users.insert({ name: `User ${i}`, age: 20 + i });
    }
    db.posts.insert({ title: "Hello", authorId: 1 });
  } finally {
    db.close();
  }
}

function countIn(dir: string, file: string): number {
  const db: any = createDatabase({ path: join(dir, file), schema, forceNew: true });
  try {
    return db.users.count() as number;
  } finally {
    db.close();
  }
}

describe("db-migrate CLI", () => {
  it("refuses the same file as source and target before opening anything", () => {
    const dir = freshDir();
    seed(dir, "app.db", 2);
    const { status, out } = runCli(dir, [
      "--from", "sqlite:./app.db",
      "--to", "sqlite:./app.db",
      "--schema", SCHEMA_FILE,
    ]);
    expect(status).toBe(1);
    expect(out).toMatch(/same .*location|same database/i);
    expect(out).not.toContain("OK:");
    // The refusal comes from the CLI's own pre-open check, not from
    // migrateDatabase after opening: the library's message carries a
    // "migrateDatabase: " prefix, the CLI's does not.
    expect(out).not.toContain("migrateDatabase:");
    // Nothing was wiped: the source rows survive the refused run.
    expect(countIn(dir, "app.db")).toBe(2);
  });

  it("refuses a sqlite->turso pair on the same file before opening anything (#1)", () => {
    const dir = freshDir();
    seed(dir, "app.db", 2);
    const { status, out } = runCli(dir, [
      "--from", "sqlite:./app.db",
      "--to", "turso:file:./app.db",
      "--schema", SCHEMA_FILE,
      "--force",
    ]);
    expect(status).toBe(1);
    expect(out).toMatch(/same .*location|same database/i);
    expect(out).not.toContain("OK:");
    // The refusal comes from the CLI's own pre-open check, not from
    // migrateDatabase after opening: the library's message carries a
    // "migrateDatabase: " prefix, the CLI's does not.
    expect(out).not.toContain("migrateDatabase:");
    // Nothing was wiped: the source rows survive the refused run.
    expect(countIn(dir, "app.db")).toBe(2);
  });

  it("refuses --tables \"\" instead of printing OK for a 0-table run", () => {
    const dir = freshDir();
    seed(dir, "s.db", 2);
    const { status, out } = runCli(dir, [
      "--from", "sqlite:./s.db",
      "--to", "sqlite:./t.db",
      "--schema", SCHEMA_FILE,
      "--tables", "",
    ]);
    expect(status).toBe(1);
    expect(out).not.toContain("OK:");
    expect(out).toMatch(/tables/i);
    expect(countIn(dir, "t.db")).toBe(0);
  });

  it("accepts --flag=value form and copies", () => {
    const dir = freshDir();
    seed(dir, "s.db", 2);
    const { status, out } = runCli(dir, [
      "--from=sqlite:./s.db",
      "--to=sqlite:./t.db",
      `--schema=${SCHEMA_FILE}`,
    ]);
    expect(status).toBe(0);
    expect(out).toContain("OK:");
    expect(countIn(dir, "t.db")).toBe(2);
  });

  it("space-separated flags still copy", () => {
    const dir = freshDir();
    seed(dir, "s.db", 2);
    const { status, out } = runCli(dir, [
      "--from", "sqlite:./s.db",
      "--to", "sqlite:./t.db",
      "--schema", SCHEMA_FILE,
    ]);
    expect(status).toBe(0);
    expect(out).toContain("OK:");
    expect(countIn(dir, "t.db")).toBe(2);
  });

  it("a bad --from value fails cleanly with FAILED, not a stack trace", () => {
    const dir = freshDir();
    const { status, out } = runCli(dir, [
      "--from", "not-a-side",
      "--to", "sqlite:./t.db",
      "--schema", SCHEMA_FILE,
    ]);
    expect(status).toBe(1);
    expect(out).toMatch(/FAILED: expected driver:location/);
    expect(out).not.toMatch(/\n\s+at\s+\S+\s+\(/);
  });
});
