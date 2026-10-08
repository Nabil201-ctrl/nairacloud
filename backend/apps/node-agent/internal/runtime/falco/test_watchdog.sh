#!/bin/bash
# Test script for NairaCloud Falco Watchdog
# Simulates breakout events to verify watchdog response

set -euo pipefail

FALCO_SOCKET="/run/falco/falco.sock"
TEST_INSTANCE_ID="test-instance-$(date +%s)"

log() {
    echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] $*"
}

# Send test event to Falco socket
send_test_event() {
    local instance_id="$1"
    local rule="$2"
    local priority="$3"
    local output="$4"
    local tags="$5"
    
    local event=$(jq -n \
        --arg instance_id "$instance_id" \
        --arg rule "$rule" \
        --arg priority "$priority" \
        --arg output "$output" \
        --arg tags "$tags" \
        '{
            output: $output,
            priority: $priority,
            rule: $rule,
            time: (now | todateiso8601),
            output_fields: {
                nairacloud_instance_id: $instance_id,
                container: {
                    id: "test-container",
                    image: { repository: "nairacloud/test" }
                }
            },
            tags: ($tags | split(","))
        }')
    
    echo "$event" | socat -u STDIN UNIX-CONNECT:"$FALCO_SOCKET"
    log "Sent test event: $rule ($priority)"
}

# Test cases
run_tests() {
    log "Running watchdog tests..."
    
    # Test 1: Sensitive mount (CRITICAL, breakout tag)
    send_test_event "$TEST_INSTANCE_ID" \
        "NairaCloud Sensitive Mount Detected" \
        "CRITICAL" \
        "BREAKOUT: Sensitive mount by test-container -> /proc" \
        "breakout,container_escape,nairacloud"
    
    sleep 2
    
    # Test 2: Ptrace (CRITICAL, breakout tag)
    send_test_event "$TEST_INSTANCE_ID" \
        "NairaCloud Ptrace Detected" \
        "CRITICAL" \
        "BREAKOUT: Ptrace by test-container" \
        "breakout,ptrace,nairacloud"
    
    sleep 2
    
    # Test 3: Kernel module load (CRITICAL, breakout tag)
    send_test_event "$TEST_INSTANCE_ID" \
        "NairaCloud Kernel Module Load" \
        "CRITICAL" \
        "BREAKOUT: Kernel module operation by test-container" \
        "breakout,kernel_module,nairacloud"
    
    sleep 2
    
    # Test 4: Cryptominer (CRITICAL, threat tag)
    send_test_event "$TEST_INSTANCE_ID" \
        "NairaCloud Cryptominer" \
        "CRITICAL" \
        "THREAT: Cryptominer detected in test-container" \
        "threat,cryptominer,nairacloud"
    
    sleep 2
    
    # Test 5: Reverse shell (CRITICAL, threat tag)
    send_test_event "$TEST_INSTANCE_ID" \
        "NairaCloud Reverse Shell" \
        "CRITICAL" \
        "THREAT: Reverse shell from test-container" \
        "threat,reverse_shell,nairacloud"
    
    sleep 2
    
    # Test 6: Non-breakout (WARNING, no breakout tag) - should NOT trigger quarantine
    send_test_event "$TEST_INSTANCE_ID" \
        "NairaCloud Suspicious Shell" \
        "WARNING" \
        "SUSPICIOUS: Interactive shell in test-container" \
        "suspicious,shell,nairacloud"
    
    sleep 2
    
    # Test 7: Low priority (INFO) - should NOT trigger
    send_test_event "$TEST_INSTANCE_ID" \
        "NairaCloud Sensitive Mount Detected" \
        "INFO" \
        "INFO: Low priority event" \
        "breakout,container_escape,nairacloud"
    
    log "All test events sent"
}

# Check if watchdog is running
check_watchdog() {
    if systemctl is-active --quiet nairacloud-watchdog; then
        log "Watchdog is running"
    else
        log "WARNING: Watchdog not running - start with: systemctl start nairacloud-watchdog"
    fi
}

# Main
main() {
    log "Starting watchdog tests..."
    
    check_watchdog
    
    if [ ! -S "/run/falco/falco.sock" ]; then
        log "ERROR: Falco socket not found at /run/falco/falco.sock"
        log "Is Falco running? systemctl start falco"
        exit 1
    fi
    
    run_tests
    
    log "Tests complete. Check watchdog logs:"
    log "  journalctl -u nairacloud-watchdog -f"
    log "Check quarantine directory:"
    log "  ls -la /var/lib/nairacloud/quarantine/"
}

main "$@"