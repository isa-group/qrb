# binding-resolution Specification

## Purpose

Compile one OpenQASM 3 circuit plus Preferences into a Binding Instance Model (BIM) instance, as a single-Task QoS-Aware Service Composition (QACO) problem, and solve it through the OpenBinding gateway to get the optimal Binding. QRB selects resources only and never runs the circuit.

## Requirements

### Requirement: Circuit input

The system SHALL accept circuits as OpenQASM 3 source. The circuit's width (its number of qubits) is the only input to the automatic feasibility constraint.

#### Scenario: Width drives feasibility
- **WHEN** a 5-qubit circuit is resolved
- **THEN** the instance requires `num_qubits >= 5`

### Requirement: BIM instance structure

The system SHALL build a BIM instance with one Task `task`, and one Provider entry per provider present (`ibm` named "IBM Quantum", `braket` named "Amazon Braket"). It SHALL hold one Candidate per Resource with its raw features and normalized companions, a declaration for every feature and companion, and an identity aggregation (SUM over the single leaf task) for every feature.

#### Scenario: Provider entries
- **WHEN** the catalog has IBM and Braket resources
- **THEN** the instance lists the providers `ibm` and `braket` with their display names

### Requirement: BIM constraints and objective

The instance SHALL list the hard constraint `feasibility_num_qubits` (`num_qubits >= width`) first, followed by the user's constraints, and SHALL carry the objective from the Preferences.

#### Scenario: Instance contents
- **WHEN** a 3-qubit circuit is resolved with the `balanced` preset against a 12-resource catalog where every resource transpiles
- **THEN** the instance has 12 candidates for task `task`, the `feasibility_num_qubits` constraint with value 3, an `operational >= 1` user constraint, and a MONO objective over `expected_fidelity_normalized`, `cost_normalized` and `queue_normalized`

### Requirement: Required provider filters candidates

When `require_provider` is set, the system SHALL drop Resources from other providers before building the instance. The provider is not a feature, so this is a catalog filter rather than a constraint.

#### Scenario: IBM only
- **WHEN** `require_provider` is `ibm`
- **THEN** the instance has no `braket.*` candidates and lists only the `ibm` provider

### Requirement: Exclusion of resources that fail to compile

Resources marked `transpile_error` SHALL NOT appear as candidates. Resources marked `insufficient_qubits` SHALL remain candidates, and the solver excludes them through the hard `num_qubits` constraint. If no Resource transpiles, building the instance MUST fail with an error that lists each Resource's reason.

#### Scenario: Every resource fails
- **WHEN** the circuit uses a gate no Target can transpile
- **THEN** instance building fails with an error listing every resource and its `transpile_error` reason

### Requirement: Solve through OpenBinding

The system SHALL solve the instance on the OpenBinding gateway (`OPENBINDING_URL`, default `https://openbinding.score.us.es/api`). By default it uses the exact engine `minizinc-csp`, or `many-heuristic` when `pareto` is set. A caller-supplied engine id overrides the default. The client MUST handle both synchronous and queued gateway answers, poll queued jobs, fail after 60 s, and raise when the job reports `failed`.

#### Scenario: Default exact solve
- **WHEN** an instance is solved with MONO preferences and no engine id
- **THEN** the request goes to engine `minizinc-csp` and returns the optimal feasible binding, or an INFEASIBLE result

#### Scenario: Queued job
- **WHEN** the gateway answers with a queued job
- **THEN** the client polls the job until it completes or fails, for at most 60 s

### Requirement: Selection only

The system MUST NOT submit, schedule or execute the circuit on any QPU. Shots are used only to estimate cost.

#### Scenario: Resolve with shots
- **WHEN** a circuit is resolved with `shots = 4000`
- **THEN** no provider job is created, and shots only change the cost features

### Requirement: Phase timings

Every resolve SHALL report timings for the catalog read (with cache hit and fetch time), circuit preprocessing, transpilation, feature extraction and instance assembly. It SHALL also report per-resource transpile and feature times, pre- and post-transpile depth, 2-qubit gate count, and the infeasibility reason of each excluded resource.

#### Scenario: Timings returned
- **WHEN** an instance is built
- **THEN** the timings include `catalog_ms`, `transpile_ms`, `features_ms`, `build_instance_ms`, `total_ms` and per-resource entries keyed by candidate id
