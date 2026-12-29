import {
  createAuth,
  type AuthStore,
  type AuthUser,
  type AuthSession,
  type AuthIdentity,
  type AuthVerificationToken,
  type AuthPasskeyCredential,
  type AuthApiKey,
} from "../types/auth";
import { db } from "./db";
import { mailer } from "./mail";
import { peerAddress } from "./peer";
import { isExplicitNonProduction } from "../types/env_mode";

// ── Persistent SQLite Auth Store ──────────────────────────────────────────

/** Epoch ms for a stored date value, without allocating a Date. */
function expiryMs(value: unknown): number {
  return value instanceof Date ? value.getTime() : Date.parse(value as string);
}

/*
 * Session+user JOIN, hoisted to constants: the column lists and SQL
 * text were rebuilt (arrays, maps, joins) on every authenticated
 * request. Column lists mirror the users/sessions schema in ./db —
 * keep them in sync when that schema grows, or the JOIN silently
 * returns stale shapes.
 */
const SESSION_COLS = [
  "id", "userId", "sessionTokenHash", "refreshTokenHash",
  "previousRefreshTokenHash", "rotatedAt", "expiresAt", "refreshVersion",
  "deviceId", "deviceName", "userAgent", "ip", "lastSeenAt",
  "lastAuthenticatedAt", "createdAt",
] as const;
const USER_COLS = [
  "id", "email", "passwordHash", "roles", "emailVerified",
  "twoFactorEnabled", "encryptedTwoFactorSecret",
  "twoFactorRecoveryCodes", "credentialVersion", "metadata",
  "createdAt", "updatedAt",
] as const;
const SESSION_USER_SELECT = [
  ...SESSION_COLS.map((c) => `s."${c}" AS "s_${c}"`),
  ...USER_COLS.map((c) => `u."${c}" AS "u_${c}"`),
].join(", ");
const SESSION_USER_SQL_BY_TOKEN =
  `SELECT ${SESSION_USER_SELECT} FROM "sessions" s JOIN "users" u ON u."id" = s."userId" WHERE s."sessionTokenHash" = ? LIMIT 1`;
const SESSION_USER_SQL_BY_ID =
  `SELECT ${SESSION_USER_SELECT} FROM "sessions" s JOIN "users" u ON u."id" = s."userId" WHERE s."id" = ? LIMIT 1`;

/** JSON columns arrive as text on raw rows; parse only when textual. */
function parseJsonColumn(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

export class SQLiteAuthStore implements AuthStore {
  // Users
  async findUserById(id: string): Promise<AuthUser | null> {
    const u = db.users.findById(id);
    return u ? this.toUser(u) : null;
  }

  async findUserByEmail(email: string): Promise<AuthUser | null> {
    const u = db.users.findFirst({
      where: { email: email.toLowerCase().trim() },
    });
    return u ? this.toUser(u) : null;
  }

  async createUser(
    data: Omit<AuthUser, "createdAt" | "updatedAt">,
  ): Promise<AuthUser> {
    const row = db.users.insert({
      ...data,
      email: data.email.toLowerCase().trim(),
    } as any);
    return this.toUser(row);
  }

  async updateUser(id: string, updates: Partial<AuthUser>): Promise<AuthUser> {
    const row = db.users.updateById(id, updates as any);
    if (!row) throw new Error("User not found");
    return this.toUser(row);
  }

  async deleteUser(id: string): Promise<void> {
    db.users.deleteById(id);
  }

  // Sessions
  async createSession(session: AuthSession): Promise<AuthSession> {
    const row = db.sessions.insert(session as any);
    return this.toSession(row);
  }

  async findSessionById(id: string): Promise<AuthSession | null> {
    const s = db.sessions.findById(id);
    if (!s || expiryMs(s.expiresAt) < Date.now()) return null;
    return this.toSession(s);
  }

  async findSessionByTokenHash(tokenHash: string): Promise<AuthSession | null> {
    const s = db.sessions.findFirst({ where: { sessionTokenHash: tokenHash } });
    if (!s || expiryMs(s.expiresAt) < Date.now()) return null;
    return this.toSession(s);
  }

  /**
   * Session + user in ONE query for the getSession hot path (was: session
   * lookup, then user lookup, per authenticated request). Column lists
   * mirror the users/sessions schema in ./db — keep them in sync when
   * that schema grows, or the JOIN silently returns stale shapes.
   */
  async findSessionWithUserByTokenHash(tokenHash: string) {
    return this.findSessionWithUser(SESSION_USER_SQL_BY_TOKEN, tokenHash);
  }

  async findSessionWithUserById(id: string) {
    return this.findSessionWithUser(SESSION_USER_SQL_BY_ID, id);
  }

  private findSessionWithUser(sql: string, value: string) {
    const row = (db as any).rawGet(sql, [value]) as Record<string, any> | null;
    if (!row) return null;
    // Expiry first: an expired session pays no JSON parsing or mapping.
    if (expiryMs(row.s_expiresAt) < Date.now()) return null;

    // Direct row mapping (was: two intermediate row objects built by
    // looping the column lists, then spread-mappers over them). Field
    // conversions match toSession/toUser exactly.
    const session: AuthSession = {
      id: row.s_id,
      userId: row.s_userId,
      sessionTokenHash: row.s_sessionTokenHash,
      refreshTokenHash: row.s_refreshTokenHash ?? undefined,
      previousRefreshTokenHash: row.s_previousRefreshTokenHash ?? undefined,
      rotatedAt: row.s_rotatedAt ? new Date(row.s_rotatedAt) : undefined,
      expiresAt: new Date(row.s_expiresAt),
      refreshVersion: row.s_refreshVersion,
      deviceId: row.s_deviceId ?? undefined,
      deviceName: row.s_deviceName ?? undefined,
      userAgent: row.s_userAgent,
      ip: row.s_ip,
      lastSeenAt: new Date(row.s_lastSeenAt),
      lastAuthenticatedAt: new Date(row.s_lastAuthenticatedAt),
      createdAt: new Date(row.s_createdAt),
    } as AuthSession;
    const user: AuthUser = {
      id: row.u_id,
      email: row.u_email,
      passwordHash: row.u_passwordHash,
      roles: parseJsonColumn(row.u_roles),
      emailVerified: Boolean(row.u_emailVerified),
      twoFactorEnabled: Boolean(row.u_twoFactorEnabled),
      encryptedTwoFactorSecret: row.u_encryptedTwoFactorSecret,
      twoFactorRecoveryCodes: parseJsonColumn(row.u_twoFactorRecoveryCodes),
      credentialVersion: row.u_credentialVersion,
      metadata: parseJsonColumn(row.u_metadata),
      createdAt: new Date(row.u_createdAt),
      updatedAt: new Date(row.u_updatedAt),
    } as AuthUser;
    return { session, user };
  }

  async listSessionsByUserId(userId: string): Promise<AuthSession[]> {
    const rows = db.sessions.findMany({ where: { userId } });
    const now = Date.now();
    return rows.filter((r) => expiryMs(r.expiresAt) > now).map(this.toSession);
  }

  async updateSession(
    id: string,
    updates: Partial<AuthSession>,
  ): Promise<AuthSession> {
    const row = db.sessions.updateById(id, updates as any);
    if (!row) throw new Error("Session not found");
    return this.toSession(row);
  }


  /**
   * Atomic refresh rotation: one conditional UPDATE keyed on the
   * version (and hash) the caller read. Two concurrent refreshes of
   * the same token race here; exactly one matches, the other gets
   * null and is handled as a grace-window retry or a replay.
   */
  async rotateSession(
    id: string,
    expected: { refreshVersion: number; refreshTokenHash?: string },
    updates: Partial<AuthSession>,
  ): Promise<AuthSession | null> {
    const where: Record<string, unknown> = {
      id,
      refreshVersion: expected.refreshVersion,
    };
    if (expected.refreshTokenHash !== undefined) {
      where.refreshTokenHash = expected.refreshTokenHash;
    }
    const { changes } = db.sessions.update({
      where: where as any,
      data: updates as any,
    });
    if (changes !== 1) return null;
    const row = db.sessions.findById(id);
    return row ? this.toSession(row) : null;
  }

  async deleteSession(id: string): Promise<void> {
    db.sessions.deleteById(id);
  }

  async deleteSessionsByUserId(userId: string): Promise<void> {
    db.sessions.delete({ where: { userId } });
  }

  // OAuth Identities
  async findIdentity(
    provider: string,
    providerAccountId: string,
  ): Promise<AuthIdentity | null> {
    const i = db.identities.findFirst({
      where: { provider, providerAccountId },
    });
    return i ? this.toIdentity(i) : null;
  }

  async listIdentitiesByUserId(userId: string): Promise<AuthIdentity[]> {
    return db.identities.findMany({ where: { userId } }).map(this.toIdentity);
  }

  async createIdentity(identity: AuthIdentity): Promise<AuthIdentity> {
    const row = db.identities.insert(identity as any);
    return this.toIdentity(row);
  }

  async deleteIdentity(id: string): Promise<void> {
    db.identities.deleteById(id);
  }

  // Verification & Reset Tokens
  async createToken(
    token: AuthVerificationToken,
  ): Promise<AuthVerificationToken> {
    const row = db.verificationTokens.insert(token as any);
    return this.toToken(row);
  }

  async findTokenByHash(
    tokenHash: string,
    type: AuthVerificationToken["type"],
  ): Promise<AuthVerificationToken | null> {
    const t = db.verificationTokens.findFirst({ where: { tokenHash, type } });
    if (!t || expiryMs(t.expiresAt) < Date.now()) return null;
    return this.toToken(t);
  }

  /**
   * Reads a verification token and removes it in one step.
   *
   * Needed because a token is single-use: find-then-delete left a window where
   * two concurrent requests could both consume the same token.
   */
  async consumeToken(
    tokenHash: string,
    type: AuthVerificationToken["type"],
  ): Promise<AuthVerificationToken | null> {
    const t = db.verificationTokens.findFirst({ where: { tokenHash, type } });
    if (!t || expiryMs(t.expiresAt) < Date.now()) return null;

    // Atomic consume: deleteById returns true only if the row existed.
    // In cluster mode, two workers might both find the token — only the first
    // delete succeeds, the second gets false and returns null (no replay).
    const deleted = db.verificationTokens.deleteById(t.id);
    if (!deleted) return null;

    return this.toToken(t);
  }

  async deleteToken(id: string): Promise<void> {
    db.verificationTokens.deleteById(id);
  }

  async deleteTokensByUserId(
    userId: string,
    type?: AuthVerificationToken["type"],
  ): Promise<void> {
    if (type) {
      db.verificationTokens.delete({ where: { userId, type } });
    } else {
      db.verificationTokens.delete({ where: { userId } });
    }
  }

  /*
   * Expired cleanup as chunked indexed range deletes (expiresAt is
   * indexed in ./db): each statement removes up to a chunk via the
   * index instead of loading every row and deleting one by one. The
   * chunk bound keeps any single write transaction short. Stored
   * expiresAt values are ISO-8601 UTC text (the ORM's date encoding),
   * so the text comparison is chronological. `<=` matches the old
   * per-row check: expiring exactly now is expired.
   */
  private deleteExpiredChunked(table: string, now: Date): number {
    const cutoff = now.toISOString();
    let removed = 0;
    for (;;) {
      const { changes } = (db as any).rawRun(
        `DELETE FROM "${table}" WHERE "id" IN ` +
          `(SELECT "id" FROM "${table}" WHERE "expiresAt" <= ? LIMIT 1000)`,
        [cutoff],
      ) as { changes: number };
      removed += changes;
      if (changes < 1000) return removed;
    }
  }

  async deleteExpiredTokens(now = new Date()): Promise<number> {
    return this.deleteExpiredChunked("verificationTokens", now);
  }

  async deleteExpiredSessions(now = new Date()): Promise<number> {
    return this.deleteExpiredChunked("sessions", now);
  }

  // Passkeys
  async savePasskey(cred: AuthPasskeyCredential): Promise<void> {
    db.passkeys.upsert({
      where: { id: cred.id },
      create: {
        id: cred.id,
        userId: cred.userId,
        name: cred.name ?? "Passkey",
        publicKey: Buffer.from(cred.publicKey).toString("base64"),
        counter: cred.counter,
        transports: cred.transports as any,
        createdAt: cred.createdAt.toISOString(),
      },
      update: {
        counter: cred.counter,
        lastUsedAt: cred.lastUsedAt?.toISOString(),
      },
    });
  }

  async findPasskeyById(id: string): Promise<AuthPasskeyCredential | null> {
    const p = db.passkeys.findById(id);
    return p ? this.toPasskey(p) : null;
  }

  async listPasskeysByUserId(userId: string): Promise<AuthPasskeyCredential[]> {
    return db.passkeys.findMany({ where: { userId } }).map(this.toPasskey);
  }

  async updatePasskey(
    id: string,
    updates: Partial<AuthPasskeyCredential>,
  ): Promise<void> {
    const patch: any = { ...updates };
    if (updates.publicKey)
      patch.publicKey = Buffer.from(updates.publicKey).toString("base64");
    if (updates.lastUsedAt) patch.lastUsedAt = updates.lastUsedAt.toISOString();
    db.passkeys.updateById(id, patch);
  }

  async deletePasskey(id: string): Promise<void> {
    db.passkeys.deleteById(id);
  }

  // API Keys
  async createApiKey(key: AuthApiKey): Promise<AuthApiKey> {
    const row = db.apiKeys.insert(key as any);
    return this.toApiKey(row);
  }

  async findApiKeyByHash(keyHash: string): Promise<AuthApiKey | null> {
    const k = db.apiKeys.findFirst({ where: { keyHash } });
    return k ? this.toApiKey(k) : null;
  }

  async listApiKeysByUserId(userId: string): Promise<AuthApiKey[]> {
    return db.apiKeys.findMany({ where: { userId } }).map(this.toApiKey);
  }

  async updateApiKey(id: string, updates: Partial<AuthApiKey>): Promise<void> {
    db.apiKeys.updateById(id, updates as any);
  }

  async deleteApiKey(id: string): Promise<void> {
    db.apiKeys.deleteById(id);
  }

  // ── Mappers ─────────────────────────────────────────────────────────────

  private toUser(row: any): AuthUser {
    return {
      ...row,
      emailVerified: Boolean(row.emailVerified),
      twoFactorEnabled: Boolean(row.twoFactorEnabled),
      createdAt: new Date(row.createdAt),
      updatedAt: new Date(row.updatedAt),
    };
  }

  private toSession(row: any): AuthSession {
    return {
      ...row,
      // Nullable rotation columns: undefined, not null, and rotatedAt
      // is a Date (the grace-window check calls getTime() on it; the
      // raw string from SQLite would have thrown).
      refreshTokenHash: row.refreshTokenHash ?? undefined,
      previousRefreshTokenHash: row.previousRefreshTokenHash ?? undefined,
      rotatedAt: row.rotatedAt ? new Date(row.rotatedAt) : undefined,
      deviceId: row.deviceId ?? undefined,
      deviceName: row.deviceName ?? undefined,
      expiresAt: new Date(row.expiresAt),
      lastSeenAt: new Date(row.lastSeenAt),
      lastAuthenticatedAt: new Date(row.lastAuthenticatedAt),
      createdAt: new Date(row.createdAt),
    };
  }

  private toIdentity(row: any): AuthIdentity {
    return {
      ...row,
      createdAt: new Date(row.createdAt),
      updatedAt: new Date(row.updatedAt),
    };
  }

  private toToken(row: any): AuthVerificationToken {
    return {
      ...row,
      expiresAt: new Date(row.expiresAt),
    };
  }

  private toPasskey(row: any): AuthPasskeyCredential {
    return {
      id: row.id,
      userId: row.userId,
      name: row.name ?? undefined,
      publicKey: new Uint8Array(Buffer.from(row.publicKey, "base64")),
      counter: row.counter ?? 0,
      transports: row.transports ?? undefined,
      createdAt: new Date(row.createdAt),
      lastUsedAt: row.lastUsedAt ? new Date(row.lastUsedAt) : undefined,
    };
  }

  private toApiKey(row: any): AuthApiKey {
    return {
      ...row,
      expiresAt: row.expiresAt ? new Date(row.expiresAt) : undefined,
      lastUsedAt: row.lastUsedAt ? new Date(row.lastUsedAt) : undefined,
      createdAt: new Date(row.createdAt),
    };
  }
}

// ── Export Initialized Auth Engine ────────────────────────────────────────

const AUTH_SECRET = process.env.AUTH_SECRET;
if (!AUTH_SECRET) {
  // Fail closed: the insecure fallback is explicit development/test
  // only. Unset NODE_ENV used to fall through to it, so a production
  // deploy that forgot both variables signed JWTs with a known secret.
  if (!isExplicitNonProduction()) {
    throw new Error(
      "AUTH_SECRET environment variable is required outside explicit " +
      "development/test (unset NODE_ENV counts as production). " +
      "Generate one with: openssl rand -base64 32, " +
      "or set NODE_ENV=development for local development."
    );
  }
  console.warn(
    "[yatta] WARNING: AUTH_SECRET is not set. Using an insecure development fallback. " +
    "Set AUTH_SECRET in production — never deploy without it."
  );
}

export const auth = createAuth({
  secret: AUTH_SECRET || "dev-only-insecure-fallback-never-use-in-production",
  store: new SQLiteAuthStore(),
  email: {
    mailer,
    appUrl: process.env.APP_URL || "http://localhost:4000",
  },
  passkeys: {
    rpName: "Yatta App",
    rpID: process.env.RP_ID || "localhost",
    origin: process.env.APP_URL || "http://localhost:4000",
  },
  security: {
    /*
     * Without this every request is seen as 127.0.0.1, so the per-IP rate limits
     * become one global limit and a single attacker guessing passwords locks every
     * legitimate user out. The warning was firing on this project's own production
     * boot, which is how it was noticed.
     *
     * Bun keeps the peer address on the server rather than on the Request, so it is
     * recorded in main.ts at the edge and read from here. See func/peer.ts.
     */
    getClientIp: (req) => peerAddress(req),
  },
});
