#!/bin/bash
# NairaCloud Falco Watchdog
# Listens for Falco alerts and immediately quarantines instances on breakout detection

set -euo pipefail

FALCO_SOCKET="/run/falco/falco.sock"
QUARANTINE_DIR="/var/lib/nairacloud/quarantine"
CONTROL_PLANE_URL="${NAIRACLOUD_API_URL:-http://localhost:3000}"
HMAC_SECRET="${NAIRACLOUD_HMAC_SECRET:-}"

mkdir -p "$QUARANTINE_DIR"

log() {
    echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] $*"
}

# Send alert to control plane
alert_control_plane() {
    local instance_id="$1"
    local rule="$2"
    local output="$3"
    local priority="$4"
    local timestamp=$(date +%s)
    
    local payload=$(jq -n \
        --arg instance_id "$instance_id" \
        --arg rule "$rule" \
        --arg output "$output" \
        --arg priority "$priority" \
        --arg timestamp "$timestamp" \
        '{instanceId: $instance_id, rule: $rule, output: $output, priority: $priority, timestamp: ($timestamp|tonumber)}')
    
    local signature=$(echo -n "${timestamp}POST/internal/nodes/breakout${payload}" | \
        openssl dgst -sha256 -hmac "$HMAC_SECRET" -binary | xxd -p -c 256)
    
    curl -s -X POST "${CONTROL_PLANE_URL}/internal/nodes/breakout" \
        -H "Content-Type: application/json" \
        -H "X-Timestamp: ${timestamp}" \
        -H "X-Signature: ${signature}" \
        -d "$payload" >/dev/null 2>&1 || log "Failed to alert control plane"
}

# Quarantine instance immediately
quarantine_instance() {
    local instance_id="$1"
    local reason="$2"
    
    log "QUARANTINE: Instance $instance_id - $reason"
    
    # 1. Stop the container (SIGKILL for immediate stop)
    docker kill "$instance_id" 2>/dev/null || true
    
    # 2. Remove network access - delete host DNAT rules
    local container_ip=$(docker inspect "$instance_id" --format '{{.NetworkSettings.IPAddress}}' 2>/dev/null || echo "")
    if [ -n "$container_ip" ]; then
        iptables -t nat -D PREROUTING -d "$container_ip" -j DNAT 2>/dev/null || true
        iptables -D FORWARD -d "$container_ip" -j DROP 2>/dev/null || true
    fi
    
    # 3. Apply strict quarantine iptables rules
    local quarantine_chain="QUARANTINE-${instance_id}"
    iptables -N "$quarantine_chain" 2>/dev/null || true
    iptables -F "$quarantine_chain"
    iptables -A "$quarantine_chain" -j DROP
    iptables -I FORWARD -s "$container_ip" -j "$quarantine_chain" 2>/dev/null || true
    iptables -I FORWARD -d "$container_ip" -j "$quarantine_chain" 2>/dev/null || true
    iptables -I INPUT -s "$container_ip" -j "$quarantine_chain" 2>/dev/null || true
    
    # 4. Move instance to quarantine directory (preserve for forensics)
    local instance_dir="/var/lib/nairacloud/instances/$instance_id"
    local quarantine_instance_dir="$QUARANTINE_DIR/$instance_id-$(date +%s)"
    if [ -d "$instance_dir" ]; then
        mv "$instance_dir" "$quarantine_instance_dir" 2>/dev/null || true
    fi
    
    # 5. Save quarantine metadata
    cat > "$quarantine_instance_dir/quarantine.json" <<EOF
{
    "instanceId": "$instance_id",
    "reason": "$reason",
    "timestamp": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
    "containerIp": "$container_ip",
    "quarantineChain": "$quarantine_chain"
}
EOF
    
    log "Instance $instance_id quarantined to $quarantine_instance_dir"
}

# Process Falco JSON output
process_falco_event() {
    local line="$1"
    
    # Parse JSON
    local instance_id=$(echo "$line" | jq -r '.output_fields.nairacloud_instance_id // empty')
    local rule=$(echo "$line" | jq -r '.rule // empty')
    local output=$(echo "$line" | jq -r '.output // empty')
    local priority=$(echo "$line" | jq -r '.priority // empty')
    local tags=$(echo "$line" | jq -r '.tags // [] | join(",")')
    
    # Skip if not a NairaCloud instance
    [ -z "$instance_id" ] && return 0
    
    # Skip DEBUG/INFO priority
    case "$priority" in
        DEBUG|INFO|NOTICE) return 0 ;;
    esac
    
    # Check for breakout/threat tags
    if [[ "$tags" == *"breakout"* ]] || [[ "$tags" == *"threat"* ]]; then
        log "BREAKOUT DETECTED: instance=$instance_id rule=$rule priority=$priority"
        
        # Immediate quarantine
        quarantine_instance "$instance_id" "Falco rule: $rule - $output"
        
        # Alert control plane
        alert_control_plane "$instance_id" "$rule" "$output" "$priority"
    fi
}

# Main loop - read from Falco socket or stdin
main() {
    log "NairaCloud Falco Watchdog starting..."
    
    # If Falco socket exists, read from it; otherwise read from stdin
    if [ -S "$FALCO_SOCKET" ]; then
        log "Reading from Falco socket: $FALCO_SOCKET"
        socat -u UNIX-CONNECT:"$FALCO_SOCKET" - | while IFS= read -r line; do
            process_falco_event "$line"
        done
    else
        log "Reading from stdin"
        while IFS= read -r line; do
            process_falco_event "$line"
        done
    fi
}

# Handle signals
trap 'log "Watchdog shutting down"; exit 0' SIGTERM SIGINT

main