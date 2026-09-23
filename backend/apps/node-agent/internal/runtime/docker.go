package runtime

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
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
	RAMMb        int     `json:"ramMb"`
	StorageGb    int     `json:"storageGb"`
	SSHPublicKey string `json:"sshPublicKey"`
	RootPassword string `json:"rootPassword"`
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
	// secretsBase is the host directory that holds per-instance credential
	// files. Each instance writes <secretsBase>/<instanceId>/credentials.conf
	// (mode 0600) which is mounted read-only into the container as
	// /run/nairacloud/credentials.conf so ssh keys and root passwords never
	// appear in `docker inspect` or the process environment.
	secretsBase string
}

func New(cfg config.Config) *DockerRuntime {
	return &DockerRuntime{
		cfg:         cfg,
		ports:       map[string]int{},
		next:        cfg.SSHPortStart,
		secretsBase: envDefault("NAIRACLOUD_SECRETS_DIR", "/var/lib/nairacloud"),
	}
}

func (d *DockerRuntime) Name(id string) string { return "nc-" + id }

// writeCredentials writes SSH_PUBLIC_KEY / ROOT_PASSWORD for an instance into a
// 0600 file owned by the current user and returns the host path. Setting a root
// password only makes sense on its own; the entrypoint applies whichever are
// present.
func (d *DockerRuntime) writeCredentials(id string, key, password string) (string, error) {
	dir := filepath.Join(d.secretsBase, id)
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return "", err
	}
	var sb strings.Builder
	if password != "" {
		sb.WriteString("ROOT_PASSWORD=")
		sb.WriteString(shellEscape(password))
		sb.WriteString("\n")
	}
	if key != "" {
		sb.WriteString("SSH_PUBLIC_KEY=")
		sb.WriteString(shellEscape(key))
		sb.WriteString("\n")
	}
	p := filepath.Join(dir, "credentials.conf")
	if err := os.WriteFile(p, []byte(sb.String()), 0o600); err != nil {
		return "", err
	}
	if err := os.Chown(p, os.Getuid(), os.Getgid()); err != nil {
		return "", err
	}
	return p, nil
}

func (d *DockerRuntime) removeCredentials(id string) {
	_ = os.RemoveAll(filepath.Join(d.secretsBase, id))
}

// readCredentials parses the on-disk credentials.conf for an existing
// instance. Rebuild uses it so re-imaging an instance never loses SSH access.
func (d *DockerRuntime) readCredentials(id string) (sshKey, rootPassword string) {
	b, err := os.ReadFile(filepath.Join(d.secretsBase, id, "credentials.conf"))
	if err != nil {
		return "", ""
	}
	for _, line := range strings.Split(string(b), "\n") {
		line = strings.TrimSpace(line)
		switch {
		case strings.HasPrefix(line, "SSH_PUBLIC_KEY="):
			sshKey = unquoteShell(line[len("SSH_PUBLIC_KEY="):])
		case strings.HasPrefix(line, "ROOT_PASSWORD="):
			rootPassword = unquoteShell(line[len("ROOT_PASSWORD="):])
		}
	}
	return sshKey, rootPassword
}

func unquoteShell(s string) string {
	s = strings.TrimPrefix(s, "'")
	s = strings.TrimSuffix(s, "'")
	return strings.ReplaceAll(s, `'\''`, "'")
}

func (d *DockerRuntime) Create(spec Spec) (Ref, error) {
	d.mu.Lock()
	port := d.next
	d.next++
	d.ports[spec.InstanceID] = port
	d.mu.Unlock()

	image := d.mapImage(spec.Image)
	name := d.Name(spec.InstanceID)
	_ = exec.Command("docker", "rm", "-f", name).Run()
	creds, err := d.writeCredentials(spec.InstanceID, spec.SSHPublicKey, spec.RootPassword)
	if err != nil {
		return Ref{}, fmt.Errorf("write credentials: %w", err)
	}

	args := []string{
		"run", "-d",
		"--name", name,
		"--hostname", spec.Hostname,
		"--restart", "unless-stopped",
		"--init",
		"--memory", fmt.Sprintf("%dm", spec.RAMMb),
		"--cpus", fmt.Sprintf("%.2f", spec.CPU),
		"--pids-limit", "1024",
		"--security-opt", "no-new-privileges",
		"--cap-drop", "ALL",
		"--cap-add", "CHOWN",
		"--cap-add", "DAC_OVERRIDE",
		"--cap-add", "FOWNER",
		"--cap-add", "FSETID",
		"--cap-add", "KILL",
		"--cap-add", "SETGID",
		"--cap-add", "SETPCAP",
		"--cap-add", "SETUID",
		"--cap-add", "NET_BIND_SERVICE",
		"--cap-add", "NET_RAW",
		"--cap-add", "SYS_CHROOT",
		"--cap-add", "AUDIT_WRITE",
		"--mount", "type=tmpfs,destination=/tmp",
		"-p", fmt.Sprintf("%d:22", port),
		"-v", creds + ":/run/nairacloud/credentials.conf:ro",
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
	err := run("docker", "rm", "-f", d.Name(id))
	d.removeCredentials(id)
	return err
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
	// Rebuilds must never lose the instance's SSH access: carry forward the
	// stored credentials when the caller did not supply fresh ones.
	if spec.SSHPublicKey == "" || spec.RootPassword == "" {
		oldKey, oldPass := d.readCredentials(id)
		if spec.SSHPublicKey == "" {
			spec.SSHPublicKey = oldKey
		}
		if spec.RootPassword == "" {
			spec.RootPassword = oldPass
		}
	}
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
	out, err := exec.Command("docker", "ps", "-a", "--format", "{{.ID}}\t{{.Names}}\t{{.Image}}").Output()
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
		// Memory/CPU limits are not available as `docker ps` template fields;
		// inspect each container individually.
		insp, err := exec.Command("docker", "inspect", "-f",
			"{{.HostConfig.Memory}}|{{.HostConfig.NanoCpus}}", c.ID).Output()
		if err == nil {
			lim := strings.Split(strings.TrimSpace(string(insp)), "|")
			if len(lim) == 2 {
				if m, err := strconv.ParseInt(strings.TrimSpace(lim[0]), 10, 64); err == nil && m > 0 {
					c.RAMMb = int(m / (1024 * 1024))
				}
				if n, err := strconv.ParseInt(strings.TrimSpace(lim[1]), 10, 64); err == nil && n > 0 {
					c.CPULimit = float64(n) / 1_000_000_000.0
				}
			}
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

func envDefault(k, d string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return d
}

// shellEscape single-quotes a value for use inside a sourced shell file.
// Simple single-quote wrapping is safe for the credential values we write;
// the entrypoint only ever does `SSH_PUBLIC_KEY='...'`.
func shellEscape(s string) string {
	return "'" + strings.ReplaceAll(s, "'", `'\''`) + "'"
}
