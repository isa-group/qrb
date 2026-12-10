# Proposal

## Why

QRB is deployed by the SCORE group (`qbinder.score.us.es`), and SCORE members and partners already hold a SCORETech Identity account, the group's OpenID Connect sign-in on Keycloak. Today they must use a personal GitHub or ORCID account to get an API key. Adding "Continue with SCORETech" lets them sign in with the institutional identity they already have.

## What Changes

- The gateway gains a third sign-in provider, `scoretech`: OIDC Authorization Code with PKCE (S256) and a confidential client against the issuer `https://identity.score.us.es/identity/auth/realms/score`, with scopes `openid profile email`.
- The provider is **optional**. It is registered only when `SCORETECH_CLIENT_ID` and `SCORETECH_CLIENT_SECRET` are both set. In production, setting only one of the two fails startup. `SCORETECH_ISSUER` overrides the issuer, and must be https.
- The account is keyed on the ScoreTech `sub`, never on email. Email follows the existing email policy: it is kept only when `email_verified` is strictly `true`, and otherwise a `scoretech-<sub>@users.noreply.invalid` placeholder is used, so an unverified address never merges accounts.
- Account linking: `scoretech` joins the trusted providers, so a signed-in user can link it, and a verified email can merge it with an existing account, as for GitHub and ORCID.
- A new public route, `GET /api/auth/providers`, lists the providers that are enabled. `/signin` shows a "Continue with SCORETech" button only when the gateway lists it. Account, admin and copy text name SCORETech wherever they list providers.
- Sign-out stays local to QRB. It does not end the central SCORETech session (no RP-initiated logout).
- Configuration and docs: `.env.example`, `deploy/.env.production.example`, `docker-compose.yml` and `deploy/README.md` cover the new variables, plus the callback URL `https://<host>/api/auth/callback/scoretech` to send to the SCORE team when registering the client.

## Capabilities

### New Capabilities
<!-- none -->

### Modified Capabilities
- `accounts-and-keys`: sign-in providers grow from GitHub and ORCID to include an optional SCORETech Identity. Production config validation covers its partial configuration. The email policy applies to it. A provider listing route is added.
- `web-site`: `/signin` offers SCORETech when the gateway has it enabled.

## Impact

- **Code**: `apps/gateway/src/auth/{config,index}.ts` (new provider config, `PROVIDERS` becomes the enabled set), `apps/gateway/src/app.ts` (providers route), `apps/gateway/test/{auth.test.ts,helpers/providers.ts}` (fake Keycloak), `apps/web/lib/auth.ts`, `apps/web/components/account/{sign-in,account}.tsx`, `apps/web/components/admin/admin.tsx`, and `apps/web/app/signin/page.tsx` metadata.
- **Dependencies**: none new. Better Auth's `genericOAuth` plugin is already in use for ORCID.
- **Database**: no migration. Accounts land in the existing `account` table with `providerId = "scoretech"`.
- **External**: a confidential client registered by the SCORE team for production (`https://qbinder.score.us.es`) only. There is no development client, so local development and CI run with SCORETech off or against the fake Keycloak in the tests.
- **Docs**: SCORETech Identity integration guide, https://sphere-docs.vercel.app/docs/2.0.1/api/scoretech-identity/integration. The service has since moved from `sphere.score.us.es` to `identity.score.us.es`; the guide still shows the old host.
