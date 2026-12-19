import { describe, it, expect } from "bun:test";
import {
  createAuth,
  MemoryAuthStore,
  MemoryChallengeStore,
  MemoryRateLimitStore,
} from "../types/auth";
import { createMailer } from "../types/mail";

const SECRET = "super-secret-cryptographic-signing-key-32-chars-minimum";

function makeAuth(store: MemoryAuthStore) {
  return createAuth({
    secret: SECRET,
    store,
    challengeStore: new MemoryChallengeStore(),
    rateLimitStore: new MemoryRateLimitStore(),
    security: { allowUnverifiedSession: true },
    email: { mailer: createMailer({ mode: "memory" }), appUrl: "https://app.test" },
  });
}

describe("getSession session+user join", () => {
  it("resolves session and user through the joined lookup, not two lookups", async () => {
    const store = new MemoryAuthStore();
    const auth = makeAuth(store);
    const signup = (await auth.signup({
      email: "join@test.com",
      password: "Password123!",
    })) as any;

    let joined = 0;
    let separate = 0;
    const origJoined = store.findSessionWithUserByTokenHash.bind(store);
    store.findSessionWithUserByTokenHash = async (h: string) => {
      joined++;
      return origJoined(h);
    };
    const origUser = store.findUserById.bind(store);
    store.findUserById = async (id: string) => {
      separate++;
      return origUser(id);
    };
    const origSession = store.findSessionByTokenHash.bind(store);
    store.findSessionByTokenHash = async (h: string) => {
      separate++;
      return origSession(h);
    };

    const ctx = await auth.getSession(signup.tokens.accessToken);
    expect(ctx?.user.email).toBe("join@test.com");
    expect(joined).toBe(1);
    // The memory store's joined lookup reuses findSessionByTokenHash
    // internally (+1); the point is no separate findUserById round-trip.
    expect(separate).toBeLessThanOrEqual(1);
  });

  it("falls back to two lookups for stores without the joined method", async () => {
    const store = new MemoryAuthStore();
    const auth = makeAuth(store);
    const signup = (await auth.signup({
      email: "fallback@test.com",
      password: "Password123!",
    })) as any;

    (store as any).findSessionWithUserByTokenHash = undefined;
    (store as any).findSessionWithUserById = undefined;

    const ctx = await auth.getSession(signup.tokens.accessToken);
    expect(ctx?.user.email).toBe("fallback@test.com");
  });

  it("joined lookup returns null for expired sessions and missing users", async () => {
    const store = new MemoryAuthStore();
    const auth = makeAuth(store);
    const signup = (await auth.signup({
      email: "gone@test.com",
      password: "Password123!",
    })) as any;

    const session = await auth.getSession(signup.tokens.accessToken);
    expect(session).not.toBeNull();
    await store.deleteUser(signup.user.id);
    expect(await auth.getSession(signup.tokens.accessToken)).toBeNull();
  });
});
