# http-api Specification

## Purpose

The QRB HTTP API (`apps/api`, FastAPI) exposes the same capabilities as the library and CLI as JSON: catalog reads, instance building, resolving a binding with an explanation of every candidate, presets, features and engines. In production only the gateway calls it.

## Requirements

### Requirement: Gateway secret

Every route except `GET /health` SHALL require the `X-QRB-Gateway-Secret` header to equal `QRB_GATEWAY_SECRET`, compared in constant time, and answer 401 otherwise. When `QRB_GATEWAY_SECRET` is unset, the API MUST reject every request but `/health`, unless `QRB_ALLOW_UNAUTHENTICATED=1` is set.

#### Scenario: Missing secret
- **WHEN** `POST /select` arrives without the gateway secret header and a secret is configured
- **THEN** the API answers 401 `Missing or invalid gateway secret`

#### Scenario: Secret not configured
- **WHEN** `QRB_GATEWAY_SECRET` is unset and `QRB_ALLOW_UNAUTHENTICATED` is not `1`
- **THEN** `GET /catalog` answers 401 and `GET /health` answers 200

### Requirement: Development CORS

Only with `QRB_ALLOW_UNAUTHENTICATED=1` SHALL the API allow credentialed CORS from `WEB_ORIGINS` (default `http://localhost:3000,http://localhost:3002`). Otherwise it MUST send no CORS headers.

#### Scenario: Production
- **WHEN** the dev opt-out is off and a browser sends a preflight from another origin
- **THEN** the API sends no CORS allow headers

### Requirement: Resolve endpoint

`POST /select` SHALL take `circuit_qasm`, `preferences` (`preset`, `weights`, `constraints`, `require_provider`, `pareto`), `shots` (default 1024), `live` (default true), `providers`, `engine_id` and `force_refresh` (default false). It SHALL return the solver's `result` (feasibility, solutions, provenance), `source`, `candidates` and `timings_ms`.

#### Scenario: Successful resolve
- **WHEN** a valid circuit is posted with preset `balanced`
- **THEN** the response has `result.feasibility`, one solution whose binding maps `task` to a candidate id, a `source`, every considered candidate, and timings including `request_total_ms`

### Requirement: Candidate explanation

Each entry in `candidates` SHALL have `candidate_id`, `name`, `provider_id`, `selected`, `features` (raw and normalized, as sent to the solver) and `violated_constraints`. Each violation has `constraint_id`, `feature`, `op`, `value` and the candidate's `actual`. The automatic `num_qubits` check counts as a constraint. Resources dropped for `transpile_error` MUST be listed with their real name, empty features and `excluded_reason`. Resources removed by `require_provider` MUST NOT be listed.

#### Scenario: Infeasible request
- **WHEN** every candidate violates `cost <= 0.01`
- **THEN** `result.feasibility` is INFEASIBLE and each candidate lists the `cost` violation with its actual cost

#### Scenario: Too small device
- **WHEN** a 20-qubit circuit is resolved and a 5-qubit device is in the catalog
- **THEN** that device lists a violation of `feasibility_num_qubits` with `actual = 5`

### Requirement: Data source on every catalog-backed response

Every catalog, instance and select response SHALL carry `source` with `mode` (`live` or `snapshot`), `as_of` and `cache_hit`. For live data, `as_of` is when the data was fetched and `cache_hit` is true when this request did not ask the providers itself. For the snapshot, `as_of` is the snapshot's `captured_at` and `cache_hit` is null.

#### Scenario: Snapshot mode
- **WHEN** a request sets `live: false`
- **THEN** `source.mode` is `snapshot` and `source.as_of` is the snapshot's capture time

### Requirement: Server-chosen snapshot

With `live: false`, the API SHALL read the snapshot at `QRB_SNAPSHOT_PATH` (or the library default). Clients MUST NOT be able to choose a file path.

#### Scenario: Client cannot pick a file
- **WHEN** a request sets `live: false`
- **THEN** the snapshot read is the server's configured file

### Requirement: Instance endpoint

`POST /instance` SHALL take the `/select` body without `engine_id`, build the BIM instance without solving it, and return it with `source` and timings.

#### Scenario: Inspect an instance
- **WHEN** a circuit and preferences are posted to `/instance`
- **THEN** the response's `result` is the BIM instance that `/select` would send to the solver

### Requirement: Error mapping

Circuit source that does not parse SHALL be answered with 422. The detail is the parser's message, or `Could not parse OpenQASM3 circuit (<ErrorClass>)` when that message is empty. QASM text that names an existing file MUST be parsed as source, never read as a path. Failures reading the catalog, building the instance or solving MUST be answered with 502 and the error text.

#### Scenario: Syntax error
- **WHEN** `circuit_qasm` has a syntax error that yields an empty parser message
- **THEN** the API answers 422 with a non-empty detail naming the error class

#### Scenario: Solver unreachable
- **WHEN** the OpenBinding gateway cannot be reached during `/select`
- **THEN** the API answers 502

### Requirement: Catalog list endpoint

`GET /catalog` SHALL list every QPU with candidate id, name, provider, vendor, qubits, queue, status, operational flag, last calibration, and median 2-qubit and readout error. It accepts `live`, a repeatable `provider` and `force_refresh`. A device whose calibration cannot be summarized MUST still be listed, with null medians.

#### Scenario: Malformed calibration
- **WHEN** one device's calibration data cannot be summarized
- **THEN** it is listed with `median_gate_error_2q` and `median_readout_error` set to null

### Requirement: Catalog detail endpoints

`GET /catalog/{candidate_id}` SHALL add native gates, median T1 and T2, and median 1-qubit error. `GET /catalog/{candidate_id}/topology` SHALL return the coupling map with per-qubit and per-coupler errors and 2D layout coordinates. Unknown ids MUST be answered with 404.

#### Scenario: Unknown device
- **WHEN** `GET /catalog/ibm.nonexistent` is requested
- **THEN** the API answers 404 `Unknown candidate_id 'ibm.nonexistent'`

### Requirement: Reference endpoints

The API SHALL serve:
- `GET /presets`: every preset with its weights and constraints;
- `GET /features`: every feature declaration, raw then normalized;
- `GET /engines`: the OpenBinding engines;
- `GET /health`;
- OpenAPI documentation at `/scalar`.

#### Scenario: Presets list
- **WHEN** `GET /presets` is requested
- **THEN** the result includes `balanced`, `nisq-analyzer`, `q-orchestrator` and `mqt-predictor`

### Requirement: Binding log

When a database is configured, each successful `/select` SHALL record the preferences, feasibility, engine, solve time, solutions and full candidate set. Without a database, or when the write fails, the request MUST still succeed.

#### Scenario: Database down
- **WHEN** writing the binding log fails
- **THEN** the error is logged and `/select` still returns its result

### Requirement: Startup warm-up

At startup, the API SHALL fetch the live catalog before accepting requests, unless a fresh stored catalog exists. A failed warm-up MUST NOT prevent startup.

#### Scenario: Warm-up fails
- **WHEN** the providers cannot be reached at startup
- **THEN** the API starts, and the first request fetches live
