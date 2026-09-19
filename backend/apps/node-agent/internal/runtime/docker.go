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

// Container describes a Docker container discovered on the host, including
// pre-existing containers that the control plane never created. Used by the
// capacity endpoint and heartbeat so the control plane can reconcile actual
// usage against its sellable pool.
type Container struct {
	ID     string  `json:"id"`
	Name   string  `json:"name"`
	Image  string  `json:"image"`
	CPULimit float64 `json:"cpuLimit"`
	RAMMb   int     `json:"ramMb"`
	StorageGb int   `json:"storageGb"`
}

// List enumerates every container on the host via `docker ps -a`, returning
// their configured resource limits. Containers the control plane never created
// are still counted so their resources are not double-sold.
func (d *DockerRuntime) List() ([]Container, error) {
	out, err := exec.Command("docker", "ps", "-a", "--format",
		"{{.ID}}\t{{.Names}}\t{{.Image}}\t{{.MemLimit}}\t{{.CPULimit}}").Output()
	if err != nil {
		// `docker ps` may fail before Docker is installed; treat as empty.
		return []Container{}, nil
	}
	var cs []Container
	for _, line := range strings.Split(strings.TrimSpace(string(out)), "\n") {
		line = strings.TrimSpace(line)
		if line == "" {
			continue
		}
		f := strings.Split(line, "\t")
		c := Container{ID: f[0]}
		if len(f) > 1 {
			c.Name = f[1]
		}
		if len(f) > 2 {
			c.Image = f[2]
		}
		if len(f) > 3 {
			c.RAMMb = parseMemLimitMB(f[3])
		}
		if len(f) > 4 {
			c.CPULimit = parseCPULimit(f[4])
		}
		cs = append(cs, c)
	}
	return cs, nil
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

// Used aggregates the configured resource limits of every container on the
// host, including pre-existing containers the control plane never created.
// This is the "real" usage the control plane reconciles against its
// sellable pool so a newly-added server is not double-sold.
func (d *DockerRuntime) Used() (cpu float64, ramMb int, storageGb int) {
	cs, err := d.List()
	if err != nil {
		return 0, 0, 0
	}
	for _, c := range cs {
		cpu += c.CPULimit
		ramMb += c.RAMMb
		storageGb += c.StorageGb
	}
	return cpu, ramMb, storageGb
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

// parseMemLimitMB parses Docker's MemLimit template value (e.g. "512MiB",
// "1.5GiB", "2048m") into whole megabytes. Unknown/zero values return 0.
func parseMemLimitMB(raw string) int {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return 0
	}
	// Docker reports e.g. "512MiB" / "1.5GiB"; fall back to plain MB.
	if strings.HasSuffix(raw, "MiB") {
		v, _ := strconv.ParseFloat(strings.TrimSuffix(raw, "MiB"), 64)
		return int(v)
	}
	if strings.HasSuffix(raw, "GiB") {
		v, _ := strconv.ParseFloat(strings.TrimSuffix(raw, "GiB"), 64)
		return int(v * 1024)
	}
	if strings.HasSuffix(raw, "KiB") {
		v, _ := strconv.ParseFloat(strings.TrimSuffix(raw, "KiB"), 64)
		return int(v / 1024)
	}
	v, _ := strconv.Atoi(raw)
	return v
}

// parseCPULimit parses Docker's CPULimit template value (e.g. "1.50", "2").
func parseCPULimit(raw string) float64 {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return 0
	}
	v, _ := strconv.ParseFloat(raw, 64)
	return v
}
