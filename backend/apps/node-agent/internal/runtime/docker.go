package runtime

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/nairacloud/node-agent/internal/config"
)

// dockerCapSetSeccomp is the default Docker seccomp profile plus the syscalls
// nested runc needs on shared hosts (session keyring + pivot_root).
//
//go:embed seccomp/docker-capset.json
var dockerCapSetSeccomp []byte

type Spec struct {
	InstanceID   string  `json:"instanceId"`
	Hostname     string  `json:"hostname"`
	Image        string  `json:"image"`
	CPU          float64 `json:"cpu"`
	RAMMb        int     `json:"ramMb"`
	StorageGb    int     `json:"storageGb"`
	SSHPublicKey string  `json:"sshPublicKey"`
	RootPassword string  `json:"rootPassword"`
	NodeID       string  `json:"nodeId"`
	/**
	 * CapSet overrides the node-level NAIRACLOUD_INSTANCE_CAP_SET for this
	 * instance. "minimal", "docker", or "full" — only "full" (privileged)
	 * is allowed for dedicated/single-tenant plans.
	 */
	CapSet string `json:"capSet,omitempty"`
	/** Public IPv4 of the host node. The MOTD shows this instead of the
	 *  container's docker0 address (172.17.x.x) so users see their real
	 *  public address in the welcome banner. */
	NodePublicIp string `json:"nodePublicIp,omitempty"`
	/** Friendly name of the host node, shown in the MOTD so users know which
	 *  physical machine their instance lives on. */
	NodeName string `json:"nodeName,omitempty"`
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

// ServiceInfo is one container running inside an instance (nested DinD).
type ServiceInfo struct {
	Name   string `json:"name"`
	Image  string `json:"image"`
	State  string `json:"state"`  // running | exited | created | …
	Status string `json:"status"` // human "Up 2 hours" / "Exited (1) …"
	Healthy bool  `json:"healthy"`
}

// InstanceHealth is the agent probe for a managed instance and its services.
type InstanceHealth struct {
	InstanceID      string        `json:"instanceId"`
	Status          string        `json:"status"` // healthy | degraded | down
	Running         bool          `json:"running"`
	DockerAvailable bool          `json:"dockerAvailable"`
	Services        []ServiceInfo `json:"services"`
	RunningServices int           `json:"runningServices"`
	TotalServices   int           `json:"totalServices"`
	CheckedAt       int64         `json:"checkedAt"`
	Message         string        `json:"message,omitempty"`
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
	// portsFile persists the instance->sshHostPort map so a rebuild or agent
	// restart reuses the instance's original public port instead of handing
	// out a new one (a customer's IPv4 address must not change on rebuild).
	portsFile string
}

func New(cfg config.Config) *DockerRuntime {
	d := &DockerRuntime{
		cfg:         cfg,
		secretsBase: envDefault("NAIRACLOUD_SECRETS_DIR", "/var/lib/nairacloud"),
	}
	d.portsFile = filepath.Join(d.secretsBase, "ports.json")
	if p, err := d.loadPorts(); err == nil {
		d.ports = p
	} else {
		d.ports = map[string]int{}
	}
	next := cfg.SSHPortStart
	for _, port := range d.ports {
		if port >= next {
			next = port + 1
		}
	}
	d.next = next
	return d
}

// loadPorts restores the persisted instance->port map. Missing or corrupt
// files degrade to an empty map; live container ports are still guarded at
// allocation time via portTakenHost so a stale file cannot cause collisions.
func (d *DockerRuntime) loadPorts() (map[string]int, error) {
	b, err := os.ReadFile(d.portsFile)
	if err != nil {
		if os.IsNotExist(err) {
			return map[string]int{}, nil
		}
		return map[string]int{}, err
	}
	m := map[string]int{}
	if err := json.Unmarshal(b, &m); err != nil {
		return map[string]int{}, err
	}
	return m, nil
}

// savePorts atomically writes the reservation file.
func (d *DockerRuntime) savePorts() error {
	b, err := json.Marshal(d.ports)
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(d.portsFile), 0o700); err != nil {
		return err
	}
	tmp := d.portsFile + ".tmp"
	if err := os.WriteFile(tmp, b, 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, d.portsFile)
}

// reservePort returns the stable public port for an instance, allocating a new
// one on first use and persisting the mapping. Subsequent calls (including
// rebuilds) return the same port so the customer's IPv4 never changes.
func (d *DockerRuntime) reservePort(instanceID string) int {
	d.mu.Lock()
	defer d.mu.Unlock()
	if p, ok := d.ports[instanceID]; ok {
		return p
	}
	for d.portTakenHost(d.next) {
		d.next++
	}
	p := d.next
	d.next++
	d.ports[instanceID] = p
	_ = d.savePorts()
	return p
}

// portTakenHost reports whether something already listens on host:port (docker
// proxies bind 0.0.0.0, so an in-use published port shows up here).
func (d *DockerRuntime) portTakenHost(port int) bool {
	if port > 65535 {
		return true
	}
	l, err := net.Listen("tcp", fmt.Sprintf(":%d", port))
	if err != nil {
		return true
	}
	_ = l.Close()
	return false
}

// platformCapSet is the long-standing baseline of caps granted to every
// managed instance; it stays in place regardless of the profile.
var platformCapSet = []string{
	"CHOWN", "DAC_OVERRIDE", "FOWNER", "FSETID", "KILL", "SETGID",
	"SETPCAP", "SETUID", "NET_BIND_SERVICE", "NET_RAW", "SYS_CHROOT",
	"AUDIT_WRITE",
}

// dockerExtraCaps grants what inner dockerd/runc need on shared hosts without
// --privileged: bridge/iptables helpers, mounts, and SETFCAP so nested
// containers can apply Docker's default capability set (CapBnd must include it).
var dockerExtraCaps = []string{
	"NET_ADMIN", "SYS_ADMIN", "DAC_READ_SEARCH", "MKNOD", "SETFCAP",
}

// containerCapabilities returns the --cap-add list and whether to use
// --privileged instead. The instance profile is chosen via
// NAIRACLOUD_INSTANCE_CAP_SET: "minimal" (baseline only), "docker"
// (baseline + Docker caps, dedicated nodes only), or "full" (privileged).
func (d *DockerRuntime) containerCapabilities(spec Spec) (caps []string, privileged bool) {
	// Determine the effective cap set: per-instance override (from the plan)
	// takes priority over the node-level default.
	effective := spec.CapSet
	if effective == "" {
		effective = d.cfg.InstanceCapSet
	}
	switch effective {
	case "full":
		return nil, true
	case "minimal":
		return platformCapSet, false
	case "docker":
		fallthrough
	default:
		out := make([]string, 0, len(platformCapSet)+len(dockerExtraCaps))
		out = append(out, platformCapSet...)
		out = append(out, dockerExtraCaps...)
		return out, false
	}
}

// effectiveCapSet returns the resolved capability profile string for labeling
// and security-opt selection. Per-instance CapSet wins; otherwise the node
// default; empty node default means "docker".
func (d *DockerRuntime) effectiveCapSet(spec Spec) string {
	if spec.CapSet != "" {
		return spec.CapSet
	}
	if d.cfg.InstanceCapSet != "" {
		return d.cfg.InstanceCapSet
	}
	return "docker"
}

// ensureDockerSeccomp writes the embedded shared-DinD seccomp profile to disk
// (idempotent) and returns its absolute path for --security-opt seccomp=.
func ensureDockerSeccomp() (string, error) {
	dir := envDefault("NAIRACLOUD_SECRETS_DIR", "/var/lib/nairacloud")
	path := filepath.Join(dir, "seccomp-docker.json")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", err
	}
	if err := os.WriteFile(path, dockerCapSetSeccomp, 0o644); err != nil {
		return "", err
	}
	return path, nil
}

// blockSmtp drops TCP traffic from a managed container to destination port 25,
// enforcing the platform rule that outbound SMTP is blocked on every instance.
// The rule lives in the host's FORWARD chain (container bridged traffic) so it
// survives container restarts; host reboots flush it, which EnforceSmtpPolicy
// repairs at agent startup.
func (d *DockerRuntime) blockSmtp(ip string) {
	if ip == "" {
		return
	}
	args := []string{"FORWARD", "-s", ip, "-p", "tcp", "--dport", "25", "-j", "DROP"}
	if exec.Command("iptables", append([]string{"-C"}, args...)...).Run() == nil {
		return
	}
	_ = exec.Command("iptables", append([]string{"-I", "FORWARD", "1"}, args[1:]...)...).Run()
}

func (d *DockerRuntime) unblockSmtp(ip string) {
	if ip == "" {
		return
	}
	_ = exec.Command("iptables", "-D", "FORWARD", "-s", ip, "-p", "tcp", "--dport", "25", "-j", "DROP").Run()
}

// EnforceSmtpPolicy re-applies the outbound-SMTP block to every running managed
// container. Called at agent startup so a host reboot (which flushes
// iptables) does not silently lift the AUP's default SMTP block.
func (d *DockerRuntime) EnforceSmtpPolicy() {
	out, err := exec.Command("docker", "ps", "-q", "--filter", "label=nairacloud.instance").Output()
	if err != nil {
		return
	}
	for _, cid := range strings.Fields(string(out)) {
		d.blockSmtp(inspectIP(cid))
	}
}

func (d *DockerRuntime) Name(id string) string { return "nc-" + id }

// writeCredentials writes SSH_PUBLIC_KEY / ROOT_PASSWORD for an instance into a
// 0600 file owned by the current user and returns the host path. Setting a root
// password only makes sense on its own; the entrypoint applies whichever are
// present. Plan resources and node identity are also written so the MOTD can
// show this instance's limits (not the host node's totals).
func (d *DockerRuntime) writeCredentials(spec Spec) (string, error) {
	dir := filepath.Join(d.secretsBase, spec.InstanceID)
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return "", err
	}
	var sb strings.Builder
	if spec.RootPassword != "" {
		sb.WriteString("ROOT_PASSWORD=")
		sb.WriteString(shellEscape(spec.RootPassword))
		sb.WriteString("\n")
	}
	if spec.SSHPublicKey != "" {
		sb.WriteString("SSH_PUBLIC_KEY=")
		sb.WriteString(shellEscape(spec.SSHPublicKey))
		sb.WriteString("\n")
	}
	if spec.NodePublicIp != "" {
		sb.WriteString("NAIRACLOUD_PUBLIC_IP=")
		sb.WriteString(shellEscape(spec.NodePublicIp))
		sb.WriteString("\n")
	}
	if spec.NodeName != "" {
		sb.WriteString("NAIRACLOUD_NODE_NAME=")
		sb.WriteString(shellEscape(spec.NodeName))
		sb.WriteString("\n")
	}
	if spec.InstanceID != "" {
		sb.WriteString("NAIRACLOUD_INSTANCE_ID=")
		sb.WriteString(shellEscape(spec.InstanceID))
		sb.WriteString("\n")
	}
	if spec.Hostname != "" {
		sb.WriteString("NAIRACLOUD_HOSTNAME=")
		sb.WriteString(shellEscape(spec.Hostname))
		sb.WriteString("\n")
	}
	if spec.CPU > 0 {
		sb.WriteString("NAIRACLOUD_CPU=")
		sb.WriteString(strconv.FormatFloat(spec.CPU, 'f', -1, 64))
		sb.WriteString("\n")
	}
	if spec.RAMMb > 0 {
		sb.WriteString("NAIRACLOUD_RAM_MB=")
		sb.WriteString(strconv.Itoa(spec.RAMMb))
		sb.WriteString("\n")
	}
	storageGb := spec.StorageGb
	if storageGb <= 0 {
		storageGb = 10
	}
	sb.WriteString("NAIRACLOUD_STORAGE_GB=")
	sb.WriteString(strconv.Itoa(storageGb))
	sb.WriteString("\n")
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
func (d *DockerRuntime) readCredentials(id string) (sshKey, rootPassword, nodePublicIp, nodeName string) {
	b, err := os.ReadFile(filepath.Join(d.secretsBase, id, "credentials.conf"))
	if err != nil {
		return "", "", "", ""
	}
	for _, line := range strings.Split(string(b), "\n") {
		line = strings.TrimSpace(line)
		switch {
		case strings.HasPrefix(line, "SSH_PUBLIC_KEY="):
			sshKey = unquoteShell(line[len("SSH_PUBLIC_KEY="):])
		case strings.HasPrefix(line, "ROOT_PASSWORD="):
			rootPassword = unquoteShell(line[len("ROOT_PASSWORD="):])
		case strings.HasPrefix(line, "NAIRACLOUD_PUBLIC_IP="):
			nodePublicIp = unquoteShell(line[len("NAIRACLOUD_PUBLIC_IP="):])
		case strings.HasPrefix(line, "NAIRACLOUD_NODE_NAME="):
			nodeName = unquoteShell(line[len("NAIRACLOUD_NODE_NAME="):])
		}
	}
	return sshKey, rootPassword, nodePublicIp, nodeName
}

func unquoteShell(s string) string {
	s = strings.TrimPrefix(s, "'")
	s = strings.TrimSuffix(s, "'")
	return strings.ReplaceAll(s, `'\''`, "'")
}

func (d *DockerRuntime) Create(spec Spec) (Ref, error) {
	port := d.reservePort(spec.InstanceID)

	image := d.mapImage(spec.Image)
	name := d.Name(spec.InstanceID)
	d.unblockSmtp(inspectIP(name))
	_ = exec.Command("docker", "rm", "-f", name).Run()
	creds, err := d.writeCredentials(spec)
	if err != nil {
		return Ref{}, fmt.Errorf("write credentials: %w", err)
	}

	// Create or reuse a fixed-size ext4 image for this instance's Docker storage.
	// Users inside the instance see only this slice's GB, not the host's totals.
	diskMount, diskImage, err := d.prepareDiskImage(spec.InstanceID, spec.StorageGb)
	if err != nil {
		return Ref{}, fmt.Errorf("prepare disk image: %w", err)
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
		"--mount", "type=tmpfs,destination=/tmp",
		"-p", fmt.Sprintf("%d:22", port),
		"-v", creds + ":/run/nairacloud/credentials.conf:ro",
		"-v", diskMount + ":/var/lib/docker",
		"-l", "nairacloud.instance=" + spec.InstanceID,
		"--label", "nairacloud.disk-image=" + diskImage,
		"--label", "nairacloud.cap-set=" + d.effectiveCapSet(spec),
	}

	caps, privileged := d.containerCapabilities(spec)
	if privileged {
		args = append(args, "--privileged")
	} else {
		args = append(args, "--security-opt", "apparmor=unconfined")
		args = append(args, "--cap-drop", "ALL")
		for _, c := range caps {
			args = append(args, "--cap-add", c)
		}
		// Shared docker profile: nested containers need keyctl + pivot_root
		// (custom seccomp), unmasked /proc/keys (systempaths=unconfined), and
		// must NOT set no-new-privileges (nested runc cannot apply caps).
		// minimal profile keeps no-new-privileges and the daemon default seccomp.
		if d.effectiveCapSet(spec) == "docker" {
			seccompPath, err := ensureDockerSeccomp()
			if err != nil {
				return Ref{}, fmt.Errorf("seccomp profile: %w", err)
			}
			args = append(args, "--security-opt", "seccomp="+seccompPath)
			args = append(args, "--security-opt", "systempaths=unconfined")
			// Host cgroup namespace so nested dockerd can enable cgroup v2
			// controllers (memory/io). Private cgroupns leaves them undelegated.
			args = append(args, "--cgroupns", "host")
		} else {
			args = append(args, "--security-opt", "no-new-privileges")
		}
	}
	args = append(args, image)
	out, err := exec.Command("docker", args...).CombinedOutput()
	if err != nil {
		return Ref{}, fmt.Errorf("docker run: %s: %w", strings.TrimSpace(string(out)), err)
	}
	cid := strings.TrimSpace(string(out))
	ip := inspectIP(name)
	d.blockSmtp(ip)
	return Ref{
		InstanceID: spec.InstanceID,
		NodeID:     spec.NodeID,
		Provider:   d.cfg.Provider,
		ExternalID: cid,
		IP:         ip,
		SSHPort:    port,
	}, nil
}

// prepareDiskImage creates a fixed-size ext4 image on the host for the instance's
// Docker storage. The image is bind-mounted at /var/lib/docker inside the container
// so the instance sees only its allocated GB, not the host's full disk.
// On privileged instances the host's loopback mount propagates correctly.
// For non-privileged instances the ext4 file is bind-mounted (read-write) which
// the granted SYS_ADMIN+NET_ADMIN caps permit.
func (d *DockerRuntime) prepareDiskImage(instanceID string, storageGb int) (mountSource, imagePath string, err error) {
	diskDir := filepath.Join(d.secretsBase, "disks")
	if err := os.MkdirAll(diskDir, 0o755); err != nil {
		return "", "", fmt.Errorf("mkdir disk dir: %w", err)
	}
	imagePath = filepath.Join(diskDir, instanceID+".img")

	// If image already exists (rebuild), reuse it but ensure it's mounted.
	mountDir := filepath.Join(diskDir, instanceID+".mnt")
	if _, stat := os.Stat(imagePath); stat == nil {
		os.MkdirAll(mountDir, 0o755)
		if !isMounted(mountDir) {
			if out, e := exec.Command("mount", "-o", "loop", imagePath, mountDir).CombinedOutput(); e != nil {
				return "", "", fmt.Errorf("remount loopback: %s: %w", strings.TrimSpace(string(out)), e)
			}
		}
		return mountDir, imagePath, nil
	}

	// Enforce minimum 1GB; default to 10GB if storageGb is unset/zero.
	sizeGb := storageGb
	if sizeGb < 1 {
		sizeGb = 10
	}
	sizeBytes := int64(sizeGb) * 1024 * 1024 * 1024

	// Create sparse ext4 image.
	cmd := exec.Command("truncate", "-s", fmt.Sprintf("%d", sizeBytes), imagePath)
	if out, e := cmd.CombinedOutput(); e != nil {
		return "", "", fmt.Errorf("create disk image: %s: %w", strings.TrimSpace(string(out)), e)
	}
	// Format as ext4 (quiet, force, no reservation for superuser).
	cmd = exec.Command("mkfs.ext4", "-q", "-F", "-m", "0", imagePath)
	if out, e := cmd.CombinedOutput(); e != nil {
		return "", "", fmt.Errorf("mkfs.ext4: %s: %w", strings.TrimSpace(string(out)), e)
	}

	// Loopback-mount the image on the host so Docker can bind-mount a directory.
	os.MkdirAll(mountDir, 0o755)
	if out, e := exec.Command("mount", "-o", "loop", imagePath, mountDir).CombinedOutput(); e != nil {
		return "", "", fmt.Errorf("mount loopback: %s: %w", strings.TrimSpace(string(out)), e)
	}
	return mountDir, imagePath, nil
}

// isMounted checks if the given path is already a mount point.
func isMounted(path string) bool {
	out, err := exec.Command("mountpoint", "-q", path).CombinedOutput()
	_ = out
	return err == nil
}

// ValidateCapabilities probes the host Docker daemon to confirm it can grant
// every capability requested by the configured instance profile. It returns a
// clear error if the node cannot provision instances with the chosen profile.
func (d *DockerRuntime) ValidateCapabilities() error {
	_, privileged := d.containerCapabilities(Spec{})
	if privileged {
		out, err := exec.Command("docker", "run", "--rm", "--privileged", "alpine:latest", "true").CombinedOutput()
		if err != nil {
			return fmt.Errorf("node cannot run --privileged instances: %s: %w", strings.TrimSpace(string(out)), err)
		}
		return nil
	}
	caps, _ := d.containerCapabilities(Spec{})
	for _, c := range caps {
		out, err := exec.Command("docker", "run", "--rm", "--cap-add", c, "alpine:latest", "true").CombinedOutput()
		if err != nil {
			return fmt.Errorf("node cannot grant capability %s to instances: %s: %w", c, strings.TrimSpace(string(out)), err)
		}
	}
	// Shared docker profile also needs the custom seccomp file writable and
	// systempaths=unconfined accepted by the host engine.
	if d.effectiveCapSet(Spec{}) == "docker" {
		if _, err := ensureDockerSeccomp(); err != nil {
			return fmt.Errorf("cannot materialize shared DinD seccomp profile: %w", err)
		}
	}
	return nil
}

func (d *DockerRuntime) Delete(id string) error {
	d.unblockSmtp(inspectIP(d.Name(id)))
	err := run("docker", "rm", "-f", d.Name(id))
	d.removeCredentials(id)
	d.removeDiskImage(id)
	d.mu.Lock()
	delete(d.ports, id)
	_ = d.savePorts()
	d.mu.Unlock()
	return err
}

// removeDiskImage unmounts the loopback mount and deletes the ext4 image file
// for an instance after the container has been removed.
func (d *DockerRuntime) removeDiskImage(id string) {
	mountDir := filepath.Join(d.secretsBase, "disks", id+".mnt")
	if isMounted(mountDir) {
		_ = exec.Command("umount", mountDir).Run()
	}
	_ = os.RemoveAll(mountDir)
	_ = os.Remove(filepath.Join(d.secretsBase, "disks", id+".img"))
}
func (d *DockerRuntime) Start(id string) error {
	if err := run("docker", "start", d.Name(id)); err != nil {
		return err
	}
	// A host reboot flushes iptables; re-apply the SMTP block on every start.
	d.blockSmtp(inspectIP(d.Name(id)))
	return nil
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
		oldKey, oldPass, oldIp, oldName := d.readCredentials(id)
		if spec.SSHPublicKey == "" {
			spec.SSHPublicKey = oldKey
		}
		if spec.RootPassword == "" {
			spec.RootPassword = oldPass
		}
		if spec.NodePublicIp == "" {
			spec.NodePublicIp = oldIp
		}
		if spec.NodeName == "" {
			spec.NodeName = oldName
		}
	}
	// Create re-uses the instance's reserved public port (the map entry is
	// deliberately NOT released here), so re-imaging keeps the same IPv4.
	spec.Image = image
	return d.Create(spec)
}

func (d *DockerRuntime) Metrics(id string) (Metrics, error) {
	name := d.Name(id)
	out, err := exec.Command("docker", "stats", name, "--no-stream", "--format", "{{.CPUPerc}}|{{.MemUsage}}|{{.NetIO}}").Output()
	if err != nil {
		return Metrics{}, err
	}
	fields := strings.Split(strings.TrimSpace(string(out)), "|")
	cpuRaw := 0.0
	if len(fields) > 0 {
		cpuRaw, _ = strconv.ParseFloat(strings.TrimSuffix(strings.TrimSpace(fields[0]), "%"), 64)
	}
	// docker stats reports % where ~100 = one host core. Normalize to this
	// instance's allocated vCPUs so dashboards show 0–100% of the plan.
	allocated := d.instanceCPU(name)
	cpuPct := cpuRaw
	if allocated > 0 {
		cpuPct = cpuRaw / allocated
		if cpuPct > 100 {
			cpuPct = 100
		}
	}
	ramMb := 0
	if len(fields) > 1 {
		// MemUsage looks like "512MiB / 1GiB" (or "1.2GiB / 2GiB"). Take the
		// used figure and normalise to MB (already capped by --memory).
		used := strings.TrimSpace(strings.Split(fields[1], "/")[0])
		if v, ok := parseMemMiB(used); ok {
			ramMb = v
		}
	}
	networkMb := 0.0
	if len(fields) > 2 {
		// NetIO looks like "1.2kB / 850B". Take the received figure in MB.
		recv := strings.TrimSpace(strings.Split(fields[2], "/")[0])
		if f, ok := parseBytesToMb(recv); ok {
			networkMb = f
		}
	}
	diskGb := d.instanceDiskUsedGb(id)
	return Metrics{CPUPct: cpuPct, RAMMb: ramMb, DiskGb: diskGb, NetworkMb: networkMb}, nil
}

// instanceCPU returns the container's allocated vCPU count from NanoCpus
// (or CpuQuota/CpuPeriod). Falls back to 1 when unlimited/unknown.
func (d *DockerRuntime) instanceCPU(name string) float64 {
	out, err := exec.Command("docker", "inspect", "-f",
		"{{.HostConfig.NanoCpus}} {{.HostConfig.CPUQuota}} {{.HostConfig.CPUPeriod}}",
		name).Output()
	if err != nil {
		return 1
	}
	fields := strings.Fields(string(out))
	if len(fields) >= 1 {
		if nano, err := strconv.ParseFloat(fields[0], 64); err == nil && nano > 0 {
			return nano / 1e9
		}
	}
	if len(fields) >= 3 {
		quota, _ := strconv.ParseFloat(fields[1], 64)
		period, _ := strconv.ParseFloat(fields[2], 64)
		if quota > 0 && period > 0 {
			return quota / period
		}
	}
	return 1
}

// instanceDiskUsedGb returns used space on the instance's isolated disk image
// (bind-mounted at /var/lib/docker inside the container). Returns 0 if missing.
func (d *DockerRuntime) instanceDiskUsedGb(id string) float64 {
	mount := filepath.Join(d.secretsBase, "disks", id+".mnt")
	if _, err := os.Stat(mount); err != nil {
		return 0
	}
	out, err := exec.Command("df", "-B1", "--output=used", mount).Output()
	if err != nil {
		// BusyBox/older df without --output
		out, err = exec.Command("df", "-B1", mount).Output()
		if err != nil {
			return 0
		}
		lines := strings.Split(strings.TrimSpace(string(out)), "\n")
		if len(lines) < 2 {
			return 0
		}
		fields := strings.Fields(lines[1])
		if len(fields) < 3 {
			return 0
		}
		used, err := strconv.ParseFloat(fields[2], 64)
		if err != nil {
			return 0
		}
		return used / (1024 * 1024 * 1024)
	}
	lines := strings.Split(strings.TrimSpace(string(out)), "\n")
	// Header + value
	val := ""
	for i := len(lines) - 1; i >= 0; i-- {
		if s := strings.TrimSpace(lines[i]); s != "" && !strings.EqualFold(s, "Used") {
			val = s
			break
		}
	}
	used, err := strconv.ParseFloat(val, 64)
	if err != nil || used <= 0 {
		return 0
	}
	return used / (1024 * 1024 * 1024)
}

// InstanceIDs returns the instance ids of all running managed containers
// (labelled nairacloud.instance), used by the heartbeat loop to push per-
// instance usage samples for capacity and abuse monitoring.
func (d *DockerRuntime) InstanceIDs() []string {
	// Do not pass -q together with --format: Docker ignores --format when
	// --quiet is set and returns container IDs, which breaks Metrics().
	out, err := exec.Command("docker", "ps", "--filter", "label=nairacloud.instance", "--format", `{{.Label "nairacloud.instance"}}`).Output()
	if err != nil {
		return nil
	}
	return strings.Fields(string(out))
}

// Health probes the managed instance container and, when nested Docker is
// available, lists services (containers) inside it so the dashboard can show
// cluster service health instead of a bare live-count.
func (d *DockerRuntime) Health(id string) InstanceHealth {
	name := d.Name(id)
	now := time.Now().UnixMilli()
	h := InstanceHealth{
		InstanceID: id,
		Services:   []ServiceInfo{},
		CheckedAt:  now,
	}

	out, err := exec.Command("docker", "inspect", "-f",
		"{{.State.Running}} {{.State.Status}}", name).Output()
	if err != nil {
		h.Status = "down"
		h.Message = "instance container not found"
		return h
	}
	fields := strings.Fields(string(out))
	running := len(fields) > 0 && fields[0] == "true"
	h.Running = running
	if !running {
		h.Status = "down"
		if len(fields) > 1 {
			h.Message = "instance " + fields[1]
		} else {
			h.Message = "instance not running"
		}
		return h
	}

	// Nested DinD: list customer services. Timeout so a stuck dockerd cannot
	// block the agent heartbeat path forever.
	cmd := exec.Command("docker", "exec", name, "docker", "ps", "-a",
		"--format", "{{.Names}}|{{.State}}|{{.Status}}|{{.Image}}")
	cmd.Stdout = nil
	done := make(chan struct{})
	var svcOut []byte
	var svcErr error
	go func() {
		svcOut, svcErr = cmd.Output()
		close(done)
	}()
	select {
	case <-done:
	case <-time.After(5 * time.Second):
		_ = cmd.Process.Kill()
		h.DockerAvailable = false
		h.Status = "healthy"
		h.Message = "instance running; docker probe timed out"
		return h
	}

	if svcErr != nil {
		// No docker CLI / dockerd not ready — bare instance is still up.
		h.DockerAvailable = false
		h.Status = "healthy"
		h.Message = "instance running"
		return h
	}

	h.DockerAvailable = true
	for _, line := range strings.Split(strings.TrimSpace(string(svcOut)), "\n") {
		line = strings.TrimSpace(line)
		if line == "" {
			continue
		}
		parts := strings.SplitN(line, "|", 4)
		if len(parts) < 3 {
			continue
		}
		state := strings.ToLower(strings.TrimSpace(parts[1]))
		svc := ServiceInfo{
			Name:    strings.TrimSpace(parts[0]),
			State:   state,
			Status:  strings.TrimSpace(parts[2]),
			Healthy: state == "running",
		}
		if len(parts) >= 4 {
			svc.Image = strings.TrimSpace(parts[3])
		}
		h.Services = append(h.Services, svc)
		h.TotalServices++
		if svc.Healthy {
			h.RunningServices++
		}
	}

	switch {
	case h.TotalServices == 0:
		h.Status = "healthy"
		h.Message = "instance running; no services deployed"
	case h.RunningServices == h.TotalServices:
		h.Status = "healthy"
		h.Message = fmt.Sprintf("%d/%d services running", h.RunningServices, h.TotalServices)
	case h.RunningServices == 0:
		h.Status = "degraded"
		h.Message = fmt.Sprintf("0/%d services running", h.TotalServices)
	default:
		h.Status = "degraded"
		h.Message = fmt.Sprintf("%d/%d services running", h.RunningServices, h.TotalServices)
	}
	return h
}

func parseMemMiB(s string) (int, bool) {
	s = strings.TrimSpace(s)
	if s == "" {
		return 0, false
	}
	var num float64
	var unit string
	if _, err := fmt.Sscanf(s, "%f%s", &num, &unit); err != nil {
		return 0, false
	}
	switch strings.ToLower(strings.TrimSpace(unit)) {
	case "kib", "kb":
		return int(num * 1024 / (1024 * 1024)), true
	case "gib", "gb":
		return int(num * 1024), true
	case "tib", "tb":
		return int(num * 1024 * 1024), true
	default: // MiB / MB
		return int(num), true
	}
}

func parseBytesToMb(s string) (float64, bool) {
	s = strings.TrimSpace(s)
	if s == "" {
		return 0, false
	}
	var num float64
	var unit string
	if _, err := fmt.Sscanf(s, "%f%s", &num, &unit); err != nil {
		return 0, false
	}
	u := strings.ToLower(strings.TrimSpace(unit))
	switch {
	case strings.HasSuffix(u, "tib") || strings.HasSuffix(u, "tb"):
		return num * 1024 * 1024, true
	case strings.HasSuffix(u, "gib") || strings.HasSuffix(u, "gb"):
		return num * 1024, true
	case strings.HasSuffix(u, "mib") || strings.HasSuffix(u, "mb"):
		return num, true
	case strings.HasSuffix(u, "kib") || strings.HasSuffix(u, "kb"):
		return num / 1024, true
	default:
		return num, true // bytes
	}
}

// Container describes a Docker container discovered on the host, including
// pre-existing containers that the control plane never created. Used by the
// capacity endpoint and heartbeat so the control plane can reconcile actual
// usage against its sellable pool.
type Container struct {
	ID        string  `json:"id"`
	Name      string  `json:"name"`
	Image     string  `json:"image"`
	CPULimit  float64 `json:"cpuLimit"`
	RAMMb     int     `json:"ramMb"`
	StorageGb int     `json:"storageGb"`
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
