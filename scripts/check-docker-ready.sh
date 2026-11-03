#!/bin/bash
#
# check-docker-ready.sh
# Verify if a guest can run nested Docker (DinD).
#
# Only guests on a Docker-pool node (allowsContainerization=true) with a
# docker/full plan get the caps this script expects. No-Docker pool guests
# will fail — that is intentional.
#
# Exit codes: 0 = Docker-ready, 1 = needs a Docker-pool plan/node.
#
set -uo pipefail

RED=$'\033[0;31m'
GREEN=$'\033[0;32m'
YELLOW=$'\033[1;33m'
NC=$'\033[0m'

FAILED=0
WARN=0

check() {
    local name="$1"
    local cmd="${2:-true}"
    if eval "$cmd" >/dev/null 2>&1; then
        printf "%-48s %sOK%s\n" "$name" "$GREEN" "$NC"
    else
        printf "%-48s %sFAIL%s\n" "$name" "$RED" "$NC"
        FAILED=1
    fi
}

warn() {
    printf "%-48s %sWARN%s\n" "$1" "$YELLOW" "$NC"
    WARN=1
}

has_cap() {
    grep -qi "^CapPrm:.*$1" /proc/self/status 2>/dev/null
}

echo "=============================================================="
echo "  Docker readiness check (like a normal VPS)"
echo "=============================================================="
echo

echo "--- Kernel capabilities ---"
grep -iE 'CapInh|CapPrm|CapEff|CapBnd|CapAmb' /proc/self/status | head -5
echo

for c in CAP_NET_ADMIN CAP_SYS_ADMIN CAP_NET_RAW CAP_SYS_PTRACE CAP_SYS_BOOT CAP_SYS_MODULE CAP_DAC_READ_SEARCH CAP_MKNOD CAP_AUDIT_CONTROL CAP_LINUX_IMMUTABLE CAP_MAC_ADMIN CAP_MAC_OVERRIDE CAP_SYS_CHROOT CAP_SYS_RESOURCE CAP_SYS_PACCT CAP_SYS_ADMIN; do
    if has_cap "$c"; then check "$c"; fi
done
echo

echo "--- Namespace / mount operations ---"
if unshare --user true 2>/dev/null; then check "Can create user namespaces (unshare --user)"; else FAILED=1; fi
if mount --version >/dev/null 2>&1 || /bin/mount --help >/dev/null 2>&1; then check "Mount utility available"; else WARN=1; fi
echo

echo "--- Kernel settings ---"
ns=$(cat /proc/sys/kernel/unprivileged_userns_clone 2>/dev/null || echo "n/a")
if [ "$ns" == "1" ]; then check "unprivileged_userns_clone=1"; else warn "unprivileged_userns_clone != 1 ($ns)"; fi
ipf=$(sysctl -n net.ipv4.ip_forward 2>/dev/null || echo "n/a")
if [ "$ipf" == "1" ]; then check "ip_forward enabled"; else warn "ip_forward not 1 ($ipf)"; fi
echo

echo "--- Networking tools ---"
command -v iptables >/dev/null 2>&1 && { command -v ip >/dev/null 2>&1 || command -v nft >/dev/null 2>&1; } && check "iptables + ip/nft available" || warn "iptables + ip/nft missing"
if command -v iptables >/dev/null 2>&1; then
    if iptables -L >/dev/null 2>&1; then check "iptables works"; fi
fi
if command -v nft >/dev/null 2>&1; then
    if nft list ruleset >/dev/null 2>&1; then check "nft works"; fi
fi
echo

echo "--- Docker state ---"
command -v dockerd >/dev/null 2>&1 && check "dockerd installed" || warn "dockerd not installed"
if pgrep -x dockerd >/dev/null 2>&1; then check "Docker daemon running"; fi
ip link show docker0 >/dev/null 2>&1 && check "docker0 bridge present" || warn "docker0 bridge missing"
echo

echo "--- Nested container (shared DinD) ---"
# Writable cgroup2 is required for nested runc.
if mountpoint -q /sys/fs/cgroup 2>/dev/null; then
    if touch /sys/fs/cgroup/.nairacloud-write-test 2>/dev/null; then
        rm -f /sys/fs/cgroup/.nairacloud-write-test
        check "cgroup2 writable"
    else
        warn "cgroup2 read-only (entrypoint should remount rw)"
        mount -o remount,rw /sys/fs/cgroup 2>/dev/null && check "cgroup2 remounted rw" || FAILED=1
    fi
fi
# /proc/keys must be visible (systempaths=unconfined on the outer instance).
if [ -r /proc/keys ]; then check "/proc/keys readable"; else FAILED=1; printf "%-48s %sFAIL%s\n" "/proc/keys readable" "$RED" "$NC"; fi
if pgrep -x dockerd >/dev/null 2>&1; then
    if docker run --rm alpine true >/dev/null 2>&1; then
        check "nested docker run (alpine)"
    else
        printf "%-48s %sFAIL%s\n" "nested docker run (alpine)" "$RED" "$NC"
        FAILED=1
    fi
fi
echo

echo "=============================================================="
if [ $FAILED -eq 0 ] && [ $WARN -eq 0 ]; then
    printf "%sRESULT: VPS IS DOCKER-READY (runs like a normal VPS)%s\n\n" "$GREEN" "$NC"
    printf "Deploy with: docker compose -f backend/docker-compose.yml --profile app up -d\n"
    exit 0
elif [ $FAILED -eq 0 ]; then
    printf "%sRESULT: DOCKER-READY with warnings%s\n\n" "$GREEN" "$NC"
    exit 0
else
    printf "%sRESULT: NOT DOCKER-READY (see FAIL above)%s\n\n" "$RED" "$NC"
    echo "Fixes required (at cluster / node-agent level for shared capSet=docker):"
    echo "  1. Grant CAP_NET_ADMIN + CAP_SYS_ADMIN + SETFCAP (dockerExtraCaps)"
    echo "  2. Custom seccomp allowing keyctl + pivot_root (not default Docker seccomp)"
    echo "  3. --security-opt systempaths=unconfined (unmask /proc/keys)"
    echo "  4. Do NOT set no-new-privileges on shared docker instances"
    echo "  5. Remount /sys/fs/cgroup rw before starting dockerd"
    echo "  Dedicated plans may use --privileged (capSet=full) instead."
    exit 1
fi
