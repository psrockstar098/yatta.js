// Yatta JS reference API — a small, real app built only from shipped
// Yatta 1.0.6 features: routing (yatta.js/api), embedded SQLite ORM
// (yatta.js/db), auth (yatta.js/auth) and the job queue (yatta.js/jobs).
//
// This is the application described by ../openapi.json, published at
// https://yatta.js.org/openapi.json. It is a reference/demo API for the
// framework, not a hosted production service. Realtime in Yatta is
// WebSocket/SSE, so it is documented in the spec description rather
// than faked as REST endpoints.

import { createAPI, API, HttpError } from "yatta.js/api";
import { createDatabase, col } from "yatta.js/db";
import { createAuth } from "yatta.js/auth";
import { createJobs, SQLiteJobStore } from "yatta.js/jobs";

export const VERSION = "1.0.0";

/** Every route this app serves, in OpenAPI path form. The parity test
 *  asserts this list and openapi.json describe exactly the same API. */
export const ROUTES = [
  "GET /health",
  "POST /auth/register",
  "POST /auth/login",
  "GET /notes",
  "POST /notes",
  "GET /notes/{id}",
  "PATCH /notes/{id}",
  "DELETE /notes/{id}",
  "POST /notes/export",
  "GET /jobs/{id}",
] as const;

const schema = {
  notes: {
    id: col.id(),
    ownerId: col.text(),
    title: col.text(),
    body: col.text(),
    createdAt: col.createdAt(),
    updatedAt: col.updatedAt(),
  },
};

export interface ReferenceApiOptions {
  /** SQLite file for notes. ":memory:" in tests. */
  dbPath?: string;
  /** SQLite file for the job queue. ":memory:" in tests. */
  jobsPath?: string;
  /** Auth signing secret. Set AUTH_SECRET in real deployments. */
  authSecret?: string;
}

function errorBody(code: string, message: string) {
  return { error: { code, message } };
}

function requireString(body: any, field: string): string {
  const value = body?.[field];
  if (typeof value !== "string" || value.trim() === "") {
    throw new HttpError(400, `\`${field}\` is required`);
  }
  return value;
}

export function createReferenceApi(options: ReferenceApiOptions = {}) {
  const db = createDatabase({
    path: options.dbPath ?? "Database/reference-api.db",
    schema,
  });
  const auth = createAuth({
    secret:
      options.authSecret ??
      process.env.AUTH_SECRET ??
      "dev-only-secret-change-me-please-32ch",
    // Demo convenience: no mailer is configured, so registration returns
    // a session immediately instead of requiring email verification.
    // A production app should configure email and drop this.
    security: { allowUnverifiedSession: true },
  });
  const jobStore = new SQLiteJobStore(
    options.jobsPath ?? "Database/reference-jobs.db",
  );
  const jobs = createJobs({ store: jobStore });

  // The export job: counts the owner's notes and "exports" them.
  // A real app would write a file / send mail here; the reference API
  // returns the summary as the job result so GET /jobs/{id} is useful.
  jobs.handle("notes.export", async (ctx: any) => {
    const mine = await db.notes.findMany({
      where: { ownerId: ctx.data.ownerId },
    });
    return { exported: mine.length, format: ctx.data.format ?? "json" };
  });
  const worker = jobs.worker();

  const api = createAPI("");

  api.get("/health", async () =>
    API.json({ status: "ok", version: VERSION }),
  );

  api.post("/auth/register", async (ctx) => {
    const body = await ctx.json();
    const email = requireString(body, "email");
    const password = requireString(body, "password");
    const result: any = await auth.signUp({ email, password, req: ctx.req });
    if (!result.tokens) {
      return API.json(errorBody("verification_required", "Email verification required"), {
        status: 202,
      });
    }
    return API.json(
      {
        user: { id: result.user.id, email: result.user.email },
        accessToken: result.tokens.accessToken,
        tokenType: "Bearer",
        expiresIn: result.tokens.expiresIn,
      },
      { status: 201 },
    );
  });

  api.post("/auth/login", async (ctx) => {
    const body = await ctx.json();
    const email = requireString(body, "email");
    const password = requireString(body, "password");
    const result: any = await auth.signIn({ email, password, req: ctx.req });
    if (!result.tokens) {
      return API.json(errorBody("mfa_required", "Two-factor code required"), {
        status: 401,
      });
    }
    return API.json({
      user: { id: result.user.id, email: result.user.email },
      accessToken: result.tokens.accessToken,
      tokenType: "Bearer",
      expiresIn: result.tokens.expiresIn,
    });
  });

  async function ownNote(ctx: any) {
    const user = await auth.requireUser(ctx.req);
    const note = await db.notes.findById(ctx.params.id);
    // Same 404 for missing and not-yours: ownership is not leaked.
    if (!note || note.ownerId !== user.id) {
      throw new HttpError(404, "Note not found");
    }
    return { user, note };
  }

  api.get("/notes", async (ctx) => {
    const user = await auth.requireUser(ctx.req);
    const notes = await db.notes.findMany({ where: { ownerId: user.id } });
    return API.json({ notes });
  });

  api.post("/notes", async (ctx) => {
    const user = await auth.requireUser(ctx.req);
    const body = await ctx.json();
    const title = requireString(body, "title");
    const noteBody = typeof body?.body === "string" ? body.body : "";
    const note = await db.notes.insert({
      ownerId: user.id,
      title,
      body: noteBody,
    });
    return API.json(note, { status: 201 });
  });

  // Registered before /notes/:id so "export" is never read as an id.
  api.post("/notes/export", async (ctx) => {
    const user = await auth.requireUser(ctx.req);
    const job = await jobs.enqueue("notes.export", { ownerId: user.id });
    return API.json({ jobId: job.id, state: job.state }, { status: 202 });
  });

  api.get("/notes/:id", async (ctx) => {
    const { note } = await ownNote(ctx);
    return API.json(note);
  });

  api.patch("/notes/:id", async (ctx) => {
    const { note } = await ownNote(ctx);
    const body = await ctx.json();
    const patch: Record<string, string> = {};
    if (typeof body?.title === "string") patch.title = body.title;
    if (typeof body?.body === "string") patch.body = body.body;
    if (Object.keys(patch).length === 0) {
      throw new HttpError(400, "Nothing to update: send `title` and/or `body`");
    }
    const updated = await db.notes.updateById(note.id, patch);
    return API.json(updated);
  });

  api.delete("/notes/:id", async (ctx) => {
    const { note } = await ownNote(ctx);
    await db.notes.deleteById(note.id);
    return new Response(null, { status: 204 });
  });

  api.get("/jobs/:id", async (ctx) => {
    const user = await auth.requireUser(ctx.req);
    const job: any = await jobStore.getJob(ctx.params.id);
    if (!job || job.data?.ownerId !== user.id) {
      throw new HttpError(404, "Job not found");
    }
    return API.json({
      id: job.id,
      state: job.state,
      progress: job.progress,
      result: job.result ?? null,
    });
  });

  return {
    api,
    db,
    auth,
    jobs,
    /** Fetch handler, so tests and Bun.serve share one entry point. */
    fetch: (req: Request) => api.handle(req, {}),
    async stop() {
      await jobs.stopAll().catch(() => {});
      worker?.stop?.().catch?.(() => {});
    },
  };
}
