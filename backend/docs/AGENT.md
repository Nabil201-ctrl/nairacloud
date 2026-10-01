# Node agent

Go process on NODE-01 / NODE-02. Abstracts the container runtime so `ProviderAdapter` stays stable when KVM lands.

## Control plane → agent

HMAC: `X-Timestamp` (unix seconds, ±300s) and `X-Signature` = hex(HMAC-SHA256(secret, timestamp+METHOD+path+body)).

| Method | Path                                                    | Purpose            |
| ------ | ------------------------------------------------------- | ------------------ |
| POST   | `/agent/v1/instances`                                   | create container   |
| DELETE | `/agent/v1/instances/:id`                               | destroy            |
| POST   | `/agent/v1/instances/:id/start\|stop\|restart\|rebuild` | lifecycle          |
| GET    | `/agent/v1/instances/:id/metrics`                       | docker stats       |
| POST   | `/agent/v1/instances/:id/console`                       | console ticket     |
| GET    | `/agent/v1/capacity`                                    | host snapshot      |
| GET    | `/agent/v1/health`                                      | liveness (no HMAC) |

Logical images (`ubuntu-22.04`, …) map to `nairacloud/bootstrap:*` tags. Those images should run sshd as PID 1, inject `SSH_PUBLIC_KEY`, and drop port 25.

## Port allocation & rebuild

SSH host ports are **persistent**, not pick-an-unused-port at each lifecycle call:

- The agent keeps an instance → port map at `/var/lib/nairacloud/ports.json`. On start it loads the file and resumes the counter above the highest existing port.
- `POST /agent/v1/instances/:id/rebuild` **reuses** the instance's reserved port (and its SSH credentials) instead of allocating a new one, and creates the container with `--publish <reserved>:22`.
- The JSON response to create/rebuild contains the full runtime ref: `{ externalId, ip, sshPort }`. The control plane persists this on the instance so the public IP and SSH port survive rebuilds.

## Agent → control plane

Same HMAC.

| Method | Path                                        |
| ------ | ------------------------------------------- |
| POST   | `/internal/nodes/register`                  |
| POST   | `/internal/nodes/:id/heartbeat`             |
| POST   | `/internal/nodes/:id/metrics`               |
| POST   | `/internal/jobs/:jobId/ack\|complete\|fail` |

Heartbeat every 10–30s. Missing >60s → DEGRADED; >5min → OFFLINE.

## mTLS

Set `AGENT_TLS_CERT` + `AGENT_TLS_KEY` on the agent and `AGENT_MTLS_ENABLED=true` plus CA paths on the API. HMAC remains as defense in depth.
