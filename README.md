<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/media/readme-banner-dark-1280x320.png" />
    <img alt="QRB, Quantum Resource Binder: declare what matters, get the right QPU for it." src="brand/media/readme-banner-light-1280x320.png" width="1280" />
  </picture>
</p>

[![DOI](https://shieldcn.dev/badge/DOI-10.5281/zenodo.21442195-abcde3.svg?theme=gray&logo=false&color=3f5578)](https://doi.org/10.5281/zenodo.21442195)
[![License](https://shieldcn.dev/badge/license-Apache--2.0-blue.svg?variant=secondary)](LICENSE)
[![Python](https://shieldcn.dev/badge/python-3.14-3776AB.svg?variant=secondary&logo=python)](.python-version)
[![Bun](https://shieldcn.dev/badge/bun-%E2%89%A51.3-000000.svg?variant=secondary&logo=bun)](package.json)

**Research artifact**. QRB is a declarative
quantum resource binder: given an OpenQASM 3 circuit and a set of declared
preferences (a weighted objective plus constraints over cost, fidelity, queue
length, and related QoS features), it resolves the optimal live quantum
resource — IBM Quantum or Amazon Braket — to run it on. Resource selection is
modeled as **QoS-Aware Service Composition (QACO)**: QRB compiles a circuit and
its preferences into a Binding Instance Model (BIM) instance and solves it via
[OpenBinding](packages/openbinding), a generic QACO solver gateway. QRB never
submits jobs — selection only.

The full domain vocabulary (Task, Provider, Resource, Candidate, Binding,
Feature, Objective, Constraint, ...) is documented in [CONTEXT.md](CONTEXT.md).

## Artifact evaluation (ICSOC 2026)

This repository is the artifact of [_Quantum Resource Selection as a QoS-Aware
Composition Problem_](https://link.springer.com/chapter/10.1007/978-981-92-8606-5_18)
(ICSOC 2026). Every result in the paper can be checked
**offline, in about a minute, with no credentials**:

```bash
task sync && task reproduce        # or: sh scripts/experiments/reproduce_offline.sh
# or, with Docker only:
docker build -f docker/artifact.Dockerfile -t qrb-artifact . && docker run --rm qrb-artifact
```

| Paper claim                                                                                                                  | Command                                                                                                                     | Expected output                                                                                                                                                           |
| ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RQ1: the motivating scenario (Sec. 3, Table 1) and its two-task variant are plain BIM instances (`scripts/experiments/bim/`) | `uv run python scripts/experiments/verify_bim_instances.py`                                                                 | `6/6 instances match the paper` (cost: IQM Garnet; queue: Braket Garnet; fidelity: Quantinuum H2)                                                                         |
| RQ1: OpenBinding resolves those instances unchanged                                                                          | `task reproduce:bim` (network)                                                                                              | `OK` for all six instances                                                                                                                                                |
| RQ2: the returned binding is the optimum in every run (Sec. 5.4-5.5)                                                         | `uv run python scripts/experiments/optimality_check.py`                                                                     | `Total: 105/105 matched`                                                                                                                                                  |
| RQ2: latency breakdown and preference sensitivity (Fig. 2)                                                                   | `task experiment:plots`                                                                                                     | Figures in `scripts/experiments/output/`                                                                                                                                  |
| RQ2: re-running Experiments 2 and 3 from the frozen snapshot                                                                 | `task reproduce:experiments -- --pilot` (network)                                                                           | New CSVs in `scripts/experiments/rerun/` (the paper's data in `output/` is left untouched); optimality checks all matched and `N/N re-run configurations match the paper` |
| RQ3: encodings of NISQ Analyzer, Q-Orchestrator and MQT Predictor (Sec. 5.6)                                                 | `scripts/experiments/bim/rq3_*.json`; presets `nisq-analyzer`, `q-orchestrator`, `mqt-predictor` (`uv run qrb preset list`) | BIM constraints and objective per approach                                                                                                                                |
| Catalog ingestion (Exp. 1) and a fresh snapshot                                                                              | `task experiment:1`, `task experiment:snapshot`                                                                             | Needs IBM Quantum / Amazon Braket credentials                                                                                                                             |

With Docker, the same image re-executes Experiments 2 and 3 (drop `--pilot`
for the full grid, about one hour); the mounted folder receives the new CSVs:

```bash
docker run --rm -v "$PWD/rerun:/app/scripts/experiments/rerun" qrb-artifact \
  sh scripts/experiments/reproduce_experiments.sh --pilot
```

To plot a re-run, point the plotting scripts at `scripts/experiments/rerun/`
(figures are written there, next to the new CSVs):

```bash
R=scripts/experiments/rerun; P=scripts/experiments/output
uv run python $P/plots2.py --summary $R/experiment2_per_run_summary.csv \
  --candidates $R/experiment2_per_candidate.csv --outdir $R   # Fig. 2
uv run python $P/plots3.py --ternary $R/experiment3_ternary.csv --outdir $R
```

In Docker, run the same two commands inside the image with the same `-v` mount,
using `python` instead of `uv run python`. Fig. 2 needs the full re-run: the
`--pilot` grid covers only GHZ circuits at four sizes, which is enough to check
feasible sets and bindings but not to draw the figure.

External dependencies: steps marked _network_ call the public OpenBinding
gateway (`https://openbinding.score.us.es/api`, override with
`OPENBINDING_URL`); only live catalog ingestion needs provider credentials.
To run the gateway yourself instead, `task openbinding:up` clones
[OpenBinding](https://github.com/isa-group/OpenBinding) at the pinned commit
`3023a6e` (`OPENBINDING_REF` in `Taskfile.yml`) and starts it with its three
engines via docker compose; then set `OPENBINDING_URL=http://localhost:8001`
(e.g. `OPENBINDING_URL=http://localhost:8001 task reproduce:bim`).
Live runs see today's catalog, so their bindings and latencies differ from
the paper's; the frozen snapshot (`output/shared_catalog_snapshot.json`,
captured 2026-07-12) is what makes the reported numbers reproducible.

## Repository layout

This is a `uv` + `bun` monorepo:

```
packages/
  qrb/            core library — catalog fetch, transpilation-driven feature
                  extraction, Preferences -> BIM instance, OpenBinding solve
  qrb-store/      optional Postgres persistence for binding decisions and
                  catalog telemetry history
  openbinding/    typed Python client for the OpenBinding QACO gateway
apps/
  cli/            `qrb` command-line interface
  api/            FastAPI HTTP mirror of the CLI (OpenAPI docs at /scalar)
  poller/         periodic catalog telemetry sampler (writes to qrb-store)
  web/            Next.js catalog / playground / API-docs frontend
scripts/
  experiments/    Experiments 1-3, the reusable evaluation suite they share,
                  and the figures reported in the paper
docker/           Dockerfiles for api/cli/poller
docker-compose.yml
CONTEXT.md        QACO domain model and terminology reference
```

## Requirements

- [uv](https://docs.astral.sh/uv/) with Python 3.14 (pinned in `.python-version`)
- [Bun](https://bun.sh/) ≥1.3 (or Node ≥18) for `apps/web`
- Docker + Docker Compose — optional, for the containerized stack / Postgres
- IBM Quantum and/or Amazon Braket credentials — optional, only needed for
  live catalog fetches. Everything below also works fully offline: the CLI/API
  can read a frozen catalog snapshot (`--snapshot`), and the web app defaults
  to a bundled mock catalog

## Quick start

```bash
git clone https://github.com/isa-group/qrb.git && cd qrb
cp .env.example .env        # optionally fill in IBM/Braket credentials
task sync                   # uv sync --all-packages && bun install
```

([Task](https://taskfile.dev/) is optional — every task in `Taskfile.yml` is a
thin wrapper over a plain `uv`/`bun`/`docker` command shown alongside its
description; run `task --list` to see them all.)

## Using the CLI

```bash
task cli -- select circuit.qasm --preset fidelity-first
# equivalent: uv run qrb select circuit.qasm --preset fidelity-first

uv run qrb catalog                 # fetch and display the live resource catalog
uv run qrb catalog --refresh snap.json   # freeze a reproducible snapshot
uv run qrb select circuit.qasm --snapshot --snapshot-path snap.json --preset fastest
uv run qrb instance circuit.qasm --preset balanced   # emit the BIM instance, unsolved
uv run qrb engines                 # list OpenBinding solver engines
uv run qrb preset list
```

## Running the API and web app

```bash
task api:dev    # http://localhost:8000  (OpenAPI docs at /scalar)
task web:dev    # http://localhost:3000
```

The web app talks to `apps/api` from the browser at `NEXT_PUBLIC_QRB_API`
(default `http://localhost:8000`; set it in `apps/web/.env.local`), so run
`task api:dev` alongside it. `api:dev` sets `QRB_ALLOW_UNAUTHENTICATED=1`: without
it the API refuses every request but `/health` that lacks the gateway secret.

## Provider data

The poller (`apps/poller`) keeps a copy of every IBM Quantum and Amazon Braket
QPU in Postgres at the speed each part changes: queue length and status every 2
minutes (one cheap call per QPU), IBM's calibration every 10 minutes, everything
every 30 (a Braket device at once when it recalibrates). Each QPU is stored per
calibration, so a change stores that QPU only. Binds
and catalog reads use the newest of both, so they answer in about a second;
`"force_refresh": true` asks the providers now and stores that too. Without
`DATABASE_URL` the API fetches live itself, as before.

```bash
task store:migrate   # create the tables (DATABASE_URL)
task poller:dev      # run the poller locally
```

## Gateway

`apps/gateway` (Hono on Bun) is the only public entry in production. It serves the
API at `/api/*` and the website at `/`, and it decides who may call what:

- Keyless callers, the website included, share a daily budget per IP address
  (50 units; a resolve costs 1, or 5 when it fetches fresh provider data).
- Signing in with GitHub, ORCID or, when configured, SCORETech Identity (the
  SCORE group's OpenID Connect sign-in) lets a user create API keys
  (`POST /api/keys`); requests with `x-api-key` draw on that account's budget
  (200 units). `GET /api/auth/providers` lists the enabled providers.
- Burst and per-IP rate limits, `X-Quota-*` headers, `GET /api/usage`, and a
  log-only rollout mode (`QRB_LIMITS_MODE=log`).

It forwards to the API with `X-QRB-Gateway-Secret`, which the API requires.

```bash
task gateway:dev     # http://localhost:3001/api (in-memory PGlite without DATABASE_URL)
task gateway:test
```

Settings are in `.env.example` (gateway section).

## Docker

```bash
task docker:build        # gateway, api, web and cli images
task docker:up           # postgres, api, web and the gateway on 127.0.0.1:3001 (production settings)
task docker:dev          # the same on http://localhost:3001 without production auth settings
task docker:cli -- select circuit.qasm --preset fastest
task docker:down
```

## Reproducing the paper's experiments

`scripts/experiments/` holds the three experiments reported in the paper —
Experiment 1/2/3 — built on a small reusable evaluation suite (`common.py`)
they share, plus an independent optimality-oracle check. All of them are
exposed as `task` targets and accept `--pilot` for a fast smoke-test sweep
before a full run.

| Task                           | Measures                                                                                                                                     |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `task experiment:1 -- --pilot` | Catalog ingestion time vs. catalog size and provider mix (needs live credentials)                                                            |
| `task experiment:snapshot`     | Captures a fresh catalog snapshot (needs live credentials); the paper's frozen snapshot stays in `output/`                                   |
| `task experiment:2 -- --pilot` | Transpile / feature / instance-build / resolve time vs. circuit size (reads the frozen snapshot only)                                        |
| `task experiment:3 -- --pilot` | Whether declared preferences change the resolved binding — a ternary sweep over cost/fidelity/queue weights (reads the frozen snapshot only) |
| `task experiment:plots`        | Regenerates all figures from the already-collected CSVs, no live calls                                                                       |

```bash
uv run python scripts/experiments/optimality_check.py
```

independently recomputes the optimum from the recorded feature tables and
cross-checks it against what OpenBinding actually returned, for every
Experiment 2/3 configuration.

`scripts/experiments/output/` holds the data reported in the paper, including
the frozen snapshot (captured 2026-07-11T19:13:19Z). Re-runs write to
`scripts/experiments/rerun/` instead (override with `QRB_EXPERIMENTS_OUT`), so
the paper's data is never overwritten.

## License

Apache License 2.0 — see [LICENSE](LICENSE).

## Citation

If you use this artifact, please cite:

```bibtex
@inproceedings{romeroflores2026qrb,
  title     = {Quantum Resource Selection as a {QoS}-Aware Composition Problem},
  author    = {Romero-Flores, Adri{\'a}n and M{\'a}rquez-Chamorro, Alfonso E. and
               Parejo, Jos{\'e} Antonio and Ruiz-Cort{\'e}s, Antonio},
  booktitle = {Service-Oriented Computing -- 24th International Conference, ICSOC 2026},
  series    = {Lecture Notes in Computer Science},
  publisher = {Springer},
  year      = {2026},
  doi       = {10.1007/978-981-92-8606-5_18},
}
```

Paper: [10.1007/978-981-92-8606-5_18](https://link.springer.com/chapter/10.1007/978-981-92-8606-5_18)

Archived artifact: [10.5281/zenodo.21442195](https://doi.org/10.5281/zenodo.21442195)
(concept DOI, always resolves to the latest version).
