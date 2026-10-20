#!/bin/bash
set -euo pipefail

# NairaCloud bootstrap entrypoint
# Injects SSH_PUBLIC_KEY into authorized_keys for root.
# Guest sshd listens on container :22 only. The node agent maps a high host
# port (22000+) → 22. Never DNAT or bind the host node's own SSH port 22.

SSH_PUBLIC_KEY="${SSH_PUBLIC_KEY:-}"
ROOT_PASSWORD="${ROOT_PASSWORD:-}"

# Setup root .ssh
mkdir -p /root/.ssh /run/sshd /var/run/sshd
chmod 700 /root/.ssh

# Inject SSH public key if provided
if [ -n "$SSH_PUBLIC_KEY" ]; then
    echo "$SSH_PUBLIC_KEY" > /root/.ssh/authorized_keys
    chmod 600 /root/.ssh/authorized_keys
    chown root:root /root/.ssh/authorized_keys
    echo "SSH public key injected"
else
    echo "WARNING: No SSH_PUBLIC_KEY provided"
fi

# Guest sshd policy. OpenSSH is first-match-wins; put overrides in
# sshd_config.d and keep them consistent with whether a root password exists.
mkdir -p /etc/ssh/sshd_config.d
if [ -n "$ROOT_PASSWORD" ]; then
    echo "root:$ROOT_PASSWORD" | chpasswd
fi
if [ -n "$ROOT_PASSWORD" ] || [ "$PASSWORD_AUTH" = "yes" ]; then
    printf '%s\n' \
      'Port 22' \
      'PermitRootLogin yes' \
      'PasswordAuthentication yes' \
      'PubkeyAuthentication yes' \
      'KbdInteractiveAuthentication no' \
      'UsePAM yes' \
      'MaxAuthTries 6' \
      'LoginGraceTime 30' \
      'X11Forwarding no' \
      'AllowTcpForwarding yes' \
      'ClientAliveInterval 60' \
      'ClientAliveCountMax 60' \
      > /etc/ssh/sshd_config.d/10-nairacloud.conf
    # Main file may still say PasswordAuthentication no (image default); force yes.
    if [ -f /etc/ssh/sshd_config ]; then
        sed -i -E 's/^#?PermitRootLogin.*/PermitRootLogin yes/' /etc/ssh/sshd_config || true
        sed -i -E 's/^#?PasswordAuthentication.*/PasswordAuthentication yes/' /etc/ssh/sshd_config || true
    fi
    echo "PasswordAuthentication enabled"
else
    printf '%s\n' \
      'Port 22' \
      'PermitRootLogin prohibit-password' \
      'PasswordAuthentication no' \
      'PubkeyAuthentication yes' \
      'KbdInteractiveAuthentication no' \
      'UsePAM yes' \
      'MaxAuthTries 4' \
      'LoginGraceTime 20' \
      'X11Forwarding no' \
      'AllowTcpForwarding yes' \
      'ClientAliveInterval 60' \
      'ClientAliveCountMax 60' \
      > /etc/ssh/sshd_config.d/10-nairacloud.conf
    echo "WARNING: No ROOT_PASSWORD — password login disabled (pubkey only)"
fi

# Overlay EXDEV heal for apt/dpkg (containerd overlay + nouserxattr).
# unlink() of image-layer files like status-old fails with
# "Invalid cross-device link"; move backups to tmpfs and install a Pre-Invoke hook.
heal_dpkg_overlay() {
    command -v apt-get >/dev/null 2>&1 || return 0
    mkdir -p /etc/apt/apt.conf.d /var/log/apt /var/lib/dpkg/updates
    cat > /etc/apt/apt.conf.d/99-nairacloud-overlay <<'EOF'
DPkg::Pre-Invoke {"if [ -e /var/lib/dpkg/status-old ]; then mv -f /var/lib/dpkg/status-old /tmp/nc-dpkg-status-old 2>/dev/null || true; rm -f /tmp/nc-dpkg-status-old 2>/dev/null || true; fi; rm -f /var/lib/dpkg/updates/* 2>/dev/null || true; if [ -e /var/log/apt/eipp.log.xz ]; then mv -f /var/log/apt/eipp.log.xz /tmp/nc-eipp 2>/dev/null || true; rm -f /tmp/nc-eipp 2>/dev/null || true; fi";};
EOF
    for f in /var/lib/dpkg/status-old /var/lib/dpkg/status-new; do
        if [ -e "$f" ]; then
            mv -f "$f" "/tmp/nc-$(basename "$f")" 2>/dev/null || true
            rm -f "/tmp/nc-$(basename "$f")" 2>/dev/null || true
        fi
    done
    if [ -e /var/log/apt/eipp.log.xz ]; then
        mv -f /var/log/apt/eipp.log.xz /tmp/nc-eipp 2>/dev/null || true
        rm -f /tmp/nc-eipp 2>/dev/null || true
    fi
    rm -f /var/lib/dpkg/updates/* 2>/dev/null || true
    if [ -f /var/lib/dpkg/status ]; then
        cp -a /var/lib/dpkg/status /var/lib/dpkg/status.__nc 2>/dev/null && \
            mv -f /var/lib/dpkg/status.__nc /var/lib/dpkg/status 2>/dev/null || true
    fi
}
heal_dpkg_overlay || true

# Ensure openssh-server is present (Alpine snapshots / custom images).
if ! command -v sshd >/dev/null 2>&1 && [ ! -x /usr/sbin/sshd ] && [ ! -x /usr/bin/sshd ]; then
    echo "sshd missing — installing openssh-server inside the instance"
    if command -v apk >/dev/null 2>&1; then
        apk add --no-cache openssh openssh-server openssh-keygen || apk add --no-cache openssh
    elif command -v apt-get >/dev/null 2>&1; then
        apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends openssh-server
    elif command -v dnf >/dev/null 2>&1; then
        dnf -y install openssh-server
    elif command -v yum >/dev/null 2>&1; then
        yum -y install openssh-server
    else
        echo "ERROR: no package manager found to install openssh-server" >&2
        exit 1
    fi
fi

# Generate host keys if missing
if [ ! -f /etc/ssh/ssh_host_ed25519_key ] && [ ! -f /etc/ssh/ssh_host_rsa_key ]; then
    ssh-keygen -A
fi

# Execute the main command (typically sshd). Guest-only :22.
exec "$@"
