#!/bin/bash
# Fix cluster port forwarding for any NairaCloud node.
# Ensures ports 80, 443, 3000, 8000, 3001 are DNAT'd to the named container
# and FORWARD rules accept the traffic in both directions.

set -euo pipefail

CONTAINER_NAME="${1:-nc-cmuwe1mv0d7osncb7r7mea}"

PORTS=(22 80 443 3000 8000 3001)

# Resolve container IP
IP=$(docker inspect -f '{{range.NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$CONTAINER_NAME" 2>/dev/null)
if [ -z "$IP" ]; then
  echo "ERROR: container '$CONTAINER_NAME' not found or has no IP"
  exit 1
fi

echo "Container $CONTAINER_NAME has IP $IP"

# --- nat PREROUTING: DNAT external ports to container ---
for port in "${PORTS[@]}"; do
  iptables -t nat -C PREROUTING -p tcp --dport "$port" -j DNAT --to-destination "$IP:$port" 2>/dev/null || \
    iptables -t nat -A PREROUTING -p tcp --dport "$port" -j DNAT --to-destination "$IP:$port"
done

# --- nat OUTPUT: DNAT local traffic to container (so host can reach ports directly) ---
for port in "${PORTS[@]}"; do
  iptables -t nat -C OUTPUT -p tcp -d 127.0.0.1 --dport "$port" -j DNAT --to-destination "$IP:$port" 2>/dev/null || \
    iptables -t nat -I OUTPUT -p tcp -d 127.0.0.1 --dport "$port" -j DNAT --to-destination "$IP:$port"
done

# --- filter FORWARD: accept traffic to container (DOCKER-USER is the user-editable chain) ---
for port in 80 443 3000 8000 3001 22; do
  iptables -C DOCKER-USER -i eth0 -o docker0 -d "$IP" -p tcp --dport "$port" -j ACCEPT 2>/dev/null || \
    iptables -I DOCKER-USER 1 -i eth0 -o docker0 -d "$IP" -p tcp --dport "$port" -j ACCEPT
  # Also accept from input lo (for locally DNAT'd traffic)
  iptables -C DOCKER-USER -i lo -o docker0 -d "$IP" -p tcp --dport "$port" -j ACCEPT 2>/dev/null || \
    iptables -I DOCKER-USER 1 -i lo -o docker0 -d "$IP" -p tcp --dport "$port" -j ACCEPT
done

# --- Also accept from any non-docker bridge interface (covers VLANs, etc.) ---
for port in 80 443 3000 8000 3001; do
  iptables -C DOCKER-USER ! -i docker0 -o docker0 -d "$IP" -p tcp --dport "$port" -j ACCEPT 2>/dev/null || \
    iptables -I DOCKER-USER 1 ! -i docker0 -o docker0 -d "$IP" -p tcp --dport "$port" -j ACCEPT
done

# --- INPUT: accept on host for published ports ---
iptables -C INPUT -p tcp -m multiport --dports 80,443,3000,8000,3001 -j ACCEPT 2>/dev/null || \
  iptables -I INPUT 1 -p tcp -m multiport --dports 80,443,3000,8000,3001 -j ACCEPT

echo "Done. iptables fixed for container $CONTAINER_NAME ($IP)."
echo "Verify: curl -sS http://$(docker inspect -f '{{.NetworkSettings.Networks.nairacloud.IPAddress}}' "$CONTAINER_NAME" 2>/dev/null || echo "$IP"):3000/health"
