package config

import (
	"os"
	"strconv"
	"time"
)

type Config struct {
	ListenAddr       string
	ControlPlaneURL  string
	NodeName         string
	NodeID           string
	Provider         string
	Region           string
	HMACSecret       string
	HeartbeatEvery   time.Duration
	TotalCPU         float64
	TotalRAMMb       int
	TotalStorageGb   int
	ReservedCPU      float64
	ReservedRAMMb    int
	ReservedStorageGb int
	ImageUbuntu2204  string
	ImageUbuntu2404  string
	ImageDebian12    string
	ImageAlma9       string
	SSHPortStart     int
	AgentVersion     string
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
		AgentVersion:      "0.1.0",
	}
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
