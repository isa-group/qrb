# web-site Specification

## Purpose

The rest of the website around the bind tool: the landing page, navigation, API reference, team page, sign-in, account page and admin page. It explains what QRB is and how to cite it, without overstating anything.

## Requirements

### Requirement: Landing page claims

The landing page at `/` SHALL explain that QRB turns a circuit and declared preferences into a provably optimal binding across IBM Quantum and Amazon Braket. As evidence it MAY show only:
- RQ1: 6/6 BIM instances match the paper;
- RQ2: the binding was the optimum in 105/105 runs;
- the ICSOC 2026 paper and DOI 10.5281/zenodo.21442195;
- the Apache-2.0 license;
- the frozen snapshot of 2026-07-11.

It MUST NOT show testimonials, logos, user counts or rankings.

#### Scenario: Evidence shown
- **WHEN** a visitor reads the landing page
- **THEN** the only figures are 6/6 and 105/105, with the paper, DOI and license

### Requirement: Selection only in every surface

No page, copy or control SHALL suggest that QRB submits or runs circuits on hardware.

#### Scenario: Shots copy
- **WHEN** a page mentions shots
- **THEN** it says they only estimate cost and nothing is run

### Requirement: Calls to action and navigation

The landing page SHALL offer "Bind a circuit" (to `/bind`, primary), "Explore the API" (to `/docs`) and "Read the paper". The site navigation SHALL link Bind, Catalog, Explore the API and Team, and show the visitor's sign-in status.

#### Scenario: Primary action
- **WHEN** a visitor clicks "Bind a circuit"
- **THEN** they land on `/bind`

### Requirement: Citation

The site SHALL provide BibTeX for the paper, the DOI, the license and links to the paper and repository.

#### Scenario: Cite
- **WHEN** a visitor opens the citation section
- **THEN** a copyable BibTeX entry with DOI 10.5281/zenodo.21442195 is available

### Requirement: CLI not documented

The website MUST NOT mention or document the `qrb` CLI.

#### Scenario: API docs
- **WHEN** a visitor reads `/docs`
- **THEN** only the HTTP API is described

### Requirement: API reference

`/docs` SHALL render the API's OpenAPI document (exported at build time to `/openapi.json`) with Scalar: dark only, curl samples, and no request runner, telemetry or calls to Scalar's own services.

#### Scenario: No outbound calls
- **WHEN** `/docs` loads
- **THEN** no request is made to Scalar's servers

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

### Requirement: Admin page

`/admin` SHALL be usable only by admins signed in through the site. It shows users, stats, catalog freshness and the audit log, and offers the admin operations. Everyone else MUST see only "Not available".

#### Scenario: Non-admin visits
- **WHEN** a signed-in non-admin opens `/admin`
- **THEN** the page shows "Not available"
