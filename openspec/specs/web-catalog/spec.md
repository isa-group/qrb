# web-catalog Specification

## Purpose

Let researchers browse the IBM Quantum and Amazon Braket QPUs that QRB binds to, compare them on their QoS and calibration figures, and inspect one device's topology and calibration in detail.

## Requirements

### Requirement: Catalog list

`/catalog` SHALL read `GET /catalog` with its defaults (the live stored catalog) and show every QPU at once, grouped by provider, with sortable columns. There is no pagination or search-first view.

#### Scenario: Sort by queue
- **WHEN** the user sorts by queue ascending
- **THEN** each provider group is ordered by queue length, smallest first

### Requirement: Device detail

`/catalog/[id]` SHALL show the device's provider, vendor, status, qubits, queue, calibration medians and native gates. It SHALL draw the device's topology with per-qubit and per-coupler calibration from `GET /catalog/{id}/topology`, and link to `/bind?provider=<provider>`.

#### Scenario: Bind from a device
- **WHEN** the user opens `braket.Forte_1` and follows its bind link
- **THEN** the workspace opens with Amazon Braket required

#### Scenario: Retired device
- **WHEN** the URL names a device that is not in the live catalog
- **THEN** the page says it is not in the live catalog and may have been retired

### Requirement: Non-operational devices

A device that is listed but not operational SHALL be shown as such, not hidden.

#### Scenario: Offline device
- **WHEN** a device reports `operational: false`
- **THEN** it stays in the list, marked as not operational
