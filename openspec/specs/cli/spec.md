# cli Specification

## Purpose

The `qrb` command-line interface exposes resource selection to researchers and to the paper's experiments: resolve a circuit file, emit its BIM instance, browse or freeze the catalog, list engines and manage presets. The website never documents it.

## Requirements

### Requirement: Select command

`qrb select CIRCUIT` SHALL read an OpenQASM 3 file, resolve the preferences, build and solve the instance, and print the feasibility and each solution's binding, objective value and aggregated features. With `-o PATH`, it SHALL instead write the full solve response as JSON to that file.

#### Scenario: Preset select
- **WHEN** the user runs `qrb select circuit.qasm --preset fidelity-first`
- **THEN** the CLI prints the feasibility and the bound candidate

### Requirement: Preference flags

`select` and `instance` SHALL accept:
- `--preset`;
- `--weight` as `feature=value,...`;
- `--constraint` as `feature:op:value,...`, with ops `le`, `ge`, `eq`, `lt`, `gt`;
- `--require-provider` and `--pareto`.

An unknown constraint operator MUST be rejected with a message listing the valid ones.

#### Scenario: Bad operator
- **WHEN** the user passes `--constraint cost:lte:0.5`
- **THEN** the CLI rejects the parameter and lists `eq, ge, gt, le, lt`

### Requirement: Data source flags

`select`, `instance` and `catalog` SHALL read the live catalog by default. `--snapshot` with `--snapshot-path` SHALL read a snapshot file instead, and `--provider` (repeatable) SHALL restrict the providers. `--shots` (default 1024) applies to `select` and `instance`.

#### Scenario: Offline select
- **WHEN** the user runs `qrb select c.qasm --snapshot --snapshot-path snap.json --preset fastest`
- **THEN** no provider is contacted, and the binding is computed from `snap.json`

### Requirement: Instance command

`qrb instance CIRCUIT` SHALL print the BIM instance as JSON without solving it, or write it to `-o PATH`.

#### Scenario: Emit instance
- **WHEN** the user runs `qrb instance c.qasm --preset balanced -o inst.json`
- **THEN** `inst.json` holds the instance and nothing is solved

### Requirement: Catalog command

`qrb catalog` SHALL list each resource's candidate id, name, qubit count and queue. `qrb catalog --refresh PATH` SHALL fetch the live catalog and write it as a snapshot to PATH.

#### Scenario: Freeze a snapshot
- **WHEN** the user runs `qrb catalog --refresh snap.json`
- **THEN** the live catalog is written to `snap.json` with its capture time

### Requirement: Engines and presets commands

`qrb engines` SHALL list the OpenBinding engines. `qrb preset list` and `qrb preset show NAME` SHALL show built-in and user presets. `qrb preset save` SHALL store a user preset.

#### Scenario: List presets
- **WHEN** the user runs `qrb preset list`
- **THEN** the built-in presets and any user presets are listed

### Requirement: Timing breakdown

`--timings` on `select` and `instance` SHALL print the phase timing breakdown to stderr.

#### Scenario: Benchmark run
- **WHEN** the user runs `qrb select c.qasm --timings`
- **THEN** catalog, transpile, feature and instance timings are printed to stderr, and the result is printed to stdout
