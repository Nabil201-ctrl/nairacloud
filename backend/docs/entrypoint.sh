#!/bin/bash
set -euo pipefail

# NairaCloud bootstrap entrypoint
# Injects SSH_PUBLIC_KEY into authorized_keys for root

SSH_PUBLIC_KEY="${SSH_PUBLIC_KEY:-}"
ROOT_PASSWORD="${ROOT_PASSWORD:-}"

# Setup root .ssh
mkdir -p /root/.ssh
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

# Generate host keys if missing
if [ ! -f /etc/ssh/ssh_host_rsa_key ]; then
    ssh-keygen -A
fi

# Execute the main command (typically sshd)
exec "$@"