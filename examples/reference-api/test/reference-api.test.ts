import { describe, expect, test, afterAll } from "bun:test";
import { readFileSync } from "node:fs";
import { createReferenceApi, ROUTES } from "../src/app";

const spec = JSON.parse(
  readFileSync(new URL("../openapi.json", import.meta.url), "utf8"),
);

describe("openapi parity", () => {
  test("spec paths and app routes describe exactly the same API", () => {
    const specRoutes: string[] = [];
    for (const [path, ops] of Object.entries<any>(spec.paths)) {
      for (const method of Object.keys(ops)) {
        specRoutes.push(`${method.toUpperCase()} ${path}`);
      }
    }
    expect(specRoutes.sort()).toEqual([...ROUTES].sort());
  });

  test("spec is OpenAPI 3.1 with bearer auth", () => {
    expect(spec.openapi).toBe("3.1.0");
    expect(spec.components.securitySchemes.bearerAuth.scheme).toBe("bearer");
  });
});

describe("reference api flow", () => {
  const app = createReferenceApi({ dbPath: ":memory:", jobsPath: ":memory:" });
  afterAll(async () => app.stop());

  const call = (path: string, init: RequestInit = {}) =>
    app.fetch(new Request(`http://localhost${path}`, init));
  const json = (body: unknown, token?: string): RequestInit => ({
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });

  test("health, auth, notes CRUD, export job", async () => {
    const health = await call("/health");
    expect(health.status).toBe(200);
    expect((await health.json()).status).toBe("ok");

    const reg = await call(
      "/auth/register",
      json({ email: "demo@example.com", password: "correct horse battery" }),
    );
    expect(reg.status).toBe(201);
    const { accessToken } = await reg.json();
    expect(typeof accessToken).toBe("string");

    const login = await call(
      "/auth/login",
      json({ email: "demo@example.com", password: "correct horse battery" }),
    );
    expect(login.status).toBe(200);

    const noAuth = await call("/notes");
    expect(noAuth.status).toBe(401);

    const created = await call(
      "/notes",
      json({ title: "First", body: "hello" }, accessToken),
    );
    expect(created.status).toBe(201);
    const note = await created.json();
    expect(note.title).toBe("First");

    const list = await call("/notes", {
      headers: { authorization: `Bearer ${accessToken}` },
    });
    expect((await list.json()).notes.length).toBe(1);

    const patched = await call(`/notes/${note.id}`, {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ title: "Renamed" }),
    });
    expect((await patched.json()).title).toBe("Renamed");

    const exported = await call("/notes/export", json({}, accessToken));
    expect(exported.status).toBe(202);
    const { jobId } = await exported.json();

    let job: any;
    for (let i = 0; i < 50; i++) {
      const res = await call(`/jobs/${jobId}`, {
        headers: { authorization: `Bearer ${accessToken}` },
      });
      job = await res.json();
      if (job.state === "completed") break;
      await Bun.sleep(100);
    }
    expect(job.state).toBe("completed");
    expect(job.result.exported).toBe(1);

    const deleted = await call(`/notes/${note.id}`, {
      method: "DELETE",
      headers: { authorization: `Bearer ${accessToken}` },
    });
    expect(deleted.status).toBe(204);

    const gone = await call(`/notes/${note.id}`, {
      headers: { authorization: `Bearer ${accessToken}` },
    });
    expect(gone.status).toBe(404);
  });
});
