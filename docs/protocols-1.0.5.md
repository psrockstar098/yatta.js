# New in 1.0.5: protocols

Seven small pieces with no extra setup. WebDAV requires an admin session and MCP is opt-in (see below).
Full guides with examples live on the docs site (yatta.js.org).

## WebDAV — files over HTTP

Your storage, reachable from any file manager or `curl`.
Backed by the storage engine.

The built-in mount requires a signed-in Yatta session (cookie or
bearer token); unauthenticated requests get 401.
`WEBDAV_ALLOW_ANONYMOUS=1` restores open access as an explicit
opt-in, and `WEBDAV_ENABLED=0` unmounts it.

```bash
curl -X PUT --data-binary @report.pdf -H "Authorization: Bearer <session-token>" http://localhost:4000/dav/report.pdf
curl -X PROPFIND -H "Depth: 1" -H "Authorization: Bearer <session-token>" http://localhost:4000/dav/
```

Methods: OPTIONS, GET, HEAD, PUT, MKCOL, DELETE, MOVE, COPY,
LOCK, UNLOCK, PROPFIND (Depth 0 and 1).

Active content downloads instead of displaying. GET serves images
(PNG, JPEG, GIF, WebP, AVIF, BMP), audio, video, plain text, and JSON
inline; everything else — HTML, SVG, JavaScript, XML — comes back with
`Content-Disposition: attachment` and downloads. A signed-in user can
PUT a file, and serving active content inline would run it
on the app origin. Responses also carry `nosniff` and a sandboxed
`Content-Security-Policy`.

## gRPC-Web — browser calls with protobuf

Single-request, single-reply calls on
`/grpc-web/<Service>/<Method>`. Two services ship built in:
`yatta.Health/Check` and `yatta.Echo/Echo`.

```ts
import { grpcWebCall, encodeStringField } from "yatta.js/grpcweb";

const reply = await grpcWebCall(
  "http://localhost:4000/grpc-web",
  "yatta.Echo",
  "Echo",
  encodeStringField(1, "hello"),
);
```

## DNS over HTTPS — DNS questions over HTTPS

On `/dns-query`. A and AAAA records only. Rate limited per IP
(120/minute by default).

```bash
curl "http://localhost:4000/dns-query?name=example.com&type=A"
```

## WebFinger — who is this account?

On `/.well-known/webfinger`. Only users in the auth store answer.
Rate limited per IP (30/minute by default), since it answers
account-existence questions.

```bash
curl "http://localhost:4000/.well-known/webfinger?resource=acct:ada@example.com"
```

## OAuth 2.0 server — be the login server

Code flow with PKCE, client credentials, refresh tokens (which
rotate). Clients come from the `OAUTH_CLIENTS` environment variable.
Authorize requires user consent by default: opening an authorize
link shows a consent page instead of silently approving it. A
first-party client entry with `"trusted": true` skips the page.

```bash
curl -X POST http://localhost:4000/oauth/token \
  -d grant_type=client_credentials \
  -d client_id=web-app -d client_secret=SECRET
```

## OpenID Connect — proof of who the user is

On top of OAuth. Ask for the `openid` scope and the token reply
also carries a signed `id_token` (RS256).

```bash
curl http://localhost:4000/.well-known/openid-configuration
curl http://localhost:4000/oauth/userinfo \
  -H "Authorization: Bearer ACCESS_TOKEN"
```

## MCP — AI agents use your app

On `/mcp`. An AI client points at your Yatta URL and gets tools
made from your own app: one tool per database collection operation
(`list_posts`, `get_posts`, `create_posts`, `update_posts`,
`delete_posts`) plus one tool per function you register. Off by
default; on with one line: `MCP_ENABLED=1`.

```bash
curl http://localhost:4000/mcp \
  -H "Authorization: Bearer <redacted>" \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

The caller must be signed in (a Yatta session or an OAuth token
from this same server). A caller who is not signed in gets a 401
and learns nothing, not even the tool names. Auth tables (users,
sessions, api keys) are never turned into tools. Signed-in users
get the read tools (`list_*`, `get_*`); the write tools
(`create_*`, `update_*`, `delete_*`) require an admin role or an
`mcp:write` OAuth scope and are not listed for anyone else.
`MCP_ALLOW_WRITE_FOR_ALL=1` explicitly acknowledges write access
for every signed-in user, and `MCP_REQUIRE_ADMIN=1` gates reads
too. Row-level rules still belong in registered functions, which
get the user id and can say no.

## Notes, kept short

- gRPC-Web and DoH have no login of their own. Put them behind your
  own auth before they face the internet. The built-in WebDAV mount
  requires a session unless you opt into anonymous access.
- OAuth codes and tokens live in memory. They do not survive a
  restart, and each server node holds its own.
- OIDC signing keys are made at first use and do not survive a
  restart. Old ID tokens stop verifying after one.
