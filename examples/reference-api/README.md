# Yatta JS Reference API

A small, real API built with [Yatta JS](https://yatta.js.org) — the
backend-as-a-server framework for Bun — using only shipped features:

- **Routing** (`yatta.js/api`)
- **Auth** (`yatta.js/auth`) — register/login, bearer tokens
- **Database** (`yatta.js/db`) — per-user notes on the embedded SQLite ORM
- **Jobs** (`yatta.js/jobs`) — `POST /notes/export` queues a background
  job and returns `202`; poll `GET /jobs/{id}` for status and result

Realtime in Yatta is WebSocket/SSE, so it is documented in the spec
description rather than faked as REST endpoints.

## OpenAPI spec

[`openapi.json`](./openapi.json) (OpenAPI 3.1) describes this app exactly —
a parity test asserts the spec and the router never drift. The spec is
published at **https://yatta.js.org/openapi.json**.

## Run it

```bash
bun install
bun run dev        # http://localhost:4000
```

```bash
curl localhost:4000/health
curl -X POST localhost:4000/auth/register \
  -H 'content-type: application/json' \
  -d '{"email":"demo@example.com","password":"correct horse battery"}'
# use the returned accessToken:
curl localhost:4000/notes -H 'authorization: Bearer <token>'
```

## Test / lint

```bash
bun test           # parity + full HTTP flow against in-memory SQLite
bun run lint:spec  # Redocly OpenAPI lint
```

This is a reference/demo API for the framework, not a hosted production
service. Set `AUTH_SECRET` before any real deployment.
