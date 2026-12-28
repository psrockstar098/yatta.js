// Handler module fixture for handlerWorkers tests: worker threads
// import this and run fetch in parallel against the Zig queue.
export function fetch(req: Request): Response | Promise<Response> {
  const url = new URL(req.url);
  if (url.pathname === "/echo") {
    return req.text().then((body) => Response.json({ echo: body }));
  }
  return Response.json({ ok: true, path: url.pathname, worker: true });
}
