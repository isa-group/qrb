# feature-extraction Specification

## Purpose

Compute the QoS features of every Candidate for one circuit by transpiling the user's actual circuit to each Resource's Target. Features are declared in a single registry (id, direction, unit, scale, valid range). The objective uses normalized companions of a subset of them.

## Requirements

### Requirement: Uniform, reproducible transpilation

The system SHALL transpile the circuit against each Resource's Target with the same optimization level (default 0) and a fixed transpiler seed (default 1234), so results are reproducible run to run. Targets with trapped-ion native gates (`gpi`, `gpi2`, `rzz`, `ms`) MUST be transpiled at optimization level 0. Resources MUST be transpiled one after another, not concurrently.

#### Scenario: Same inputs twice
- **WHEN** the same circuit is transpiled twice against the same Resource with default settings
- **THEN** both runs produce the same depth, 2-qubit gate count and features

### Requirement: Per-resource feasibility outcome

A Resource with fewer qubits than the circuit's width SHALL be marked `insufficient_qubits` without transpiling. A Resource whose transpilation raises any error SHALL be marked `transpile_error`, and the other Resources MUST still be processed.

#### Scenario: Circuit wider than the device
- **WHEN** a 30-qubit circuit is evaluated against a 25-qubit Resource
- **THEN** that Resource is marked `insufficient_qubits` and no transpilation is attempted for it

#### Scenario: One device fails to compile
- **WHEN** transpilation raises for one Resource and succeeds for the others
- **THEN** that Resource is marked `transpile_error` and the others keep their computed features

### Requirement: Objective features

The system SHALL compute these features for every Candidate, and only these MAY be weighted in an objective: `expected_fidelity` (maximize, probability), `cost` (minimize, usd), `queue` (minimize, pending_jobs), `critical_depth` (minimize, ratio) and `estimated_success_probability` (maximize, probability).

#### Scenario: Objective feature set
- **WHEN** a request weights `critical_depth`
- **THEN** the weight is accepted and targets `critical_depth_normalized`

### Requirement: Constraint-only features

The system SHALL also compute `num_qubits` (count), `operational` (boolean), `depth_feasible` (boolean) and `calibration_age_hours` (hours) for every Candidate. These MUST be usable in constraints and MUST NOT be weighted.

#### Scenario: Weighting a constraint-only feature
- **WHEN** a preset declares a weight on `num_qubits`
- **THEN** the system rejects the preset as referencing an unknown objective feature

### Requirement: Expected fidelity

`expected_fidelity` SHALL be the product over the compiled circuit of (1 − error) for every gate and measurement, ignoring barriers, delays and resets. Errors come from the Target. When the Target has no error data at all, per-qubit or per-pair calibration MUST be used where it covers the qubits involved, and the device median otherwise. An infeasible Resource MUST get 0.

#### Scenario: Target without error data
- **WHEN** a Resource's Target has no gate errors but its calibration summary reports a median 2-qubit error of 0.01
- **THEN** each 2-qubit gate not covered by per-pair data contributes a factor of 0.99, so the fidelity is not 1.0

### Requirement: Cost estimate

`cost` SHALL be estimated in USD for the requested shots. For Braket it is per-task price plus per-shot price × shots. For IBM it is the per-second rate × (2 s per-subjob overhead + scheduled circuit duration × shots). When the circuit cannot be scheduled, IBM time MUST fall back to 2 s + 0.00035 s × shots.

#### Scenario: Braket cost
- **WHEN** a Braket IonQ Resource is evaluated for 1024 shots at $0.30 per task and $0.08 per shot
- **THEN** its `cost` is 0.30 + 0.08 × 1024

### Requirement: Queue and critical depth

`queue` SHALL be the Resource's pending jobs, or 0 when unreported. `critical_depth` SHALL be the share of 2-qubit gates on the compiled circuit's longest path: 0 when there are no 2-qubit gates, 1 for an infeasible Resource.

#### Scenario: No two-qubit gates
- **WHEN** the compiled circuit has only single-qubit gates
- **THEN** its `critical_depth` is 0

### Requirement: Estimated success probability

`estimated_success_probability` SHALL be `expected_fidelity` discounted by exp(−idle / min(T1, T2)) for each used qubit's scheduled idle time. It MUST equal `expected_fidelity` when no schedule or T1/T2 data exists.

#### Scenario: Unscheduled resource
- **WHEN** a Braket Resource is evaluated (its circuit is not scheduled)
- **THEN** its `estimated_success_probability` equals its `expected_fidelity`

### Requirement: Depth feasibility and calibration age

`depth_feasible` SHALL be 1 unless the compiled depth exceeds average T1 ÷ maximum gate duration, and 1 when that bound cannot be computed. `calibration_age_hours` SHALL be the hours since `last_calibrated_at`, or 1,000,000 when unknown, so an age bound excludes the Resource.

#### Scenario: Unknown calibration time
- **WHEN** a Resource has no `last_calibrated_at` and the user requires `calibration_age_hours <= 24`
- **THEN** that Resource violates the constraint

### Requirement: Client-side normalization for the objective

For each objective feature, the system SHALL add a `<id>_normalized` companion: min-max normalized across the candidates in this request, clamped to [0,1] and flipped for minimize features, so higher is always better. When every candidate has the same value, the normalized value MUST be 0. Raw features MUST stay unchanged and are used for constraints and display.

#### Scenario: Cheapest candidate
- **WHEN** three candidates have `cost` 1, 5 and 9
- **THEN** their `cost_normalized` values are 1.0, 0.5 and 0.0

#### Scenario: All tied
- **WHEN** every candidate has `queue` 0
- **THEN** every `queue_normalized` is 0.0
