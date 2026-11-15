# NairaCloud — Open Issues

**Last updated:** 2026-11-15 08:57 CET
**Context:** Paystack switched from live to test keys at ~08:13, then a post-payment
error and stuck cluster provisioning were reported.

---

## Status at a glance

| # | Issue | Severity | Status |
|---|-------|----------|--------|
| 1 | `POST /v1/billing/checkout/verify` returns 500 right after payment | Critical | **Fixed & deployed** |
| 2 | Provisioning failures masked by `Maximum call stack size exceeded` | Critical | **Fixed & deployed** |
| 3 | Node rejects instance creation: disk caps require XFS, node is ext4 | Critical (blocks provisioning) | **Open — needs node storage fix** |
| 4 | Duplicate provision job marks an in-progress instance `ERROR` | High | **Fixed & deployed** |
| 5 | 5 old live-mode `PENDING` payments spam reconcile errors | Medium | **Resolved — marked `FAILED`** |
| 6 | `nairacloud-web` crash-looping (`status=200/CHDIR`) | Medium | **Open — pre-existing** |
| 7 | Stale `expire-subscriptions` repeat job logs `unknown billing job` | Low | **Open** |
| 8 | Node advertises 500 GB storage on a 96 GB disk | Medium | **Open — config** |
| 9 | Paystack `verify_access_code` 404 in browser | Low | **Mitigated by explanation / fresh checkout** |

---

## 1. Checkout verify endpoint 500 after payment — FIXED

**Symptom:** After completing payment the callback hit
`POST /v1/billing/checkout/verify` and the UI showed an unexpected error.

**Root cause:** `BillingController.verifyCheckout` enqueued a BullMQ job with
`jobId: \`verify:${reference}\``. BullMQ reserves `:` as its key separator and
throws `Custom Id cannot contain :`, so the request failed with a 500 before
anything was queued.

**Evidence:**
```
ERROR (2124890): Error: Custom Id cannot contain :
    at async .../bullmq/dist/cjs/classes/queue.js:167:25 {"context":"GlobalExceptionFilter"}
```
Occurred at 08:22:49 and 08:28:14 (the reported attempts).

**Fix:** use `jobId: \`verify-${reference}\`` and `removeOnComplete/removeOnFail`
so a failed verify can be re-queued.

**File:** `backend/packages/domain/src/billing/billing.controller.ts`

---

## 2. Provisioning error masked by logger stack overflow — FIXED

**Symptom:** Provisioning jobs failed with `Maximum call stack size exceeded`;
the real cause never reached the logs. Instances bounced between `BOOTING` and
`ERROR`, matching "all clusters are either booting or in error".

**Root cause:** `SecretsScrubber.scrubObject` recursed through objects without
cycle/depth guards. Axios errors contain circular references
(`err.config.request`, `err.response.request`, …), so logging any provisioning
failure overflowed the stack. Because `this.logger.error(err)` ran before the
status update in `provision()`'s catch block, the `RangeError` replaced the real
error and the instance was never marked consistently.

**Evidence (BullMQ failed-job stacktrace):**
```
RangeError: Maximum call stack size exceeded
    at SecretsScrubber.scrubObject (dist/apps/worker/main.js:1086:42)
    at ... (repeated 1,000s of times)
```

**Fix:** cycle detection (`WeakSet` → `[Circular]`), max depth 8
(`[Truncated]`), and a module-level sensitive-key list. Added regression tests
for circular and very deep objects.

**Files:**
- `backend/packages/common/src/security/secrets-scrubber.ts`
- `backend/packages/common/src/security/secrets-scrubber.spec.ts`

---

## 3. Node disk caps require XFS, node runs ext4 — OPEN

**Symptom:** Re-running provisioning after the logger fix surfaced:

```
cap verification failed for <instance>: disk cap: project <id> missing from quota report on /
POST http://5.189.137.116:8443/agent/v1/instances -> 500 Internal Server Error
```

**Root cause:** Node `contabo-5-189-137-116` (5.189.137.116, `vmi3753191`) has
`/` and Docker's data root on **ext4** (`/dev/sda1 ext4`). The agent's
`enforceDiskQuota()` (`apps/node-agent/internal/runtime/docker.go`) applies the
plan's storage as a hard **XFS project quota** and refuses to provision when the
quota cannot be enforced. This is by design — see `backend/docs/DEPLOYMENT.md`
§ "Node storage model: XFS project quotas".

**Impact:** Any instance scheduled onto this node fails provisioning and ends in
`ERROR`. Currently affected:

| Instance | Hostname | Status |
|---|---|---|
| `cmwhibve3ke2sjg0a2svju` | rimer | ERROR |
| `cmwhhur0w2jsk04vbswkwb` | timer | ERROR |

Both already have `SUCCESS` payments, so they only need re-provisioning once the
node is fixed.

**Evidence (node):**
```
findmnt -T /var/lib/docker  ->  /  /dev/sda1 ext4
docker info                 ->  /var/lib/docker | driver=overlayfs
xfs_quota -x -c 'report -p -b -n' /  ->  report: foreign filesystem
```

**Options:**
1. **Recommended:** create an XFS loop image and mount it at `/var/lib/docker`
   with `pquota` (documented as supported), migrate the 1.4 MB of Docker data,
   persist in `/etc/fstab`, restart Docker + agent. Requires a short Docker stop
   on that node; no workloads are running there (two unused alpine containers).
2. Change the agent to soften disk-cap enforcement on non-XFS filesystems.
   Weaker tenant isolation and diverges from the security model.
3. Point the scheduler at a node with XFS storage.

**Do not reformat `/`** — it is the only disk and contains the OS.

---

## 4. Duplicate provision job flips in-progress instance to ERROR — FIXED

**Symptom:** Instances repeatedly went `BOOTING` → `ERROR` with
`Provisioning already in progress` (code `ALREADY_ALLOCATED`, HTTP 409).

**Root cause:** when a retried/duplicate job lost the atomic claim race while the
original job was still `BOOTING`, the `ALREADY_ALLOCATED` error was thrown into
the catch block, which set the instance to `ERROR` and released the real job's
reserved capacity. The retry then flipped it back to `BOOTING`, producing the
looping state.

**Fix:** while the current attempt is fresh (< 10 min) or the instance is
`RUNNING`, log a warning and return instead of failing. A stale `BOOTING`
(> 10 min) is allowed to retry.

**File:** `backend/packages/domain/src/provisioning/provisioning.service.ts`

---

## 5. Old live-mode pending payments — RESOLVED

Five payments created on 2026-11-11 and one abandoned checkout from 07:09 today
were still `PENDING`. They were created while the live key was active, so the
test key can never verify them; the 5-minute reconcile loop logged
`transaction_not_found` for each.

Marked `FAILED` (audit note stored in `rawPayload.abandoned`):

| Reference | Created | Amount |
|---|---|---|
| `nc_551e5ff424ee868d0bf6e494` | 2026-11-11 10:59 | ₦3,500 |
| `nc_a3c0b8f0cc46642ca8450f95` | 2026-11-11 11:54 | ₦3,500 |
| `nc_dd2e6bb7505d46fffb9cac50` | 2026-11-11 12:45 | ₦3,500 |
| `nc_d85eb5992f87eb6d86bc4cff` | 2026-11-11 13:14 | ₦3,500 |
| `nc_0c5d0ea1307467ae77de0dcf` | 2026-11-11 13:37 | ₦3,500 |
| `nc-342973c4efefbdec8449cab5` | 2026-11-15 07:09 | ₦4,000 (superseded by `nc-e374a7e9c0a669670a6bb4e6`) |

`PENDING` payment count after update: **0**.

> If any of these were actually paid in live mode, they need manual
> reconciliation in the Paystack live dashboard.

---

## 6. `nairacloud-web` crash loop — OPEN (pre-existing)

**Symptom:** `systemctl status nairacloud-web` shows `activating (auto-restart)`
with a restart counter of ~346,000.

**Cause:**
```
status=200/CHDIR
Changing to the requested working directory failed: No such file or directory
WorkingDirectory=/root/nairacloud/frontend/apps/web/.next/standalone
```
The standalone Next.js build directory does not exist.

**Impact:** the unit is not serving traffic; the public site/API are served by
other units/nginx. Unrelated to the payment or provisioning issues above.

**Next step:** rebuild the web app (`next build` with `output: standalone`) or
point the unit at the real build output, then restart. Also add a start-limit to
stop the restart storm.

---

## 7. Stale repeatable billing job — OPEN (low)

**Symptom:** every 5 minutes:
```
job=expire-subscriptions BillingProcessor
unknown billing job expire-subscriptions BillingProcessor
```

**Cause:** a repeatable job from a removed feature remains in Redis
(`billing` queue, key `532fa9d67a008f9878208749a542f98b`). No `JOBS.EXPIRE_*`
handler exists any more.

**Next step:** remove the stale repeatable job (`queue.removeRepeatableByKey`)
or handle it explicitly.

---

## 8. Node storage over-provisioned — OPEN (config)

The node reports `TOTAL_STORAGE_GB=500` while `/` has only **96 GB** (85 GB
free). The scheduler may place up to 500 GB of plan storage on a 96 GB disk.

**Next step:** set `TOTAL_STORAGE_GB` on the agent to a safe value (for example
50–60 GB after the XFS loop is created) and restart the agent so heartbeats
report the real capacity.

---

## 9. Paystack `verify_access_code` 404 — MITIGATED

**Symptom:** browser console showed
`GET https://api.paystack.co/transaction/verify_access_code/x2unoj7maue1enp → 404`.

**Cause:** the access code belonged to a checkout created before the key switch
(or a cached/expired checkout session). Paystack access codes are short-lived
and mode-specific; a stale code cannot be resumed against the test account.

**Resolution:** the in-memory checkout idempotency cache is cleared on API
restart (done), and a fresh checkout creates a new access code with the test
key. If it recurs, confirm the frontend is following `authorization_url` from a
fresh `/v1/billing/checkout` response.

---

## Changes deployed

Committed working tree (not yet committed to git):

| File | Change |
|---|---|
| `backend/packages/common/src/security/secrets-scrubber.ts` | cycle + depth guards |
| `backend/packages/common/src/security/secrets-scrubber.spec.ts` | regression tests |
| `backend/packages/domain/src/billing/billing.controller.ts` | valid BullMQ job id |
| `backend/packages/domain/src/provisioning/provisioning.service.ts` | no ERROR on duplicate job; stale-BOOTING retry |

**Verification performed:**
- `npx jest packages/common/src/security/secrets-scrubber.spec.ts` → 18 passed
- `npx tsc --noEmit -p tsconfig.json` → clean
- `npm run build` → api, worker, ws-gateway compiled
- `nairacloud-api`, `nairacloud-worker`, `nairacloud-ws-gateway` restarted and active
- `https://api.nairacloud.xyz/health` → 200
- Paystack test key validated against `GET https://api.paystack.co/balance` → 200

## Recommended order of work

1. Fix node storage (issue 3) → re-provision `rimer` and `timer`.
2. Set realistic `TOTAL_STORAGE_GB` (issue 8).
3. Fix the web unit (issue 6).
4. Remove the stale billing repeat job (issue 7).
