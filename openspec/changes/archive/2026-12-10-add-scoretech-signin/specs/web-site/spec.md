# Spec Delta

## MODIFIED Requirements

### Requirement: Sign-in and account pages

`/signin` SHALL offer GitHub and ORCID, and SCORETech when the gateway lists it as enabled. `/account` SHALL show:
- today's usage against the quota;
- the account's single API key, which can be created (shown once) and revoked;
- daily units by source;
- the request log;
- the bind history, where each bind can be reopened in `/bind`, deleted, or exported as CSV.

#### Scenario: Create a key
- **WHEN** a signed-in user creates an API key
- **THEN** the full key is shown once, and afterwards only its first characters

#### Scenario: SCORETech enabled
- **WHEN** a signed-out visitor opens `/signin` and the gateway lists `scoretech` among its providers
- **THEN** the page shows a "Continue with SCORETech" button after the GitHub and ORCID buttons, and says what QRB receives from SCORETech

#### Scenario: SCORETech disabled
- **WHEN** a signed-out visitor opens `/signin` and the gateway does not list `scoretech`
- **THEN** the page shows only the GitHub and ORCID buttons and does not mention SCORETech

#### Scenario: Signed in with SCORETech
- **WHEN** a user whose account is linked to SCORETech opens `/account`
- **THEN** the header names SCORETech among the providers they signed in with
