# resource-catalog Specification

## Purpose

Read the catalog of gate-based QPUs that QRB can bind a circuit to, from IBM Quantum and Amazon Braket, either live from the providers or from a frozen snapshot file. Each catalog entry is a Resource as offered by one Provider, which becomes one Candidate. QRB only reads provider data and never submits jobs.

## Requirements

### Requirement: Read-only provider adapters

The system SHALL read the catalog through one adapter per access platform: `ibm` (IBM Quantum) and `braket` (Amazon Braket). Adapters MUST NOT submit, run or cancel jobs on any provider. Provider ids outside `ibm` and `braket` MUST be rejected with an error naming the known ids.

#### Scenario: Unknown provider id
- **WHEN** a catalog read is requested for providers `["ibm", "dwave"]`
- **THEN** the system raises an error listing the unknown id and the known ids `ibm` and `braket`

#### Scenario: Both providers by default
- **WHEN** a catalog read is requested without a provider filter
- **THEN** the system reads both `ibm` and `braket`, in parallel

### Requirement: Gate-model QPUs only

The IBM adapter SHALL exclude simulators. The Braket adapter SHALL discover QPU devices across every Braket region, skip regions it cannot reach, and exclude non-gate-model devices (annealers, analog Hamiltonian simulation and photonic continuous-variable devices).

#### Scenario: Unreachable Braket region
- **WHEN** one Braket region returns a client error during device search
- **THEN** devices from the other regions are still listed

#### Scenario: Annealer listed by Braket
- **WHEN** Braket lists a D-Wave device
- **THEN** it is not part of the catalog

### Requirement: Resource record contents

Each catalog entry SHALL carry the provider's resource id, `provider_id`, hardware `vendor`, display `name`, `num_qubits`, a Qiskit Target (native gates, coupling map, calibration), `queue_length` (or none when not reported), pricing, the provider's own `status` text, a boolean `operational`, and `last_calibrated_at` when reported.

#### Scenario: Queue not reported
- **WHEN** a provider does not report a device's pending jobs
- **THEN** its `queue_length` is empty rather than 0

### Requirement: Operational flag

`operational` SHALL never be parsed from status text. For Braket it MUST be true only when the device status is `ONLINE`. For IBM it MUST be the provider's own operational flag, and false when the status call fails.

#### Scenario: Braket device offline
- **WHEN** a Braket device reports status `OFFLINE`
- **THEN** its entry has `status = "OFFLINE"` and `operational = false`

### Requirement: Stable candidate id

Every entry SHALL have a `candidate_id` of the form `<provider_id>.<resource_id>`, where characters outside `[A-Za-z0-9_.-]` in the resource id are replaced by `_`.

#### Scenario: Device name with a space
- **WHEN** Braket lists a device named `Aria 1`
- **THEN** its candidate id is `braket.Aria_1`

### Requirement: One IBM resource per backend across instances

When several IBM Cloud instances are configured (`QISKIT_IBM_INSTANCES`), the system SHALL query each one and merge backends by name into a single `ibm` resource, keeping the sighting with the shorter queue.

#### Scenario: Backend visible from two instances
- **WHEN** `ibm_aachen` is listed by two instances with queues 12 and 3
- **THEN** the catalog has one `ibm.ibm_aachen` entry with queue length 3

### Requirement: Maintained pricing

The system SHALL estimate cost from maintained pricing constants, because providers do not publish prices on their device APIs. IBM is priced per second of QPU time at the pay-as-you-go rate. Braket is priced per task plus per shot, by hardware vendor. A Braket vendor without maintained pricing MUST raise an error that names the vendor.

#### Scenario: Braket vendor without pricing
- **WHEN** a Braket device's vendor has no entry in the pricing table
- **THEN** the system raises an error naming that vendor

### Requirement: Short-lived live cache

Live reads SHALL be served from a per-provider in-process cache with a TTL (`QRB_CATALOG_CACHE_SECONDS`, default 90 s). A forced refresh MUST skip the cache read and still repopulate the cache. A filtered read by resource id MUST bypass the cache and MUST NOT populate it. The read reports whether every provider was a cache hit, and as its fetch time the oldest per-provider fetch time.

#### Scenario: Two reads within the TTL
- **WHEN** the catalog is read live twice within 90 seconds without a forced refresh
- **THEN** the second read reports a cache hit and the first read's fetch time

#### Scenario: Forced refresh
- **WHEN** a live read sets `force_refresh`
- **THEN** both providers are queried now and the cache holds the new result

### Requirement: Frozen snapshot

The system SHALL save a live catalog to a JSON snapshot file that records `captured_at`, and SHALL load a snapshot without credentials or network access. A snapshot read MUST NOT touch any provider or the live cache, and reports neither a cache hit nor a fetch time.

#### Scenario: Offline read
- **WHEN** the catalog is read with `live = false` and a snapshot path, with no credentials configured
- **THEN** the system returns the snapshot's resources and does not contact IBM or Braket

#### Scenario: Snapshot capture time
- **WHEN** a snapshot is read
- **THEN** its `captured_at` timestamp is available to report as the data's as-of time

### Requirement: Calibration summary

The system SHALL compute a per-device calibration summary: native gates, median T1 and T2 (µs), and median 1-qubit gate error, 2-qubit gate error and readout error. When the Qiskit Target lacks the data, as for some Braket vendors, the summary MUST fall back to the provider's standardized calibration and then to the vendor-native calibration.

#### Scenario: Braket device without errors in the Target
- **WHEN** a Braket device's Target has no gate error data but its standardized properties report gate fidelities
- **THEN** the summary's median errors come from those fidelities
