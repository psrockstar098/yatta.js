# Protocols: OAuth 2.0 + OpenID Connect

Yatta can be the login server for your other apps. The mount is off
by default: it turns on only when `OAUTH_CLIENTS` holds a non-empty
JSON list of clients, or when you set `OAUTH_ENABLED=1`. An app that
never asked to be a login server exposes no authorize, token,
userinfo, or discovery endpoints.
Full guides with examples live on the docs site (yatta.js.org).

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

## Notes, kept short

- OAuth codes and tokens live in memory. They do not survive a
  restart, and each server node holds its own.
- OIDC signing keys are made at first use and do not survive a
  restart. Old ID tokens stop verifying after one.
