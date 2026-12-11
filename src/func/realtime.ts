import { createRealtime } from "../types/realtime";

// The auth engine is imported lazily, inside `authenticate`, not at module
// scope: importing it here pulled the whole auth chain (~260ms of import
// time, measured) into every process that touches realtime — including
// server startup, which imports this module before it serves anything.
// A realtime connection pays one cached dynamic import (~2µs); a server
// that never takes a realtime connection never pays the 260ms.
async function getAuth() {
  return (await import("./auth")).auth;
}

/*
 * Cross-Site WebSocket Hijacking guard (audit 2026-12-11).
 *
 * The default export configured no `allowedOrigins`, and the engine only
 * validates Origin when that list is set — so with cookie auth, any site
 * could open a socket to /realtime from a signed-in victim's browser and
 * the session cookie rode along. (WebSocket has no CORS preflight; the
 * Origin check is the whole defence.)
 *
 * The check lives in `authenticate` rather than in a static
 * `allowedOrigins` list for two reasons: a static list cannot express
 * "same origin as the request" (the host/port are only known per
 * request, and hardcoding localhost:4000 would break every other
 * deployment), and `authenticate` also guards the SSE transport, which
 * the engine's allowedOrigins check does not cover. Allowed origins:
 * the request's own origin, plus APP_URL's origin when APP_URL is set
 * (the public origin behind a proxy that rewrites Host — set APP_URL
 * in that setup, or same-origin browser connections will be refused).
 * A request with no Origin header (non-browser clients) is not a CSWSH
 * vector and still has to pass session auth below. An unparseable
 * Origin fails closed.
 */
export function realtimeOriginAllowed(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  let originUrl: URL;
  try {
    originUrl = new URL(origin);
  } catch {
    return false;
  }
  try {
    if (originUrl.origin === new URL(req.url).origin) return true;
  } catch {
    return false;
  }
  const appUrl = process.env.APP_URL;
  if (appUrl) {
    try {
      return originUrl.origin === new URL(appUrl).origin;
    } catch {
      return false;
    }
  }
  return false;
}

export const realtime = createRealtime<{ userId: string }>({
  /*
   * The default export used to configure no `authenticate` at all, so anyone
   * who could reach `/realtime` got a socket — WebSocket upgrade or SSE —
   * with no proof of who they were, and the echo handler below would talk
   * back to them. The engine only warns about a missing hook; it does not
   * refuse the connection. A Yatta session is the proof: `getSession`
   * accepts the session cookie or a bearer token, and returns null for an
   * unknown, expired or revoked one, which refuses the upgrade (SSE gets
   * 401). `autoRefresh` stays off — this decides who the request is, and a
   * failed refresh must not turn into a second chance at a session. A store
   * error fails closed the same way: no session, no socket.
   *
   * Origin is checked first (see realtimeOriginAllowed above): a cross-origin
   * browser request is refused even with a valid session cookie.
   */
  authenticate: async (req) => {
    if (!realtimeOriginAllowed(req)) return null;
    try {
      const auth = await getAuth();
      const session = await auth.getSession(req, { autoRefresh: false });
      return session ? { userId: session.user.id } : null;
    } catch {
      return null;
    }
  },

  handlers: {
    open(client) {
      console.log(`[realtime] Client connected: ${client.id}`);
    },

    message(client, event, data) {
      client.send(event, data);
    },

    close(client) {
      console.log(`[realtime] Client disconnected: ${client.id}`);
    },
  },
});
