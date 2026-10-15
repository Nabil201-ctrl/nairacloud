#!/bin/bash
# NairaCloud Falco Watchdog
# Tails /var/log/falco/falco.log (JSON lines, keep_alive) and quarantines
# instances on CRITICAL/ALERT/EMERGENCY breakout/threat events.
#
# Reads falco's file output ONLY (falco gRPC is disabled). Resolves the
# instance from the container label `nairacloud.instance` via output_fields.

set -euo pipefail

FALCO_LOG="${FALCO_LOG:-/var/log/falco/falco.log}"
QUARANTINE_DIR="${QUARANTINE_DIR:-/var/lib/nairacloud/quarantine}"
CONTROL_PLANE_URL="${NAIRACLOUD_API_URL:-http://localhost:3000}"
HMAC_SECRET="${NAIRACLOUD_HMAC_SECRET:-}"
NODE_ID="${NODE_ID:-$(cat /var/lib/nairacloud/node-id 2>/dev/null || echo '')}"
# Priorities that trigger an automatic quarantine (NOTICE/WARNING/HIGH are
# logged + alerted but never quarantine to avoid false-positive take-downs).
QUARANTINE_PRIORITIES="CRITICAL ALERT EMERGENCY"

mkdir -p "$QUARANTINE_DIR"

log() {
    echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] $*"
}

# ---------------------------------------------------------------------------
# Control-plane alert (HMAC-signed, mirrors node-agent /runtime/breakout.go)
# endpoint: POST /internal/nodes/:nodeId/breakouts  (bulk or single object)
# HMAC-SHA256(secret, ts + METHOD + path + raw_body) hex.
# ---------------------------------------------------------------------------
alert_control_plane() {
    local instance_id="$1" rule="$2" output="$3" priority="$4" dst_ip="$5"
    [ -z "$HMAC_SECRET" ] && { log "alert skipped (no HMAC_SECRET)"; return 0; }
    [ -z "$NODE_ID" ] && { log "alert skipped (no NODE_ID)"; return 0; }
    local path="/internal/nodes/${NODE_ID}/breakouts"
    local ts=$(date +%s)
    local payload=$(jq -nc \
        --arg instanceId "$instance_id" --arg rule "$rule" --arg output "$output" \
        --arg priority "$priority" --arg ts "$ts" --arg dstIp "$dst_ip" \
        '{instanceId:$instanceId, rule:$rule, output:$output, priority:$priority,
          timestamp:($ts|tonumber), dstIp:$dstIp}')
    local signature=$(printf '%s' "${ts}POST${path}${payload}" | \
        openssl dgst -sha256 -hmac "$HMAC_SECRET" -binary | xxd -p -c 256)
    curl -s -m 10 -X POST "${CONTROL_PLANE_URL}${path}" \
        -H "Content-Type: application/json" \
        -H "X-Timestamp: ${ts}" \
        -H "X-Signature: ${signature}" \
        -d "$payload" >/dev/null 2>&1 ||
        log "WARN: failed to alert control plane (instance=$instance_id rule=$rule)"
}

# ---------------------------------------------------------------------------
# Runtime detection (docker | incus)
# ---------------------------------------------------------------------------
detect_runtime() {
    if [ -n "${NAIRACLOUD_RUNTIME:-}" ]; then
        printf '%s' "$NAIRACLOUD_RUNTIME"
        return
    fi
    if [ -f /var/lib/nairacloud/runtime ]; then
        tr -d '[:space:]' </var/lib/nairacloud/runtime
        return
    fi
    if command -v incus >/dev/null 2>&1 && incus list >/dev/null 2>&1; then
        # Prefer Incus when an nc-* instance exists there.
        if incus list --format csv -c n 2>/dev/null | grep -q '^nc-'; then
            printf 'incus'
            return
        fi
    fi
    printf 'docker'
}

# ---------------------------------------------------------------------------
# Instance resolution + quarantine
# ---------------------------------------------------------------------------
resolve_container() {
    # instance_id -> container id via the nairacloud.instance label (Docker)
    # or Incus instance name nc-<id>.
    local instance_id="$1"
    local rt
    rt=$(detect_runtime)
    if [ "$rt" = "incus" ]; then
        local name="nc-${instance_id}"
        if incus list "$name" --format csv -c n 2>/dev/null | grep -q .; then
            printf '%s' "$name"
            return
        fi
    fi
    docker ps -a -q --filter "label=nairacloud.instance=${instance_id}" 2>/dev/null | head -1
}

quarantine_instance() {
    local instance_id="$1" reason="$2" container_id="$3"
    local rt
    rt=$(detect_runtime)
    log "QUARANTINE: runtime=$rt instance=$instance_id container=${container_id:-?} reason=$reason"

    local cname=""
    local container_ip=""

    if [ "$rt" = "incus" ]; then
        cname="nc-${instance_id}"
        [ -n "$container_id" ] && cname="$container_id"
        # Incus list column 4 = IPv4
        container_ip=$(incus list "$cname" --format csv -c 4 2>/dev/null | awk '{print $1}' | tr -d ',' | head -1)
        incus stop -f "$cname" 2>/dev/null || true
    else
        if [ -n "$container_id" ]; then
            cname=$(docker inspect "$container_id" --format '{{.Name}}' 2>/dev/null | tr -d '/')
        fi
        # Capture the container IP BEFORE killing it (docker clears it once stopped).
        if [ -n "$container_id" ]; then
            container_ip=$(docker inspect "$container_id" --format '{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}' 2>/dev/null | tr -d ' ' || echo "")
            [ -z "$container_ip" ] && container_ip=$(docker inspect "$container_id" --format '{{.NetworkSettings.IPAddress}}' 2>/dev/null || echo "")
        fi
        docker kill "${cname:-${container_id:-$instance_id}}" 2>/dev/null || true
    fi

    # Block remaining traffic at FORWARD/INPUT for the container network
    if [ -n "$container_ip" ]; then
        local qchain="QUARANTINE-${instance_id}"
        iptables -N "$qchain" 2>/dev/null || true
        iptables -F "$qchain"
        iptables -A "$qchain" -j DROP
        iptables -I FORWARD -s "$container_ip" -j "$qchain" 2>/dev/null || true
        iptables -I FORWARD -d "$container_ip" -j "$qchain" 2>/dev/null || true
        iptables -I INPUT -s "$container_ip" -j "$qchain" 2>/dev/null || true
    fi

    # Move instance data aside (forensics)
    local instance_dir="/var/lib/nairacloud/instances/$instance_id"
    local qdir="$QUARANTINE_DIR/$instance_id-$(date +%s)"
    mkdir -p "$qdir"
    if [ -d "$instance_dir" ]; then
        mv "$instance_dir" "$qdir/instance" 2>/dev/null || true
    fi
    # Snapshot Incus meta + credentials when present.
    [ -f "/var/lib/nairacloud/incus-meta/${instance_id}.json" ] && \
        cp "/var/lib/nairacloud/incus-meta/${instance_id}.json" "$qdir/" 2>/dev/null || true

    printf '{"instanceId":"%s","reason":"%s","containerId":"%s","containerName":"%s","containerIp":"%s","runtime":"%s","timestamp":"%s"}\n' \
        "$instance_id" "$reason" "${container_id:-}" "$cname" "$container_ip" "$rt" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
        > "$qdir/quarantine.json"
    log "Instance $instance_id quarantined to $qdir (container=${cname:-$container_id} runtime=$rt)"
}

# ---------------------------------------------------------------------------
# Event processing
# ---------------------------------------------------------------------------
declare -A last_alert
should_dedup() {
    local key="$1"
    local now=$(date +%s)
    local prev="${last_alert[$key]:-0}"
    if [ $((now - prev)) -lt 60 ]; then
        return 0
    fi
    last_alert["$key"]="$now"
    return 1
}

process_falco_event() {
    local line="$1"
    local rule=$(echo "$line" | jq -r '.rule // empty')
    local priority=$(echo "$line" | jq -r '.priority // empty')
    local output=$(echo "$line" | jq -r '.output // empty')
    local tags=$(echo "$line" | jq -r '.tags // [] | join(",")')
    local iid=$(echo "$line" | jq -r '.output_fields["container.name"] // empty')
    local cname="$iid"
    local cid=$(echo "$line" | jq -r '.output_fields["container.id"] // empty')
    local dst_ip=$(echo "$line" | jq -r '.output_fields["fd.rip"] // empty')

    # Instance id: container name is "nc-<instanceId>"; fall back to the
    # nairacloud.instance docker label via container id.
    if [ -n "$iid" ]; then
        iid="${iid#nc-}"
    fi
    if [ -z "$iid" ] && [ -n "$cid" ]; then
        iid=$(docker inspect "$cid" --format '{{index .Config.Labels "nairacloud.instance"}}' 2>/dev/null || echo "")
        [ -z "$iid" ] || cname="nc-$iid"
    fi
    [ -z "$iid" ] && { [ -n "$rule" ] && log "skip: no instance for rule=$rule cid=${cid:-?}"; return 0; }

    local is_threat=0
    case ",$tags," in
        *,breakout,*|*,threat,*) is_threat=1 ;;
    esac
    [ -z "$priority" ] && priority="INFO"
    priority=$(printf '%s' "$priority" | tr '[:lower:]' '[:upper:]')

    case " $QUARANTINE_PRIORITIES " in
        *" $priority "*)
            if [ "$is_threat" = "1" ]; then
                should_dedup "q:$iid:$rule" && return 0
                log "BREAKOUT DETECTED: instance=$iid rule=$rule priority=$priority tags=$tags"
                local container_id=$(resolve_container "$iid")
                [ -z "$container_id" ] && container_id="$cid"
                quarantine_instance "$iid" "Falco rule: $rule - $output" "$container_id"
                alert_control_plane "$iid" "$rule" "$output" "$priority" "$dst_ip"
            else
                should_dedup "a:$iid:$rule" && return 0
                log "ALERT (no quarantine, no breakout/threat tag): instance=$iid rule=$rule priority=$priority"
                alert_control_plane "$iid" "$rule" "$output" "$priority" "$dst_ip"
            fi
            ;;
        *)
            log "info: instance=$iid rule=$rule priority=$priority"
            ;;
    esac
}

main() {
    log "NairaCloud Falco Watchdog starting (node=$NODE_ID) tailing $FALCO_LOG"

    # Wait for the log file (falco may not have created it yet), then stream.
    while [ ! -f "$FALCO_LOG" ]; do
        log "waiting for $FALCO_LOG ..."
        sleep 5
    done

    # Start from the CURRENT end so we don't replay ancient events on boot.
    tail -n0 -F "$FALCO_LOG" | while IFS= read -r line; do
        process_falco_event "$line"
    done
}

trap 'log "Watchdog shutting down"; exit 0' SIGTERM SIGINT

main