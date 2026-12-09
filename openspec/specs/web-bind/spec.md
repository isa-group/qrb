# web-bind Specification

## Purpose

The bind workspace at `/bind` is the website's main tool. A researcher enters an OpenQASM 3 circuit, declares an objective and constraints or starts from a preset, resolves through the API, and inspects the binding against the full candidate set, including why the others lost or were excluded. It always uses live data and never implies that anything is run.

## Requirements

### Requirement: Inputs

The workspace SHALL offer:
- a circuit editor, prefilled with a 3-qubit GHZ sample, that can also open a `.qasm` file;
- a preset picker;
- weights as independent 0–100 importances over the objective features;
- yes/no requirements and numeric bounds over constraint features;
- a provider choice (Any, IBM Quantum or Amazon Braket);
- a Pareto toggle;
- shots (default 1024);
- a switch to fetch fresh provider data.

Features and presets MUST be loaded from the API (`/features`, `/presets`).

#### Scenario: Preset fills the form
- **WHEN** the user picks `NISQ Analyzer`
- **THEN** the weights show the preset's percentages, and `operational` and `depth_feasible` appear as requirements

### Requirement: Weight normalization in the request

The request SHALL send each weight as its share of the total importance, in hundredths with largest-remainder rounding, so the weights sum to exactly 1. Zero-importance features MUST be left out.

#### Scenario: Two equal weights
- **WHEN** the user gives cost 50 and queue 50 and leaves fidelity at 0
- **THEN** the request has weights `{cost: 0.5, queue: 0.5}` and no `expected_fidelity`

### Requirement: Client-side validation

Before solving, the workspace SHALL require a non-empty circuit, at least one weight above zero, whole-number shots of at least 1, and numeric bounds within each feature's valid range. It shows the errors at their inputs and does not send the request.

#### Scenario: Bound out of range
- **WHEN** the user sets `expected_fidelity >= 2`
- **THEN** the bound shows `Must be between 0 and 1.` and nothing is sent

### Requirement: Live data only

Every bind SHALL request `live: true`. The workspace MUST NOT fall back to the snapshot on its own. By default it uses the stored catalog, and the fresh-data switch sends `force_refresh: true`.

#### Scenario: Providers unreachable
- **WHEN** the API answers 502 because live data is unavailable
- **THEN** the workspace shows an error that says so, keeps every input and offers a retry

### Requirement: Solving state

While solving, the workspace SHALL show the elapsed seconds, let the user cancel (which aborts the request and returns to idle), and keep the inputs editable.

#### Scenario: Cancel
- **WHEN** the user presses Cancel during a solve
- **THEN** the request is aborted and the results return to the idle state

### Requirement: Result view

A finished bind SHALL show:
- the binding (or every non-dominated binding in Pareto mode);
- every candidate with its features, selection, violated constraints and exclusion reason;
- the data source, with live or snapshot, the as-of time and whether it was a cache hit;
- a "Copy as curl" of the exact request.

An infeasible result MUST be shown as a primary outcome, listing the constraint that excluded each candidate.

#### Scenario: Infeasible
- **WHEN** no candidate satisfies the constraints
- **THEN** the view lists every candidate with the constraint it violated and its actual value, rather than a generic error

### Requirement: Error states

The workspace SHALL show a 422 parser message at the circuit input. For a 429 it SHALL say whose daily budget ran out (the account or the address) and when it resets, and offer sign-in to keyless users. It SHALL show a distinct message when the API is unreachable, and a retry for other failures.

#### Scenario: Quota exhausted while signed out
- **WHEN** a keyless user gets 429
- **THEN** the workspace says the address's daily budget resets at the given time, and offers signing in for a larger budget

### Requirement: Deep links

`/bind` SHALL accept:
- `?preset=<id>`;
- `?weights=feature:value,...` (non-negative numbers);
- `?provider=ibm|braket`;
- `?bind=<id>`, which reopens a bind stored on the signed-in account with its circuit, preferences and shots, unsolved.

Reopening a bind that is no longer stored MUST say binds are kept 30 days. Reopening while signed out MUST ask the user to sign in.

#### Scenario: Reopen an expired bind
- **WHEN** the user opens `/bind?bind=42` for a bind older than 30 days
- **THEN** the workspace says the bind is no longer stored
