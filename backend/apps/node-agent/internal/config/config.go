package config

import (
	"os"
	"strconv"
	"strings"
	"time"
)

// defaultAgentVersion is the fallback when no env override or install stamp exists.
const defaultAgentVersion = "0.2.0"

type Config struct {
	ListenAddr        string
	ControlPlaneURL   string
	NodeName          string
	NodeID            string
	Provider          string
	Region            string
	HMACSecret        string
	HeartbeatEvery    time.Duration
	TotalCPU          float64
	TotalRAMMb        int
	TotalStorageGb    int
	ReservedCPU       float64
	ReservedRAMMb     int
	ReservedStorageGb int
	ImageUbuntu2204   string
	ImageUbuntu2404   string
	ImageDebian12     string
	ImageAlma9        string
	SSHPortStart      int
	AgentVersion      string
	// InstanceCapSet controls how restrictive created instances are.
	//   "minimal"  = strict baseline caps only (current default before this change).
	//   "docker"   = baseline + Docker-in-Docker caps (default: docker works inside instances).
	//   "full"     = --privileged instances (unrestricted, like a normal VPS).
	InstanceCapSet    string
}

func Load() Config {
	return Config{
		ListenAddr:        env("AGENT_LISTEN", ":8443"),
		ControlPlaneURL:   env("CONTROL_PLANE_URL", "http://localhost:3000"),
		NodeName:          env("NODE_NAME", "NODE-01"),
		NodeID:            env("NODE_ID", ""),
		Provider:          env("NODE_PROVIDER", "interserver"),
		Region:            env("NODE_REGION", "us-east"),
		HMACSecret:        env("AGENT_HMAC_SECRET", "change-me-agent-hmac-secret-min-32"),
		HeartbeatEvery:    time.Duration(envInt("HEARTBEAT_SECONDS", 15)) * time.Second,
		TotalCPU:          envFloat("TOTAL_CPU", 8),
		TotalRAMMb:        envInt("TOTAL_RAM_MB", 32768),
		TotalStorageGb:    envInt("TOTAL_STORAGE_GB", 500),
		ReservedCPU:       envFloat("RESERVED_CPU", 1),
		ReservedRAMMb:     envInt("RESERVED_RAM_MB", 4096),
		ReservedStorageGb: envInt("RESERVED_STORAGE_GB", 50),
		ImageUbuntu2204:   env("IMAGE_UBUNTU_2204", "nairacloud/bootstrap:ubuntu-22.04"),
		ImageUbuntu2404:   env("IMAGE_UBUNTU_2404", "nairacloud/bootstrap:ubuntu-24.04"),
		ImageDebian12:     env("IMAGE_DEBIAN_12", "nairacloud/bootstrap:debian-12"),
		ImageAlma9:        env("IMAGE_ALMALINUX_9", "nairacloud/bootstrap:almalinux-9"),
		SSHPortStart:      envInt("SSH_PORT_START", 22000),
		AgentVersion:      agentVersion(),
		InstanceCapSet:    env("NAIRACLOUD_INSTANCE_CAP_SET", "docker"),
	}
}

// agentVersion prefers the explicit AGENT_VERSION env, then the version stamp
// written by the self-updater when a release is installed, then the compiled
// default. This keeps the control plane's reported version equal to the release
// that is actually running after an in-place swap.
func agentVersion() string {
	if v := os.Getenv("AGENT_VERSION"); v != "" {
		return v
	}
	path := os.Getenv("AGENT_VERSION_FILE")
	if path == "" {
		path = "/opt/nairacloud/agent.version"
	}
	if b, err := os.ReadFile(path); err == nil {
		if v := strings.TrimSpace(string(b)); v != "" {
			return v
		}
	}
	return defaultAgentVersion
}

func env(k, d string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return d
}

func envInt(k string, d int) int {
	if v := os.Getenv(k); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			return n
		}
	}
	return d
}

func envFloat(k string, d float64) float64 {
	if v := os.Getenv(k); v != "" {
		if n, err := strconv.ParseFloat(v, 64); err == nil {
			return n
		}
	}
	return d
}
