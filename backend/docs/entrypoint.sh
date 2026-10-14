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

# Set root password if provided (for break-glass console access)
if [ -n "$ROOT_PASSWORD" ]; then
    echo "root:$ROOT_PASSWORD" | chpasswd
    echo "Root password set"
fi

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
