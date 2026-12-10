# accounts-and-keys Specification

## Purpose

Accounts are optional. Signing in with GitHub or ORCID gives a researcher their own budget, one API key, and a 30-day history of their requests and binds. Admins manage accounts from a protected admin API.

## Requirements

### Requirement: OAuth-only sign-in

The gateway SHALL offer sign-in only through GitHub, ORCID and, when configured, SCORETech Identity, with sessions stored in Postgres under `/api/auth/*`. Email and password, password reset, and email verification routes MUST answer 404. No account MUST be created for keyless callers.

#### Scenario: Password sign-up attempt
- **WHEN** a client posts to `/api/auth/sign-up/email`
- **THEN** the gateway answers 404

#### Scenario: Unknown provider
- **WHEN** a client starts a sign-in with a provider other than `github`, `orcid` or an enabled `scoretech`
- **THEN** the gateway refuses it and creates no user, account or session

### Requirement: Email policy

The auth layer SHALL only ever receive a provider-verified email, or a placeholder unique to the provider account (`<provider>-<accountId>@users.noreply.invalid`). Unverified emails MUST NOT merge accounts. Placeholder emails MUST NOT be shown as real addresses.

#### Scenario: ORCID without email
- **WHEN** a user signs in with ORCID, which returns no email
- **THEN** the account gets a placeholder address, and no other account is merged

#### Scenario: Unverified GitHub email
- **WHEN** GitHub reports an email that is not verified and that matches an existing account
- **THEN** a separate account is created with a placeholder address

#### Scenario: Unverified SCORETech email
- **WHEN** SCORETech returns an email whose `email_verified` is not strictly `true`, and the email matches an existing account
- **THEN** a separate account is created with the address `scoretech-<sub>@users.noreply.invalid`, and no other account is merged

#### Scenario: Verified SCORETech email
- **WHEN** SCORETech returns an email with `email_verified: true` that matches an existing account whose email is verified
- **THEN** the SCORETech identity is linked to that account, and no new user is created

### Requirement: Production configuration fails closed

In production, the gateway MUST fail at startup when `BETTER_AUTH_SECRET` is missing or under 32 characters, when `BETTER_AUTH_URL` is missing or not https, or when GitHub or ORCID OAuth credentials are missing. SCORETech credentials are optional, but setting only one of `SCORETECH_CLIENT_ID` and `SCORETECH_CLIENT_SECRET`, or a `SCORETECH_ISSUER` that is not https, MUST also fail startup. Development MAY use placeholders, with a warning.

#### Scenario: Missing secret in production
- **WHEN** `NODE_ENV=production` and `BETTER_AUTH_SECRET` is unset
- **THEN** the gateway refuses to start

#### Scenario: Half-configured SCORETech in production
- **WHEN** `NODE_ENV=production`, `SCORETECH_CLIENT_ID` is set and `SCORETECH_CLIENT_SECRET` is unset
- **THEN** the gateway refuses to start, naming the missing variable

#### Scenario: SCORETech not configured
- **WHEN** neither `SCORETECH_CLIENT_ID` nor `SCORETECH_CLIENT_SECRET` is set
- **THEN** the gateway starts, and SCORETech is not a sign-in provider

### Requirement: One API key per account

Signed-in users SHALL manage keys through `POST`, `GET` and `DELETE /api/keys`, using a browser session only. Each account MUST hold at most one key, and creating a second gets 409. Key names are 1 to 32 characters. The secret is shown once at creation, and only its hash and first characters are stored. The plugin's own key routes MUST be disabled.

#### Scenario: Second key
- **WHEN** a user who already has a key posts to `/api/keys`
- **THEN** the gateway answers 409 and asks them to revoke the current key first

#### Scenario: Managing keys with a key
- **WHEN** a request to `/api/keys` authenticates only with `x-api-key`
- **THEN** the gateway answers 401

### Requirement: Account activity

For signed-in callers only, the gateway SHALL record each counted request (method, path, source as key or browser, final cost, status, duration). It SHALL also record each successful `/select` in a bind history: the request, a summary of winners, candidate count, feasibility and data source. Keyless callers MUST never be recorded. Activity MUST be deleted after 30 days, and when its user is deleted.

#### Scenario: Keyless request
- **WHEN** a keyless caller resolves a circuit
- **THEN** no request log or bind history row is written

#### Scenario: Retention
- **WHEN** the hourly purge runs
- **THEN** activity older than 30 days is deleted

### Requirement: Activity API

With a browser session only, users SHALL be able to read:
- daily units by source (`/api/usage/daily`);
- the request log (`/api/history/requests`);
- their bind history (`/api/history/binds`), paged by id or downloaded as CSV with `format=csv`;
- one bind with its circuit (`/api/history/binds/:id`).

They SHALL be able to delete one bind or all of them.

#### Scenario: Export
- **WHEN** a user requests `/api/history/binds?format=csv`
- **THEN** the response is a CSV attachment covering the last 30 days

### Requirement: Admin access

`/api/admin/*` SHALL be reachable only from a browser session (never an API key) of a user whose role is `admin`, or whose id is in `QRB_ADMIN_USER_IDS`. Every refusal MUST be a plain 404. Changes MUST also come from a trusted origin (403 otherwise) and from a sign-in made within the last 15 minutes (403 with `reauth: true` otherwise). Admins MUST NOT ban, demote or delete themselves.

#### Scenario: Non-admin probes
- **WHEN** a signed-in non-admin requests `/api/admin/users`
- **THEN** the gateway answers 404

#### Scenario: Stale admin session
- **WHEN** an admin who signed in an hour ago posts a ban
- **THEN** the gateway answers 403 with `reauth: true`

### Requirement: Admin reads

Admins SHALL be able to list and search users, view one user, view 30-day stats, view stored-catalog freshness, and read the audit log. Responses MUST NOT include secrets (key hashes, tokens, provider credentials), and IP addresses MUST be truncated to /24 (IPv4) or /48 (IPv6).

#### Scenario: Session IPs
- **WHEN** an admin views a user whose session came from 203.0.113.7
- **THEN** the address is shown as `203.0.113.0/24`

### Requirement: Admin changes

Admins SHALL be able to:
- ban (with a reason of 1 to 200 characters and an optional 1 to 3650 days) and unban;
- revoke sessions and API keys;
- set or clear a quota override (with a reason);
- set the role to `admin` or `user`;
- delete a user, confirmed by repeating the id.

Banning MUST end the user's sessions and delete their keys. Every successful change MUST write an audit row.

#### Scenario: Delete without confirmation
- **WHEN** an admin deletes a user without `confirm` equal to the user id
- **THEN** the gateway answers 400

#### Scenario: Ban
- **WHEN** an admin bans a user for 7 days with a reason
- **THEN** the user's sessions end, their API keys are deleted, and an audit row is written

### Requirement: SCORETech Identity sign-in

When enabled, the gateway SHALL sign users in with SCORETech Identity through OpenID Connect: the authorization code flow with PKCE (S256), scopes `openid profile email`, and a client secret at the token endpoint. The callback MUST be `<BETTER_AUTH_URL>/api/auth/callback/scoretech`. A SCORETech account MUST be identified by its `sub` only, never by its email.

#### Scenario: Authorization request
- **WHEN** a client starts a SCORETech sign-in
- **THEN** the browser is sent to the issuer's authorization endpoint with `response_type=code`, the configured client id, scope `openid profile email`, a `state`, a `code_challenge` with method `S256`, and the `redirect_uri` `<BETTER_AUTH_URL>/api/auth/callback/scoretech`

#### Scenario: Returning user with a changed email
- **WHEN** a user who signed in with SCORETech before signs in again with the same `sub` and a different email
- **THEN** they are signed into the same account

#### Scenario: Identity from userinfo only
- **WHEN** the token response carries an `id_token` whose claims differ from the issuer's userinfo response
- **THEN** the account's id, name and email come from the userinfo response

#### Scenario: Provider refuses the code
- **WHEN** the token endpoint answers `invalid_grant` or `invalid_client`
- **THEN** no user, account or session is created, and the browser is sent to the error callback with an error code

### Requirement: Enabled provider listing

The gateway SHALL answer `GET /api/auth/providers` without authentication, listing the ids of the sign-in providers it has enabled, in display order: `github`, `orcid`, then `scoretech` when configured. The response MUST NOT include client ids, secrets or issuer URLs.

#### Scenario: SCORETech configured
- **WHEN** SCORETech credentials are set and a client requests `/api/auth/providers`
- **THEN** the response is `{"providers":["github","orcid","scoretech"]}`

#### Scenario: SCORETech not configured
- **WHEN** SCORETech credentials are unset and a client requests `/api/auth/providers`
- **THEN** the response is `{"providers":["github","orcid"]}`
