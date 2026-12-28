// Handler module for the handlerWorkers bench lane: same logic as
// the inline handler in native-server-external.ts, exported so
// worker threads can import it.
export function fetch(req: Request): Response | Promise<Response> {
  const url = new URL(req.url);
  if (url.pathname === "/echo") return req.text().then((b) => new Response(b));
  return Response.json({ ok: true, path: url.pathname, n: 42 });
}
