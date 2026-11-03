#!/bin/bash
#
# setup-docker.sh
# Bootstrap Docker inside a guest that landed on a Docker-pool node
# (allowsContainerization=true, plan capSet=docker|full).
#
# Prerequisites: the instance MUST have CAP_NET_ADMIN + CAP_SYS_ADMIN
# (run check-docker-ready.sh first). No-Docker pool guests will fail that
# check — pick a Docker-enabled plan instead. Then:
#   ./setup-docker.sh
#

set -euo pipefail

# Detect whether the instance has iptables/nftables access.
IPTABLES_ON="false"
if command -v iptables >/dev/null 2>&1 && iptables -L >/dev/null 2>&1; then
    IPTABLES_ON="true"
fi

if [ "$IPTABLES_ON" = "true" ]; then
    echo "iptables/nftables OK -> Docker networking & port mapping enabled"
else
    echo "iptables/nftables BLOCKED -> running dockerd WITHOUT iptables"
    echo "    (services will NOT be reachable via -p port mapping on this instance)"
fi

echo "Starting dockerd --iptables=$IPTABLES_ON --bridge=docker0 --ip-forward=true..."
DOCKERD_ARGS=(
    --iptables="$IPTABLES_ON"
    --ip6tables="$IPTABLES_ON"
    --bridge="docker0"
    --ip-forward="true"
    --exec-opt native.cgroupdriver=systemd
)
nohup /usr/bin/dockerd "${DOCKERD_ARGS[@]}" > /var/log/dockerd.log 2>&1 &
for i in $(seq 1 60); do
    if docker info >/dev/null 2>&1; then
        echo "Docker daemon started."
        break
    fi
    sleep 1
done

if ! docker info >/dev/null 2>&1; then
    echo "ERROR: Docker daemon failed to start."
    tail -20 /var/log/dockerd.log
    exit 1
fi

echo "Docker version: $(docker --version)"
docker info | grep -E "Storage Driver|Firewall Backend|Default Network Mode|IPv4 forwarding"
echo
echo "Deploy services with: docker compose -f backend/docker-compose.yml --profile app up -d"
