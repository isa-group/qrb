# catalog-storage Specification

## Purpose

Keep a current copy of every QPU in Postgres, so binds and catalog reads answer in about a second instead of waiting tens of seconds on IBM and Braket. A poller refreshes each part of the data at the rate it changes. The API builds its catalog from the newest stored data and falls back to live fetches. Storage is optional: without `DATABASE_URL`, everything works live.

## Requirements

### Requirement: Optional persistence

All storage SHALL be enabled only when `DATABASE_URL` is set. Without it, every write MUST be a no-op, and the API MUST read the catalog live through the providers' cache.

#### Scenario: No database
- **WHEN** the API runs without `DATABASE_URL`
- **THEN** catalog reads go live, and no binding log or catalog rows are written

### Requirement: Calibration-versioned resource rows

Each QPU SHALL be stored as one row per distinct calibration, with a fingerprint of its calibration. A fetch MUST add a row only for a QPU whose fingerprint changed, and only update the confirmation time (`checked_at`) of the others.

#### Scenario: Unchanged calibration
- **WHEN** a full fetch returns a QPU with the same fingerprint as its newest stored row
- **THEN** no new row is added and that row's `checked_at` moves forward

### Requirement: Status rows

Each queue and status read SHALL be stored as one `catalog_status` row holding every QPU's queue, status and calibration time.

#### Scenario: Status tick
- **WHEN** the poller reads queues for 12 QPUs
- **THEN** one status row with 12 entries is stored

### Requirement: Poller schedule

The poller SHALL refresh at these default intervals:
- queues and status every 120 s (`QRB_POLLER_STATUS_SECONDS`);
- IBM calibration every 600 s (`QRB_POLLER_IBM_SECONDS`);
- every provider in full every 1800 s (`QRB_POLLER_CATALOG_SECONDS`).

The first tick MUST fetch everything. A Braket device whose reported calibration time moved MUST be refetched immediately. A failed tick MUST be logged and retried at the next one.

#### Scenario: Braket recalibration
- **WHEN** a status tick shows a Braket device's calibration time is newer than the stored one
- **THEN** the poller fetches that device in full during the same tick

#### Scenario: Retired device
- **WHEN** a full fetch no longer lists a QPU
- **THEN** the poller stops confirming it, and it drops out of the catalog once its confirmation is older than the calibration max age

### Requirement: Telemetry and retention

The poller SHALL record a telemetry sample per QPU on every tick: queue, status, operational flag and calibration time. It SHALL prune stored catalog rows older than `QRB_CATALOG_RETENTION_DAYS` (default 7).

#### Scenario: Pruning
- **WHEN** a full fetch runs
- **THEN** stored QPU rows older than the retention period are deleted

### Requirement: Serving the catalog from storage

For a live request without `force_refresh`, the API SHALL build the catalog from the newest row of every QPU confirmed within `QRB_CALIBRATION_MAX_AGE_SECONDS` (default 7200). It applies the newest status row when that row is at least as new as the QPU rows, and reports the data's time as the queue time and `cache_hit` as true. Decoded rows and the assembled catalog MUST be reused across requests while the underlying rows are unchanged.

#### Scenario: Fresh stored data
- **WHEN** queues were stored 60 s ago and calibrations confirmed 10 min ago
- **THEN** the request is answered from storage without contacting a provider

### Requirement: Freshness fallbacks

When the stored queues are older than `QRB_CATALOG_MAX_AGE_SECONDS` (default 900), the API SHALL fetch queues and status live, store them and use them. When no QPU was confirmed recently, it SHALL fetch everything live and store it. Concurrent requests that find the data stale MUST share one live fetch. If reading storage fails, the API MUST answer from a live fetch.

#### Scenario: Poller stopped for an hour
- **WHEN** calibrations are confirmed but the newest queues are 20 minutes old
- **THEN** the request fetches queues live, stores a status row, and reports `cache_hit: false`

#### Scenario: Concurrent stale requests
- **WHEN** two requests arrive together with stale queues
- **THEN** only one live queue fetch is made, and the second request uses its result

### Requirement: Forced refresh stores the result

A request with `force_refresh` SHALL fetch every provider live, store the changed calibrations and the queues, and answer from that fetch with `cache_hit: false`.

#### Scenario: User asks for fresh data
- **WHEN** a bind sets `force_refresh: true`
- **THEN** IBM and Braket are queried now and the result becomes the newest stored catalog
