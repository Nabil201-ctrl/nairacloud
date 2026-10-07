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

## Agent → control plane: Breakout webhooks

POST `/internal/nodes/:id/breakouts` — HMAC-signed breakout/egress attempt alert. The agent polls iptables FORWARD + INPUT DROP-rule counters every 5s; when a managed instance's counter increments (denied egress attempt detected), it POSTs a single event:

```json
{
  "nodeId": "cmusfjl91rmfd6158l5ju0",
  "instanceId": "test-egress",
  "containerIp": "172.17.0.3",
  "dstIp": "169.58.248.177",
  "dstPort": 0,
  "proto": "tcp",
  "denyReason": "control-plane",
  "timestamp": 1728284930
}
```

`denyReason` is one of: `smtp` (port 25), `metadata` (169.254.169.254), `control-plane` (EgressDeny list). The control plane creates an `egress_breach` alert with a 60-second per-instance cooldown.

## mTLS

Set `AGENT_TLS_CERT` + `AGENT_TLS_KEY` on the agent and `AGENT_MTLS_ENABLED=true` plus CA paths on the API. HMAC remains as defense in depth.

## Egress enforcement

Per-instance iptables DROP rules enforce the Acceptable Use Policy at the network layer:

- **SMTP/25**: FORWARD and INPUT DROP for `--dport 25` from the container IP.
- **Cloud metadata**: FORWARD and INPUT DROP for `169.254.169.254/32` (AWS/GCP/Cloud metadata endpoint).
- **Control plane / denylist**: FORWARD and INPUT DROP for each entry in `NAIRACLOUD_EGRESS_DENY` (defaults to the control-plane API host). Locally-destined IPs (on the host's own interface) bypass FORWARD via the kernel local routing table, so INPUT rules are required.
- **Hairpin block**: FORWARD DROP for `docker0 → docker0` to prevent cross-tenant lateral movement on the same bridge.

Rules are applied in `Create()` / `Start()` via `applyInstanceEgress()` and removed in `Delete()` via `clearInstanceEgress()`. `EnforceEgressPolicy()` re-applies all rules at agent startup for running containers (host reboots flush iptables).

### Breakout detection

`ScanBreakouts()` runs as a goroutine polling every 5s. It reads counters from `iptables -S FORWARD -v` and `iptables -S INPUT -v`, finds DROP rules matching managed instance IPs + deny destinations, and reports counter deltas to the control plane webhook. The iptables DROP holds (defense); the webhook is detection/alerting only.
