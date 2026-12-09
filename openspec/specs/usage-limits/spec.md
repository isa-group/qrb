# usage-limits Specification

## Purpose

Protect the providers, the solver and the public deployment with a daily unit budget per caller, sliding-window burst limits and per-IP limits on open routes. Signed-in users get a larger budget of their own.

## Requirements

### Requirement: Request cost

Resolve requests (`POST /api/select`, `/api/instance`, `/api/binds`) SHALL cost 1 unit, or the live-refresh weight (default 5) when the effective `force_refresh` is true. Catalog reads SHALL be free, or cost the weight with a true-ish `force_refresh` query value. A resolve with `live: false` MUST never pay the weight. A `force_refresh` that is not a JSON boolean MUST be charged as true.

#### Scenario: Default resolve
- **WHEN** `POST /api/select` omits `force_refresh`
- **THEN** it costs 1 unit

#### Scenario: Fresh data
- **WHEN** `POST /api/select` sets `force_refresh: true`
- **THEN** it costs 5 units

#### Scenario: Cached catalog read
- **WHEN** `GET /api/catalog` is requested without `force_refresh`
- **THEN** it costs nothing

### Requirement: Daily quota per identity

Each identity SHALL have a daily budget that resets at 00:00 UTC: 50 units for the anonymous tier, shared per IP address, and 200 units for a signed-in account, shared between its session and its API key. The budget MUST be reserved atomically before forwarding, so concurrent requests never exceed it. Over budget, the gateway MUST answer 429 with a `detail` naming the limit and a `Retry-After` until midnight UTC, and forward nothing.

#### Scenario: Anonymous budget exhausted
- **WHEN** a keyless caller with 49 units used today sends a fresh resolve costing 5
- **THEN** the gateway answers 429, with a detail suggesting signing in for an own quota

#### Scenario: Concurrent requests
- **WHEN** two requests race for the last unit
- **THEN** exactly one is admitted

### Requirement: Refund on server failure

Units SHALL be refunded when the upstream answers 5xx, when the gateway's own 502 fires, or when a later handler throws. A 4xx from the upstream MUST keep the charge. Requests rejected before forwarding (401, 413, 429) MUST NOT be charged.

#### Scenario: Provider failure
- **WHEN** `/api/select` is charged 1 unit and the API answers 502
- **THEN** the unit is refunded and `X-Quota-Remaining` reflects the refund

#### Scenario: Bad circuit
- **WHEN** the API answers 422 for an unparsable circuit
- **THEN** the unit stays charged

### Requirement: Quota headers

Every counted request SHALL return `X-Quota-Limit`, `X-Quota-Remaining` (after any refund) and `X-Quota-Reset` (Unix seconds of the next 00:00 UTC).

#### Scenario: Headers present
- **WHEN** a counted resolve succeeds
- **THEN** the response carries all three quota headers

### Requirement: Burst limits

Counted requests SHALL also pass a sliding-window limit stored in Postgres: per 60 s, 10 for anonymous callers, 20 for signed-in sessions and 20 per API key. An API key's requests MUST count only against that key. Free requests MUST NOT count. Rejected requests MUST NOT count, and failed requests are not refunded. Rejections get 429 with `Retry-After` set to when one more request fits.

#### Scenario: Runaway script
- **WHEN** a script sends 25 counted requests in a minute with one API key
- **THEN** requests above 20 get 429, while the owner's browser session is unaffected

### Requirement: Open-route rate limit

Health, catalog, engines, presets, features, usage, history and admin routes SHALL be limited to 60 requests per 60 s per client IP, for every caller.

#### Scenario: Busy shared IP
- **WHEN** one IP makes 61 open-route requests within a minute
- **THEN** the 61st gets 429

### Requirement: Usage endpoint

`GET /api/usage` SHALL return, at no cost and uncached:
- the caller's `tier`, `quota`, `used`, `remaining`, `resetAt` and `secondsUntilReset`;
- the costs per resolve and per live refresh;
- the caller's burst limits;
- for anonymous callers, the quota a signed-in account would get.

#### Scenario: Keyless caller
- **WHEN** a keyless caller requests `/api/usage`
- **THEN** the response shows tier `anonymous`, quota 50 and `signedInQuota` 200

### Requirement: Per-account overrides

An admin-set override SHALL replace a signed-in account's daily units, from 0 to 1,000,000. Keyless identities MUST NOT have overrides.

#### Scenario: Paused account
- **WHEN** an admin sets an account's daily units to 0
- **THEN** its next counted request gets 429

### Requirement: Configuration and log-only mode

Every limit SHALL be configurable through environment variables (`QRB_LIMIT_*`), and invalid values MUST fail at startup with the variable's name. With `QRB_LIMITS_MODE=log`, requests that would be rejected for quota or rate SHALL be logged and let through, and counters still increase. Policy and auth rejections MUST still apply in log mode.

#### Scenario: Log-only rollout
- **WHEN** `QRB_LIMITS_MODE=log` and a caller exceeds its quota
- **THEN** the request is forwarded and a would-reject line is logged
