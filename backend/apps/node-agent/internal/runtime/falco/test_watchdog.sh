#!/bin/bash
# Test script for NairaCloud Falco Watchdog
# Simulates breakout events by APPENDING falco-style JSON lines to
# /var/log/falco/falco.log (falco uses file_output keep_alive; the watchdog
# tails the file). Requires a running falco + nairacloud-watchdog.

set -euo pipefail

FALCO_LOG="${FALCO_LOG:-/var/log/falco/falco.log}"
TEST_INSTANCE_ID="${TEST_INSTANCE_ID:-test-instance-$(date +%s)}"
TEST_CONTAINER="${TEST_CONTAINER:-nc-$TEST_INSTANCE_ID}"

log() { echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] $*"; }

send_test_event() {
    local rule="$1" priority="$2" output="$3" tags="$4"
    local line=$(jq -nc \
        --arg rule "$rule" \
        --arg priority "$priority" \
        --arg output "$output" \
        --arg tags "$tags" \
        --arg iid "$TEST_INSTANCE_ID" \
        '{
            output: $output,
            priority: $priority,
            rule: $rule,
            time: (now | todateiso8601),
            output_fields: {
                "container.name": ($iid | "nc-" + .),
                "container.id": ($iid | "cid-" + .)
            },
            tags: ($tags | split(","))
        }')
    echo "$line" >> "$FALCO_LOG"
    log "Logged test event: $rule ($priority, tags=$tags)"
}

check_watchdog() {
    systemctl is-active --quiet nairacloud-watchdog \
        && log "watchdog active" \
        || log "WARNING: watchdog not active"
    systemctl is-active --quiet falco \
        && log "falco active" \
        || log "WARNING: falco not active"
}

run_tests() {
    log "Running watchdog tests (instance=$TEST_INSTANCE_ID container=$TEST_CONTAINER)"

    # 1. CRITICAL + breakout -> quarantine the (disposable) instance
    send_test_event "NairaCloud Sensitive Mount Detected" CRITICAL \
        "BREAKOUT: Sensitive mount by $TEST_CONTAINER -> /proc" \
        "breakout,container_escape,nairacloud"
    sleep 3

    # 2. CRITICAL + threat -> quarantine
    send_test_event "NairaCloud Reverse Shell" CRITICAL \
        "THREAT: Reverse shell from $TEST_CONTAINER (dst=203.0.113.10:4444)" \
        "threat,reverse_shell,nairacloud"
    sleep 3

    # 3. HIGH + breakout tag + NON-quarantine priority -> ALERT, NO quarantine
    send_test_event "NairaCloud Setuid Execution" HIGH \
        "BREAKOUT: Setuid/privileged exec by $TEST_CONTAINER" \
        "suspicious,setuid,nairacloud"
    sleep 3

    # 4. WARNING suspicious tag -> informational only
    send_test_event "NairaCloud Suspicious Shell" WARNING \
        "SUSPICIOUS: Interactive shell in $TEST_CONTAINER" \
        "suspicious,shell,nairacloud"
    sleep 3

    # 5. Malformed / non-JSON line -> must not crash the watchdog
    echo "not json at all" >> "$FALCO_LOG"
    log "Logged non-JSON line (crash-resilience check)"
    sleep 2

    log "Done. Watch `/var/log/falco/falco.log` and `journalctl -u nairacloud-watchdog -f`."
    log "Quarantine dir: /var/lib/nairacloud/quarantine/"
}

main() {
    check_watchdog
    [ -f "$FALCO_LOG" ] || { log "ERROR: $FALCO_LOG missing - is falco running?"; exit 1; }
    run_tests
}

main "$@"