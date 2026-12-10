# Tasks

## 1. Client registration and endpoint check

- [x] 1.1 Fetch `https://identity.score.us.es/identity/auth/realms/score/.well-known/openid-configuration`. Confirm that `authorization_endpoint`, `token_endpoint` and `userinfo_endpoint` equal `<issuer>/protocol/openid-connect/{auth,token,userinfo}`, that `client_secret_basic` and `S256` are supported, and whether `email_verified` is in `claims_supported`. Record the result in design.md. Done 2026-12-10: paths, auth method and S256 match; `email_verified` is not listed. <!-- triage: ready-for-human -->
  - Blocked by: none
- [x] 1.2 Email the SCORE team (contact in the SCORETech docs' registration template) to request a confidential client for `https://qbinder.score.us.es`, with callback `https://qbinder.score.us.es/api/auth/callback/scoretech` and a test account. Done 2026-12-10: production client issued, no development client. Done when a Client ID and secret are in the production secret store. <!-- triage: ready-for-human -->
  - Blocked by: none

## 2. Gateway configuration

- [x] 2.1 In `apps/gateway/src/auth/config.ts`, add optional `scoretech` to `AuthConfig`, read from `SCORETECH_CLIENT_ID`, `SCORETECH_CLIENT_SECRET` and `SCORETECH_ISSUER` (default is the production realm, https only, trailing slash stripped). A half-set pair is a production problem, and in dev a warning with the provider off. Export `enabledProviders(config)`. Verify with new cases in the `auth configuration` describe block of `test/auth.test.ts`: unset gives `undefined`, half-set in production throws naming the missing variable, an http issuer throws, and `enabledProviders` order is `github, orcid, scoretech`. <!-- triage: ready-for-agent -->
  - Blocked by: none
- [x] 2.2 Document the three variables in `.env.example` and `deploy/.env.production.example` (including the callback URL to register), and pass them through in `docker-compose.yml`. Verify with `docker compose config` showing them on the gateway service. <!-- triage: ready-for-agent -->
  - Blocked by: add-scoretech-signin#2.1

## 3. Gateway provider and route

- [x] 3.1 In `test/helpers/providers.ts`, add a fake Keycloak (`ScoretechIdentity`, a test issuer in `baseConfig`). It serves token (checks Basic auth and the `code_verifier` field, returns a forged `id_token`) and userinfo (`sub`, `name`, `preferred_username`, optional `email`/`email_verified`). Extend `oauth()` to accept `"scoretech"`. Verify that the existing suite still passes with `bun test` in `apps/gateway`. <!-- triage: ready-for-agent -->
  - Blocked by: add-scoretech-signin#2.1
- [x] 3.2 In `apps/gateway/src/auth/index.ts`, add `scoretechConfig()` (genericOAuth, explicit `/protocol/openid-connect/*` endpoints, `pkce: true`, `authentication: "basic"`, scopes `openid profile email`, userinfo-only `getUserInfo` with the name fallback chain and `applyEmailPolicy`). Register it and `trustedProviders` from `enabledProviders(config)`. Verify with tests: the authorize URL has the issuer endpoint, scope, client id, `code_challenge_method=S256` and callback `/api/auth/callback/scoretech`; a sign-in creates a user keyed on `sub`; the same `sub` with a new email signs into the same account; a forged `id_token` email is ignored; an unverified email gets the `scoretech-<sub>@users.noreply.invalid` placeholder and no merge; a verified email matching a verified GitHub account links to it; an `invalid_grant` creates nothing; with SCORETech unconfigured, `provider: "scoretech"` is refused. <!-- triage: ready-for-agent -->
  - Blocked by: add-scoretech-signin#3.1
- [x] 3.3 Add `GET /api/auth/providers` in `apps/gateway/src/app.ts`, before the Better Auth catch-all and behind `openRoute`. Update the GitHub/ORCID mentions in comments in `app.ts`, `admin.ts`, `anonymous.ts` and `auth/index.ts`. Verify with tests for both configured and unconfigured responses, and that the body has only `providers`. <!-- triage: ready-for-agent -->
  - Blocked by: add-scoretech-signin#3.2
- [x] 3.4 Confirm `test("runtime plugin set matches the committed schema")` still passes, so there is no migration. Document the provider in `deploy/README.md` (callback URL, exact-match note, optional configuration, rollback strands SCORETech-only accounts) and in `README.md`'s accounts paragraph. <!-- triage: ready-for-agent -->
  - Blocked by: add-scoretech-signin#3.3

## 4. Web

- [x] 4.1 In `apps/web/lib/auth.ts`, extend `Provider` with `"scoretech"` and add `getProviders()` (calls `/auth/providers`, falls back to `["github", "orcid"]` on any error). Update the header comment. Verify with `bun run typecheck` (or the web package's type check) passing. <!-- triage: ready-for-agent -->
  - Blocked by: add-scoretech-signin#3.3
- [x] 4.2 In `apps/web/components/account/sign-in.tsx`, render buttons from `getProviders()`. Add SCORETech (`IdentificationBadge` icon, "Continue with SCORETech", shares "your SCORETech name and email address"). Build the "QRB receives…" sentence from the enabled list, and show three skeletons while loading only when needed. Update `/signin` metadata in `app/signin/page.tsx`. Verify in the running app: with the gateway configured, three buttons and SCORETech in the facts line; without, exactly today's two buttons and text. <!-- triage: ready-for-agent -->
  - Blocked by: add-scoretech-signin#4.1
- [x] 4.3 Add `scoretech: "SCORETech"` to `PROVIDER_NAME` in `components/account/account.tsx` and `components/admin/admin.tsx`. Include `scoretech` in the admin provider filter (line ~696) and the search placeholder. Verify that `/account` for a SCORETech-linked user reads "Signed in with … SCORETech", and that admin user detail lists it. <!-- triage: ready-for-agent -->
  - Blocked by: add-scoretech-signin#4.1

## 5. End-to-end check

- [x] 5.1 After deploying to `https://qbinder.score.us.es` with the production client from 1.2 (there is no development client, so this is the first real SCORETech sign-in), sign in through SCORETech with the test account: land on `/account`, create and revoke a key, sign out, then sign in again into the same account. Check that `/api/auth/providers` lists `scoretech`. <!-- triage: ready-for-human -->
  - Blocked by: add-scoretech-signin#1.2, add-scoretech-signin#4.2, add-scoretech-signin#4.3

## Workflow follow-up

- Archive the change with the `openspec-archive-change` skill once every task is ticked.
