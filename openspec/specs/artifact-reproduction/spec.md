# artifact-reproduction Specification

## Purpose

The repository is the artifact of the ICSOC 2026 paper "Quantum Resource Selection as a QoS-Aware Composition Problem". Every result in the paper must be checkable offline, quickly, without credentials. Re-runs must never overwrite the data the paper reports.

## Requirements

### Requirement: Offline reproduction

`task reproduce` (equivalently `sh scripts/experiments/reproduce_offline.sh`, or the artifact Docker image) SHALL run without credentials or network access, in about a minute. It SHALL:
- verify the RQ1 BIM instances;
- run the RQ2 optimality oracle over Experiments 2 and 3;
- regenerate the figures from the committed CSVs.

#### Scenario: Reviewer without credentials
- **WHEN** an evaluator runs `task reproduce` on a machine with no IBM or AWS credentials and no network
- **THEN** it prints `6/6 instances match the paper` and `Total: 105/105 matched`, and regenerates the figures

### Requirement: RQ1 instances

The motivating scenario and its two-task variant SHALL be committed as plain BIM instances in `scripts/experiments/bim/`. An offline verifier SHALL check that the bindings match the paper. `task reproduce:bim` SHALL resolve the same instances, unchanged, through the OpenBinding gateway.

#### Scenario: Gateway resolution
- **WHEN** `task reproduce:bim` runs with network access
- **THEN** every RQ1 instance resolves to the binding reported in the paper

### Requirement: Optimality oracle

The oracle SHALL independently recompute the optimum of the weighted, normalized objective from the recorded feature tables, considering feasible candidates only. It SHALL compare that optimum with the binding OpenBinding returned for every Experiment 3 configuration (66) and one repetition of every Experiment 2 configuration (39).

#### Scenario: Mismatch
- **WHEN** a recorded binding differs from the recomputed optimum
- **THEN** the oracle reports that configuration as not matched in its total

### Requirement: Frozen snapshot for experiments

Experiments 2 and 3 SHALL read only the committed snapshot `scripts/experiments/output/shared_catalog_snapshot.json`, so their bindings are reproducible. Experiment 1 and snapshot capture are the only steps that need live provider credentials.

#### Scenario: Re-run Experiment 3
- **WHEN** Experiment 3 is re-run
- **THEN** it uses the frozen snapshot and no provider is contacted

### Requirement: Re-runs keep the paper's data

The paper's data lives in `scripts/experiments/output/`. Experiment scripts SHALL write to `QRB_EXPERIMENTS_OUT` when it is set. `task reproduce:experiments` and `reproduce_experiments.sh` MUST set it to `scripts/experiments/rerun/` unless the caller already set it, and compare the re-run with the paper's data. `--pilot` SHALL run a reduced grid.

#### Scenario: Pilot re-run
- **WHEN** an evaluator runs `task reproduce:experiments -- --pilot`
- **THEN** new CSVs appear in `scripts/experiments/rerun/`, the oracle reports all matched, and `output/` is unchanged

### Requirement: Literature encodings

The RQ3 encodings of NISQ Analyzer, Q-Orchestrator and MQT Predictor SHALL be available both as BIM files (`scripts/experiments/bim/rq3_*.json`) and as presets.

#### Scenario: Presets present
- **WHEN** the user runs `qrb preset list`
- **THEN** `nisq-analyzer`, `q-orchestrator` and `mqt-predictor` are listed
