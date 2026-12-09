# preferences Specification

## Purpose

Model what a user declares for one request: a weighted Objective over QoS features, hard Constraints, an optional required Provider and an optional Pareto mode. Preferences come from a named Preset, explicit overrides, or both. The CLI, the API and the website share one model.

## Requirements

### Requirement: Preferences model

Preferences SHALL consist of `weights` (feature id to weight), `constraints` (each `feature op value` over a raw feature, with op one of `<=`, `>=`, `==`, `<`, `>`), an optional `require_provider` (`ibm` or `braket`) and a `pareto` flag (default false).

#### Scenario: Objective targets normalized features
- **WHEN** preferences with weights `{cost: 0.7, queue: 0.3}` are turned into an objective
- **THEN** the objective targets `cost_normalized` and `queue_normalized` with weights 0.7 and 0.3

#### Scenario: Pareto objective
- **WHEN** `pareto` is true
- **THEN** the objective is multi-objective (MANY) over the same targets, not a single weighted sum (MONO)

### Requirement: Constraints are hard

Every user constraint SHALL become a hard, global attribute bound with id `user_constraint_<index>_<feature>`. Soft constraints MUST NOT be offered.

#### Scenario: Cost cap
- **WHEN** the user declares `cost <= 0.5` as their first constraint
- **THEN** the instance has a hard constraint `user_constraint_0_cost` with op `<=` and value 0.5

### Requirement: Preset and override resolution

Without a preset, the system SHALL start from the `balanced` preset. Explicit `weights` MUST replace the preset's weights as a whole, and explicit `constraints` MUST replace the preset's constraints as a whole. Values are never merged per field. An unknown preset name MUST raise an error listing the available presets.

#### Scenario: Override weights only
- **WHEN** the user selects preset `nisq-analyzer` and passes weights `{queue: 1}`
- **THEN** the weights are `{queue: 1}` and the constraints are the preset's

#### Scenario: Unknown preset
- **WHEN** the user selects preset `fastestt`
- **THEN** the system raises an error listing the available preset names

### Requirement: General built-in presets

The system SHALL ship these presets over `expected_fidelity`, `cost` and `queue`, each requiring `operational >= 1`:
- `balanced`: 0.34, 0.33, 0.33;
- `fidelity-first`: 0.70, 0.15, 0.15;
- `cheapest`: 0.15, 0.70, 0.15;
- `fastest`: 0.15, 0.15, 0.70.

#### Scenario: Cheapest
- **WHEN** the user selects `cheapest`
- **THEN** `cost` has weight 0.70, and non-operational resources are excluded

### Requirement: Literature presets

The system SHALL ship the RQ3 encodings, each requiring `operational >= 1`:
- `mqt-predictor`: `expected_fidelity` 0.5 and `critical_depth` 0.5;
- `nisq-analyzer`: the `balanced` weights plus `depth_feasible >= 1`;
- `q-orchestrator`: `queue` 1.0.

#### Scenario: Literature preset
- **WHEN** the user selects `q-orchestrator`
- **THEN** the objective weighs only `queue`, and non-operational resources are excluded

### Requirement: User presets

Users SHALL be able to save named presets to a TOML file (default `~/.config/qrb/presets.toml`). User presets are merged over the built-ins, and a user preset with a built-in's name MUST override it.

#### Scenario: Override a built-in
- **WHEN** the user saves a preset named `balanced` with different weights
- **THEN** later resolutions of `balanced` on that machine use the user's weights
