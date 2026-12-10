# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
