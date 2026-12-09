# gateway Specification

## Purpose

The gateway (`apps/gateway`, Hono on Bun) is the only public entry in production. It serves the API at `/api/*` and the website at `/`, works out who is calling, applies limits, and forwards to the Python API with the shared secret. Quotas and rate limits are specified in `usage-limits`, and sign-in and API keys in `accounts-and-keys`.

## Requirements

### Requirement: Route map

The gateway SHALL forward these routes to the API under `/api`:
- `POST /select` and `POST /instance`;
- `GET /catalog`, `GET /catalog/:candidate_id` and `GET /catalog/:candidate_id/topology`;
- `GET /engines`, `GET /presets`, `GET /features` and `GET /openapi.json`.

It SHALL answer `GET /api/health` itself. Any other `/api/*` path MUST get a JSON 404 and MUST NOT reach the website.

#### Scenario: Unknown API path
- **WHEN** a client requests `GET /api/nope`
- **THEN** the gateway answers 404 with a JSON `detail` and does not proxy to the website

### Requirement: Caller identity

The gateway SHALL identify each caller in this order:
1. an `x-api-key` header, which identifies the key's owner;
2. a signed-in session;
3. otherwise the client IP, as `ip:<address>` on the anonymous tier.

A request with an invalid, revoked or expired key MUST get 401, even when it also carries a valid session cookie.

#### Scenario: Key beats cookie
- **WHEN** a request carries both a valid session cookie for user A and a valid API key of user B
- **THEN** the request is attributed to user B

#### Scenario: Invalid key
- **WHEN** a request carries an unknown `x-api-key` and a valid session cookie
- **THEN** the gateway answers 401 `Invalid, revoked or expired API key`

### Requirement: Forwarding to the API

Forwarded requests SHALL strip hop-by-hop headers, cookies, `x-api-key` and any client-sent gateway headers. They add `X-QRB-Gateway-Secret` and `X-QRB-User-Id` (the caller's identity). Only `content-type`, `cache-control` and `retry-after` are passed back from the response. An unreachable API MUST produce 502 `Upstream API unavailable`. The server idle timeout MUST allow resolves of several minutes (255 s).

#### Scenario: Client spoofs the secret
- **WHEN** a client sends its own `X-QRB-Gateway-Secret` header
- **THEN** the gateway removes it and sends the configured secret instead

#### Scenario: API down
- **WHEN** the Python API cannot be reached
- **THEN** the gateway answers 502 `Upstream API unavailable`

### Requirement: Request body limits

Bodies of resolve requests SHALL be limited to 1 MiB, and larger bodies MUST get 413 before anything is forwarded or charged. A body that is not JSON MUST be forwarded so that the API answers 422.

#### Scenario: Oversized circuit
- **WHEN** `POST /api/select` carries a 2 MiB body
- **THEN** the gateway answers 413 and charges nothing

### Requirement: Client IP resolution

The client IP SHALL be the socket peer address. `X-Forwarded-For` MUST be honoured only when the peer is in `TRUSTED_PROXIES` (default `127.0.0.1, ::1`), walking it from the right to the first untrusted entry. IPv6 clients MUST be bucketed by their /64. Requests with no socket address share one `unknown` bucket. Invalid `TRUSTED_PROXIES` entries MUST fail at startup.

#### Scenario: Spoofed forwarded header
- **WHEN** a client connecting directly (not via a trusted proxy) sends `X-Forwarded-For: 1.2.3.4`
- **THEN** its identity is its own socket address, not 1.2.3.4

#### Scenario: IPv6 rotation
- **WHEN** two requests come from different addresses in the same IPv6 /64
- **THEN** they share one client IP key

### Requirement: Single origin with the website

When `WEB_UPSTREAM_URL` is set, every request that no `/api/*` route matches SHALL be proxied to the Next.js server. Credential and gateway headers MUST be stripped before proxying. When the site is unreachable, the gateway answers 502 `The website is unavailable.`

#### Scenario: Page request
- **WHEN** a browser requests `/bind`
- **THEN** the gateway proxies it to the website server without forwarding `x-api-key`

### Requirement: Development-only CORS

Credentialed CORS SHALL be allowed only for exact origins in `WEB_ORIGINS` (default `http://localhost:3000,http://localhost:3002`), and never in production. Preflights from allowed origins MUST get 204 without consuming any limit. Quota headers, `Retry-After` and `Location` MUST be exposed.

#### Scenario: Production
- **WHEN** `NODE_ENV=production`
- **THEN** no origin gets CORS headers, whatever `WEB_ORIGINS` says

### Requirement: Metrics on a private port

The gateway SHALL expose Prometheus metrics (request counts by matched route, method and status, and request durations) only on a separate listener (`METRICS_PORT`, default 9091), never through the public app. Route labels MUST be route patterns, never raw paths.

#### Scenario: Public scrape attempt
- **WHEN** a client requests `/metrics` on the public port
- **THEN** it is not served there

### Requirement: Async bind submission

`POST /api/binds` SHALL accept the `/select` body, answer 202 with `{id, status: "pending"}`, a `Location` header and `Retry-After: 2`, and resolve the bind in the background. `GET /api/binds/:id` SHALL return `status` (`pending`, `done` or `failed`), submit and finish times, and either the exact `/select` envelope or the error.

#### Scenario: Poll until done
- **WHEN** a client polls a bind that has finished
- **THEN** the response has `status: "done"` and the same envelope `/select` would have returned

### Requirement: Async bind access

Async binds MUST be refused with 401 for keyless callers, MUST be limited to 5 pending per account (429 above that), and are charged like `/select`.

#### Scenario: Keyless caller
- **WHEN** a caller without session or key posts to `/api/binds`
- **THEN** the gateway answers 401 and tells them to sign in or use `POST /api/select`

#### Scenario: Another account's bind
- **WHEN** a user requests `GET /api/binds/:id` for a bind they do not own
- **THEN** the gateway answers 404

### Requirement: Async bind failures

A bind whose upstream answers 5xx, cannot be reached or exceeds 255 s MUST fail and refund its units. A bind whose upstream answers 4xx fails and keeps the charge.

#### Scenario: Unparsable circuit
- **WHEN** the API answers 422 for an async bind
- **THEN** the bind is `failed` with the API's detail, and its units stay charged

#### Scenario: Restart while pending
- **WHEN** the gateway restarts while a bind is pending, and the bind is older than 255 s at startup
- **THEN** the bind is marked failed as interrupted, and its units are refunded
