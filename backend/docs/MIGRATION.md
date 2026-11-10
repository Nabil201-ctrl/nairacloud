# Customer Migration

Move an existing server into NairaCloud with a read-only discovery pass, an explicit compatibility report, a customer-approved execution plan, and a customer-confirmed cutover.

## Flow

1. **Create** (`POST /v1/migrations`) — store the source connection and encrypted SSH credential.
2. **Discover** (`POST /v1/migrations/:id/discover`) — connect over SSH, run a fixed read-only inventory script, persist a secret-free manifest.
3. **Assess** (`POST /v1/migrations/:id/assess`) — choose a destination instance and generate a compatibility report using the scheduler’s capability checks.
4. **Approve** (`POST /v1/migrations/:id/approve`) — the customer selects exactly which applications/databases may move.
5. **Execute** (`POST /v1/migrations/:id/execute`) — a BullMQ worker copies files, dumps/restores databases, recreates env files, installs dependencies, starts services, and runs health checks.
6. **Verify** (`POST /v1/migrations/:id/verify`) — the customer confirms the destination works.
7. **Cut over** (`POST /v1/migrations/:id/cutover`) — the customer confirms they changed DNS/traffic themselves. NairaCloud never changes DNS or stops the source server.

Other endpoints: `GET /v1/migrations`, `GET /v1/migrations/:id`, `GET /v1/migrations/:id/manifest`, `GET /v1/migrations/:id/logs`, `POST /v1/migrations/:id/resume`, `DELETE /v1/migrations/:id`.

## What is automated

| Workload | Support |
|----------|---------|
| Node.js (npm/yarn/pnpm, pm2 or project scan) | Files, env, dependencies, start via pm2 |
| Python (requirements.txt) | Files, venv, dependencies, start via gunicorn/uvicorn/python |
| Go (go.mod) | Files, `go build`, start binary |
| Docker Compose | Files, `docker compose up -d --build`, running-service check |
| PostgreSQL / MySQL | Dump on source, managed container + restore on destination |
| Redis | Recreated empty (cache semantics) |
| PHP, standalone Docker containers, MongoDB | Manual in this release; shown as `MANUAL` |
| Privileged workloads | Never automated |

Only the first web application is wired to the destination HTTP route automatically. Multi-app routing is surfaced as a warning and needs manual follow-up.

## AI assistance (same stack as node onboarding)

Uses `GROQ_API_KEY` / `GROQ_MODEL` (defaults to the onboarding model).

1. **Login prompts.** After SSH connects, a short interactive warm-up reuses the Groq console observer from node onboarding. It may answer host-key / yes-no / Enter prompts. Passwords come only from the customer form — the model cannot invent credentials or shell commands.
2. **Discovery enrichment.** After the deterministic inventory script, Groq reviews a **secret-free** summary and returns customer-facing notes: summary, highlights, risks, next steps, and optional tips on applications/databases. It may refine `unknown` app kinds to `node` / `python` / `php` / `go`, but cannot invent Docker/privileged classifications or flip migratable flags.

If `GROQ_API_KEY` is unset, migration still works; AI steps are skipped and logged.

## Security model

- **Read-only discovery.** The fixed script writes nothing and reduces `.env` files to key names. Discovery and transfer only *read* the source; NairaCloud does not stop or modify the source server, and no source backup is taken. Customers should keep the source running until they are satisfied.
- **SSRF guard.** Source hosts are resolved once (DNS pinned to the dial address) and rejected if any address is loopback, private, link-local, CGNAT, multicast, reserved, or a cloud-metadata name, for both IPv4 and IPv6 (including IPv4-mapped addresses). `MIGRATION_ALLOW_PRIVATE_SOURCE=true` is a dev/test-only escape hatch.
- **Source host-key pinning.** The first successful source connection pins the SHA256 host-key fingerprint; discovery will not continue until the customer confirms it, and later connections must match.
- **Destination host keys.** The migration worker connects to the destination node with `StrictHostKeyChecking=yes` against a host key registered in advance on the node record (`sshKnownHosts`, verified out-of-band). The accept-new/TOFU fallback is **not** used for destination nodes; a migration to a node without a registered host key fails fast.
- **Credentials.** Encrypted with AES-256-GCM using `ONBOARD_ENC_KEY`, never returned by the API, never logged, TTL-bound, and wiped on completion/delete. Log lines are scrubbed before persistence.
- **Command safety.** All remote paths are validated against an allowlist (`/var/www`, `/srv`, `/opt`, `/home`, `/root`, `/var/lib`, `/etc`, `/usr/local`, `/data`), traversal is rejected, and every interpolated value is shell-quoted.
- **No customer code on the control plane.** Archives are streamed through a temp directory; dependency installs and database restores run inside the destination guest.
- **No DNS changes.** Cutover is explicit and customer-driven.
- **AI never sees secrets.** Enrichment input strips values; console observer only types yes/no/enter or form-supplied credentials.

## Consistency and recovery

- File archives and database dumps are streamed and overwritten on retry, so a re-run after a partial file transfer or database restore starts from a clean transfer and does not duplicate partial data on the source.
- Database restore targets an existing managed container when one already exists (`nc-<instanceId>-<engine>`) and restores into it; `pg_dump --clean --if-exists` and `mysqldump` include drop semantics so a re-run is safe.
- Source consistency is **not** enforced by quiescing the source: there is no final synchronization step before cutover, and in-flight source writes during the transfer window are not captured. Treat the migration as a point-in-time copy and verify the destination before cutover.
- Failures leave the source untouched (only reads) and the destination recoverable: a failed migration keeps its tasks and error, and `resume` re-runs execution after the cause is fixed.

## Environment

| Variable | Default | Purpose |
|----------|---------|---------|
| `MIGRATION_ENABLED` | `true` | Feature kill-switch; false returns 503 |
| `MIGRATION_SSH_TIMEOUT_MS` | `30000` | Source SSH connect/exec timeout |
| `MIGRATION_MAX_TRANSFER_BYTES` | `2147483648` | Per-archive/dump cap |
| `MIGRATION_CREDENTIAL_TTL_HOURS` | `24` | Source credential lifetime |
| `MIGRATION_WORK_DIR` | `/tmp/nairacloud-migrations` | Control-plane scratch directory |
| `MIGRATION_ALLOW_PRIVATE_SOURCE` | `false` | Allow private source addresses (dev/test only) |
| `ONBOARD_ENC_KEY` | — | Required AES-256-GCM key for credentials |

## Operational notes

- The worker needs `sshpass` on the control-plane host and SSH access to the destination node, matching the provisioning service.
- The destination instance must be `RUNNING`; automatic destination provisioning is not enabled yet.
- The source server is never stopped or modified. Customers should keep it running until they are satisfied.
- Temp archives/dumps live under `MIGRATION_WORK_DIR/<migrationId>` and are removed on cutover/delete.
- Failed migrations persist a retryable error; use `resume` after fixing the cause.
- Destination nodes must have their SSH host key registered (`sshKnownHosts` on the node record, verified out-of-band) before a migration can execute; the worker does not accept unverified host keys.
