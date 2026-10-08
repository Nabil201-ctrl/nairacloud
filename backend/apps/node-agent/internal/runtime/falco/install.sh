#!/bin/bash
# NairaCloud Falco + Watchdog Installer
# Run as root on compute node

set -euo pipefail

FALCO_VERSION="0.38.0"
INSTALL_DIR="/opt/nairacloud/falco"
WATCHDOG_SCRIPT="/opt/nairacloud/falco/watchdog.sh"
FALCO_RULES="/opt/nairacloud/falco/nairacloud-rules.yaml"
FALCO_CONFIG="/opt/nairacloud/falco/falco.yaml"
SERVICE_FILE="/etc/systemd/system/nairacloud-watchdog.service"

log() {
    echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] $*"
}

# Check if running as root
if [ "$EUID" -ne 0 ]; then
    log "ERROR: Must run as root"
    exit 1
fi

# Detect OS
if [ -f /etc/os-release ]; then
    . /etc/os-release
    OS=$ID
    VERSION=$VERSION_ID
else
    log "ERROR: Cannot detect OS"
    exit 1
fi

log "Installing Falco + NairaCloud Watchdog on $OS $VERSION"

# Install Falco
install_falco() {
    log "Installing Falco $FALCO_VERSION..."
    
    case "$OS" in
        ubuntu|debian)
            # Add Falco repository
            curl -fsSL https://falco.org/repo/falcosecurity-packages.asc | gpg --dearmor -o /usr/share/keyrings/falco-archive-keyring.gpg
            echo "deb [signed-by=/usr/share/keyrings/falco-archive-keyring.gpg] https://download.falco.org/packages/deb stable main" > /etc/apt/sources.list.d/falcosecurity.list
            apt-get update
            apt-get install -y falco=$FALCO_VERSION-*
            ;;
        centos|rhel|fedora|rocky|almalinux)
            curl -fsSL https://falco.org/repo/falcosecurity-packages.asc | gpg --dearmor -o /usr/share/keyrings/falco-archive-keyring.gpg
            echo -e "[falcosecurity]\nname=FalcoSecurity\nbaseurl=https://download.falco.org/packages/rpm/\$releasever/\$basearch/\nenabled=1\ngpgcheck=1\ngpgkey=https://falco.org/repo/falcosecurity-packages.asc" > /etc/yum.repos.d/falcosecurity.repo
            dnf install -y falco-$FALCO_VERSION
            ;;
        *)
            log "ERROR: Unsupported OS: $OS"
            exit 1
            ;;
    esac
    
    # Disable default Falco service (we'll run it via systemd with our config)
    systemctl disable falco 2>/dev/null || true
    systemctl stop falco 2>/dev/null || true
}

# Install NairaCloud rules and config
install_nairacloud_config() {
    log "Installing NairaCloud Falco configuration..."
    
    mkdir -p "$INSTALL_DIR"
    mkdir -p /run/falco
    
    # Copy rules and config (assumes they're in the same directory as this script)
    local script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
    cp "$script_dir/nairacloud-rules.yaml" "$FALCO_RULES"
    cp "$script_dir/falco.yaml" "$FALCO_CONFIG"
    
    # Create symlinks for Falco
    ln -sf "$FALCO_RULES" /etc/falco/falco_rules.local.yaml
    ln -sf "$FALCO_CONFIG" /etc/falco/falco.yaml
}

# Install watchdog
install_watchdog() {
    log "Installing NairaCloud Watchdog..."
    
    local script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
    cp "$script_dir/watchdog.sh" "$WATCHDOG_SCRIPT"
    chmod +x "$WATCHDOG_SCRIPT"
    
    # Install systemd service
    cp "$script_dir/nairacloud-watchdog.service" "$SERVICE_FILE"
    
    # Create log directory
    mkdir -p /var/log/falco
    chown falco:falco /var/log/falco 2>/dev/null || true
    
    # Create quarantine directory
    mkdir -p /var/lib/nairacloud/quarantine
}

# Configure Falco service
configure_falco_service() {
    log "Configuring Falco service..."
    
    cat > /etc/systemd/system/falco.service <<'EOF'
[Unit]
Description=Falco Container Security Monitor
Documentation=https://falco.org/docs/
After=network.target docker.service
Requires=docker.service

[Service]
Type=notify
ExecStart=/usr/bin/falco \
    --config=/etc/falco/falco.yaml \
    --pidfile=/run/falco/falco.pid
Restart=always
RestartSec=10
StandardOutput=journal
StandardError=journal
LimitNOFILE=1048576
LimitMEMLOCK=infinity

# Security
NoNewPrivileges=yes
PrivateTmp=yes
ProtectSystem=strict
ProtectHome=yes
ReadWritePaths=/run/falco /var/log/falco /var/lib/nairacloud
CapabilityBoundingSet=CAP_SYS_PTRACE CAP_DAC_READ_SEARCH CAP_SYS_RESOURCE CAP_SYS_ADMIN CAP_NET_ADMIN CAP_IPC_LOCK CAP_IPC_OWNER CAP_SYS_RESOURCE

[Install]
WantedBy=multi-user.target
EOF
    
    systemctl daemon-reload
    systemctl enable falco
    systemctl enable nairacloud-watchdog
}

# Verify installation
verify_installation() {
    log "Verifying installation..."
    
    # Check Falco binary
    if ! command -v falco &> /dev/null; then
        log "ERROR: Falco not installed"
        return 1
    fi
    
    # Check rules file
    if [ ! -f "$FALCO_RULES" ]; then
        log "ERROR: Rules file not found"
        return 1
    fi
    
    # Test Falco config
    if ! falco --validate /etc/falco/falco.yaml 2>/dev/null; then
        log "WARNING: Falco config validation failed (may need kernel headers)"
    fi
    
    # Check watchdog script
    if [ ! -x "$WATCHDOG_SCRIPT" ]; then
        log "ERROR: Watchdog script not executable"
        return 1
    fi
    
    log "Installation verified successfully"
    return 0
}

# Main
main() {
    log "Starting NairaCloud Falco + Watchdog installation"
    
    install_falco
    install_nairacloud_config
    install_watchdog
    configure_falco_service
    
    if verify_installation; then
        log "SUCCESS: Installation complete"
        log ""
        log "To start services:"
        log "  systemctl start falco"
        log "  systemctl start nairacloud-watchdog"
        log ""
        log "To check status:"
        log "  systemctl status falco"
        log "  systemctl status nairacloud-watchdog"
        log ""
        log "To view logs:"
        log "  journalctl -u falco -f"
        log "  journalctl -u nairacloud-watchdog -f"
    else
        log "ERROR: Installation verification failed"
        exit 1
    fi
}

main "$@"