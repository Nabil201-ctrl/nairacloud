package runtime

import (
	"fmt"
	"os/exec"
	"strconv"
	"strings"
	"sync"

	"github.com/nairacloud/node-agent/internal/config"
)

type Spec struct {
	InstanceID   string `json:"instanceId"`
	Hostname     string `json:"hostname"`
	Image        string `json:"image"`
	CPU          float64 `json:"cpu"`
	RAMMb        int    `json:"ramMb"`
	StorageGb    int    `json:"storageGb"`
	SSHPublicKey string `json:"sshPublicKey"`
	NodeID       string `json:"nodeId"`
}

type Ref struct {
	InstanceID string `json:"instanceId"`
	NodeID     string `json:"nodeId"`
	Provider   string `json:"provider"`
	ExternalID string `json:"externalId"`
	IP         string `json:"ip,omitempty"`
	SSHPort    int    `json:"sshPort,omitempty"`
}

type Metrics struct {
	CPUPct    float64 `json:"cpuPct"`
	RAMMb     int     `json:"ramMb"`
	DiskGb    float64 `json:"diskGb"`
	NetworkMb float64 `json:"networkMb"`
	Timestamp int64   `json:"timestamp"`
}

type DockerRuntime struct {
	cfg   config.Config
	mu    sync.Mutex
	ports map[string]int
	next  int
}

func New(cfg config.Config) *DockerRuntime {
	return &DockerRuntime{cfg: cfg, ports: map[string]int{}, next: cfg.SSHPortStart}
}

func (d *DockerRuntime) Name(id string) string { return "nc-" + id }

func (d *DockerRuntime) Create(spec Spec) (Ref, error) {
	d.mu.Lock()
	port := d.next
	d.next++
	d.ports[spec.InstanceID] = port
	d.mu.Unlock()

	image := d.mapImage(spec.Image)
	name := d.Name(spec.InstanceID)
	_ = exec.Command("docker", "rm", "-f", name).Run()

	args := []string{
		"run", "-d",
		"--name", name,
		"--hostname", spec.Hostname,
		"--restart", "unless-stopped",
		"--memory", fmt.Sprintf("%dm", spec.RAMMb),
		"--cpus", fmt.Sprintf("%.2f", spec.CPU),
		"-p", fmt.Sprintf("%d:22", port),
		"-e", "SSH_PUBLIC_KEY=" + spec.SSHPublicKey,
		"-l", "nairacloud.instance=" + spec.InstanceID,
		image,
	}
	out, err := exec.Command("docker", args...).CombinedOutput()
	if err != nil {
		return Ref{}, fmt.Errorf("docker run: %s: %w", strings.TrimSpace(string(out)), err)
	}
	cid := strings.TrimSpace(string(out))
	ip := inspectIP(name)
	return Ref{
		InstanceID: spec.InstanceID,
		NodeID:     spec.NodeID,
		Provider:   d.cfg.Provider,
		ExternalID: cid,
		IP:         ip,
		SSHPort:    port,
	}, nil
}

func (d *DockerRuntime) Delete(id string) error {
	return run("docker", "rm", "-f", d.Name(id))
}
func (d *DockerRuntime) Start(id string) error {
	return run("docker", "start", d.Name(id))
}
func (d *DockerRuntime) Stop(id string) error {
	return run("docker", "stop", d.Name(id))
}
func (d *DockerRuntime) Restart(id string) error {
	return run("docker", "restart", d.Name(id))
}
func (d *DockerRuntime) Rebuild(id, image string, spec Spec) (Ref, error) {
	_ = d.Delete(id)
	spec.Image = image
	return d.Create(spec)
}

func (d *DockerRuntime) Metrics(id string) (Metrics, error) {
	name := d.Name(id)
	out, err := exec.Command("docker", "stats", name, "--no-stream", "--format", "{{.CPUPerc}} {{.MemUsage}}").Output()
	if err != nil {
		return Metrics{}, err
	}
	fields := strings.Fields(string(out))
	cpu := 0.0
	if len(fields) > 0 {
		cpu, _ = strconv.ParseFloat(strings.TrimSuffix(fields[0], "%"), 64)
	}
	return Metrics{CPUPct: cpu, RAMMb: 0, DiskGb: 0, NetworkMb: 0}, nil
}

func (d *DockerRuntime) mapImage(logical string) string {
	switch logical {
	case "ubuntu-24.04":
		return d.cfg.ImageUbuntu2404
	case "debian-12":
		return d.cfg.ImageDebian12
	case "almalinux-9":
		return d.cfg.ImageAlma9
	default:
		return d.cfg.ImageUbuntu2204
	}
}

func inspectIP(name string) string {
	out, err := exec.Command("docker", "inspect", "-f", "{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}", name).Output()
	if err != nil {
		return ""
	}
	return strings.TrimSpace(string(out))
}

func run(name string, args ...string) error {
	out, err := exec.Command(name, args...).CombinedOutput()
	if err != nil {
		return fmt.Errorf("%s %s: %s: %w", name, strings.Join(args, " "), strings.TrimSpace(string(out)), err)
	}
	return nil
}
