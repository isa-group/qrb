# Deploying QRB on a VPS

One `docker compose` stack: Postgres, the store and gateway migrations, the API, the poller, the website, the gateway, and a Caddy proxy that terminates TLS on ports 80 and 443 with your own certificate. Only the proxy is published; everything else is on the private compose network.

```
internet ─ 80/443 ─ proxy (Caddy, your cert) ─ gateway:3001 ─┬─ /      → web:3000
                                                              └─ /api/* → api:8000 ─ postgres
                                                                 poller ─ postgres
```

## Before

1. **DNS:** an A record for your host name (e.g. `qbinder.score.us.es`) pointing at the VPS.
2. **Docker** with the compose plugin on the VPS. The proxy listens on `QRB_HTTP_PORT` and `QRB_HTTPS_PORT` (80 and 443 by default). At the university, the perimeter forwards public 80/443 to the VM's **8080/8443**, so `.env` sets those; publishing on 80/443 there takes the site down.
3. **Certificate:** the full chain and its key in one directory (e.g. `/home/operador`), readable by Docker.
4. **OAuth apps** with these callbacks:
   - GitHub: `https://<host>/api/auth/callback/github`
   - ORCID: `https://<host>/api/auth/callback/orcid`
   - SCORETech Identity (optional, see below): `https://<host>/api/auth/callback/scoretech`

### SCORETech Identity sign-in (optional)

"Continue with SCORETech" appears on `/signin` only when `SCORETECH_CLIENT_ID` and `SCORETECH_CLIENT_SECRET` are both set; with neither, the gateway starts without it. Setting only one of them stops the gateway from starting.

- **Client:** the SCORE team registers a confidential client by hand, one per origin. Send them the callback `https://<host>/api/auth/callback/scoretech`. It must match exactly (scheme, host, path, no trailing slash), or Keycloak refuses the sign-in.
- **Issuer:** `SCORETECH_ISSUER` defaults to `https://identity.score.us.es/identity/auth/realms/score` and must be https. If SCORETech moves host, change only this variable.
- **Enable:** set the two variables in `.env`, then `docker compose up -d gateway`. No database migration is needed. `curl -s https://<host>/api/auth/providers` then lists `scoretech`.
- **Rollback:** unset both variables and restart the gateway. Accounts whose only sign-in is SCORETech keep their data, keys and history but cannot sign in until it is enabled again (accounts that also linked GitHub or ORCID are unaffected).
- Signing out of QRB does not end the SCORETech session, so on a shared machine the next "Continue with SCORETech" may sign in without a password prompt.

## Deploy

```sh
git clone <repo> qrb && cd qrb && git checkout frontend-v2
cp deploy/.env.production.example .env      # fill in secrets, credentials and certificate file names
docker compose --profile proxy up -d --build    # or: task docker:prod
docker compose ps                               # migrations exited 0; gateway and proxy running
curl -sI https://<host> && curl -s https://<host>/api/health
```

The first start builds the images (several minutes). The poller fills the catalog within a couple of minutes; until then, binds fetch provider data live.

## Operate

- **Logs:** `docker compose logs -f gateway api poller proxy`
- **Update:** `git pull && docker compose --profile proxy up -d --build`
- **New certificate:** replace the files, then `docker compose restart proxy`.
- **Limits:** `.env` starts with `QRB_LIMITS_MODE=log` (would-be 429s are only logged as `limit_would_reject`); set `enforce` and restart the gateway when the numbers look right.
- **Backups:** the `pgdata` volume holds accounts, keys, history and stored catalogs, e.g. `docker compose exec postgres pg_dump -U qrb qrb > qrb.sql`.

## Monitoring (Prometheus and Grafana)

The `monitoring` profile adds Prometheus, Grafana, postgres-exporter and node-exporter. Prometheus and the exporters are on the compose network only, and the gateway serves `/metrics` on an internal port (`METRICS_PORT`, 9091) that the proxy never routes. Grafana is served by the proxy over HTTPS on its own port, `GRAFANA_INTERNAL_PORT` (3443), with your certificate.

```
internal network ─ :3443 ─ proxy ─ grafana ─┬─ prometheus ─┬─ gateway:9091/metrics
                                             │              ├─ postgres-exporter
                                             │              └─ node-exporter (host)
                                             └─ postgres (grafana_ro: read-only, no auth tables)
```

1. **Firewall:** ask for port 3443 to be reachable from the university's internal network (and VPN) only, not the internet. Grafana has its own login, but it should not be exposed publicly.
2. **Secrets** in `.env`: `GRAFANA_ADMIN_PASSWORD`, `GRAFANA_DB_PASSWORD`, `QRB_EXPORTER_PASSWORD` (each `openssl rand -hex 24`).
3. **Start:** `docker compose --profile proxy --profile monitoring up -d --build`. The one-shot `monitoring-init` creates the read-only roles from `deploy/monitoring/roles.sql`; Grafana does not start if a password is missing.
4. **Open** `https://192.168.20.48:3443` (the VM's private IP; the public address forwards only 80/443) over the VPN and accept the certificate warning once (the certificate names the domain, not the IP). Set `GRAFANA_ROOT_URL` to that URL. If pages hang over the VPN, the tunnel is dropping full-size packets: ask IT for MSS clamping, or meanwhile lower your VPN interface MTU (`sudo ifconfig utunN mtu 1200` on macOS).
   Sign in as `admin` with `GRAFANA_ADMIN_PASSWORD`. Without the VPN port: `ssh -L 3002:127.0.0.1:3002 <vps>` and open `http://localhost:3002`.

The **QRB overview** dashboard starts with a health strip (scrape targets, success rate, latency, 429s, queue data age, operational QPUs), then has a section each for traffic and latency per route, limits and accounts, binding decisions (outcomes, selected QPUs, solver time, objective weights), and the QPU catalog and poller (queues, availability, calibration freshness). Collapsed rows at the bottom cover the gateway process, Postgres and the host. The Route and Provider variables filter the panels, and gateway restarts are marked on every graph. Prometheus keeps 30 days (`PROMETHEUS_RETENTION`).

Check that nothing leaked: `curl -s -o /dev/null -w '%{http_code}' https://<host>/metrics` and `.../api/metrics` both answer 404, and from outside the university `curl -m 5 https://<host>:3443` does not connect.

## Admin page

`https://<host>/admin` is for maintainers: accounts (search, bans, API keys, sessions, per-account quotas, roles), usage, catalog freshness and an audit log of every change. It needs a GitHub, ORCID or SCORETech sign-in with the admin role; everyone else gets "Not available", and the admin API answers 404.

1. Sign in on the site once, then find your user id:
   `docker compose exec postgres psql -U qrb -d qrb -c 'SELECT id, name, email FROM "user"'`
2. Put it in `.env` as `QRB_ADMIN_USER_IDS` (comma-separated for several) and restart the gateway: `docker compose up -d gateway`.
3. Open `/admin`. From there, promote other maintainers with **Make admin** (they then see an Admin link in the nav; ids in `QRB_ADMIN_USER_IDS` are admins without it, so open `/admin` directly).

Changes (ban, quota, role, delete) need a sign-in from the last 15 minutes; the page offers to sign in again. API keys never have admin access.
