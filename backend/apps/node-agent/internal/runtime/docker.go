package runtime

import (
	"bytes"
	_ "embed"
	"encoding/json"
	"fmt"
	"log"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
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

// instanceAppArmor is the AppArmor profile for managed instances.
// It restricts filesystem access, capability usage, and network operations
// beyond what Docker's default profile provides.
//
//go:embed apparmor/instance-profile
var instanceAppArmor []byte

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
	/**
	 * PortMappings allows publishing multiple container ports to the host.
	 * The first entry is the SSH port (always published). Additional entries
	 * enable services-only deployments (e.g. HTTP/443, app ports).
	 * If empty, defaults to [{HostPort: <reserved>, ContainerPort: 22}].
	 */
	PortMappings []PortMapping `json:"portMappings,omitempty"`
}

// PortMapping maps a host port to a container port.
type PortMapping struct {
	HostPort     int `json:"hostPort"`
	ContainerPort int `json:"containerPort"`
}

type Ref struct {
	InstanceID    string        `json:"instanceId"`
	NodeID        string        `json:"nodeId"`
	Provider      string        `json:"provider"`
	ExternalID    string        `json:"externalId"`
	IP            string        `json:"ip,omitempty"`
	SSHPort       int           `json:"sshPort,omitempty"`
	PortMappings  []PortMapping `json:"portMappings,omitempty"`
}

type Metrics struct {
	CPUPct       float64 `json:"cpuPct"`
	RAMMb        int     `json:"ramMb"`
	DiskGb       float64 `json:"diskGb"`
	NetworkMb    float64 `json:"networkMb"`
	NetworkInMb  float64 `json:"networkInMb,omitempty"`
	NetworkOutMb float64 `json:"networkOutMb,omitempty"`
	DiskIoMb     float64 `json:"diskIoMb,omitempty"`
	PIDs         int     `json:"pids,omitempty"`
	Timestamp    int64   `json:"timestamp"`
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

// Ensure DockerRuntime satisfies Runtime at compile time.
var _ Runtime = (*DockerRuntime)(nil)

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
	// breakout reports observed egress attempts from managed instances to
	// denied destinations. Nil unless the operator configured a webhook.
	breakout *breakoutReporter
	// egressSeen tracks the last-seen packet counter of each deny rule so
	// scanBreakouts can attribute new packets to a managed instance.
	egressSeen map[string]int64
	// egressSeeded is set once the first breakout scan has recorded the current
	// kernel counters as the baseline. The iptables counters are cumulative and
	// outlive the agent process, so without this the first scan after every
	// restart or upgrade would re-report every historical drop as a fresh
	// breach (an operator restart must not page the on-call admin).
	egressSeeded bool
	// nodeIDPtr is the registered node id, updated by the heartbeat loop so
	// breakout alerts can be routed to /internal/nodes/:id/breakouts.
	nodeIDPtr *string
}

func New(cfg config.Config) *DockerRuntime {
	nodeID := ""
	d := &DockerRuntime{
		cfg:         cfg,
		secretsBase: envDefault("NAIRACLOUD_SECRETS_DIR", "/var/lib/nairacloud"),
		breakout:    newBreakoutReporter(cfg, &nodeID),
		egressSeen:  map[string]int64{},
		nodeIDPtr:   &nodeID,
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

// reservePort returns the stable SSH public port for an instance, allocating a
// new one on first use and persisting the mapping. Subsequent calls (including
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

// reserveExtraPorts allocates and returns persistent host ports for each
// additional PortMapping (non-SSH). Like reservePort, the mapping is persisted
// so rebuilds reuse the same host port. The caller must supply the full
// PortMappings slice (including the SSH port at index 0) or [] if only SSH.
func (d *DockerRuntime) reserveExtraPorts(instanceID string, mappings []PortMapping) []PortMapping {
	d.mu.Lock()
	defer d.mu.Unlock()
	var result []PortMapping
	for _, m := range mappings {
		if m.ContainerPort == 22 {
			// SSH port — use the existing reservation mechanism.
			sshPort := d.reservePortLocked(instanceID)
			result = append(result, PortMapping{HostPort: sshPort, ContainerPort: 22})
			continue
		}
		port := d.next
		for d.portTakenHost(port) {
			port++
		}
		d.next = port + 1
		result = append(result, PortMapping{HostPort: port, ContainerPort: m.ContainerPort})
	}
	_ = d.savePorts()
	return result
}

// reservePortLocked is the inner allocation logic called by reservePort without
// re-acquiring the mutex (caller holds d.mu).
func (d *DockerRuntime) reservePortLocked(instanceID string) int {
	if p, ok := d.ports[instanceID]; ok {
		return p
	}
	for d.portTakenHost(d.next) {
		d.next++
	}
	p := d.next
	d.next++
	d.ports[instanceID] = p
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

// dockerExtraCaps grants what inner dockerd/runc need without --privileged:
// NET_ADMIN for bridge/iptables, SYS_ADMIN for mounts/namespaces, MKNOD for
// device nodes, and SETFCAP so nested containers can apply Docker's default
// capability set (CapBnd must include it).
//
// CAP_DAC_READ_SEARCH is deliberately omitted: it lets a process bypass file
// read and directory search/execute permission checks, and nested dockerd does
// not need it — Docker's own default capability set excludes it too.
var dockerExtraCaps = []string{
	"NET_ADMIN", "SYS_ADMIN", "MKNOD", "SETFCAP",
}

// clampCapSet enforces the node's tenancy boundary on a resolved profile.
// SYS_ADMIN/NET_ADMIN ("docker") and --privileged ("full") are escape and
// spoofing surfaces that are only acceptable on single-tenant (dedicated)
// nodes. On a shared node they are clamped to the minimal baseline so a
// control-plane misconfiguration can never hand one tenant kernel-level
// capabilities alongside other tenants on the same kernel.
func (d *DockerRuntime) clampCapSet(profile string) string {
	if d.cfg.Dedicated {
		return profile
	}
	switch profile {
	case "docker", "full":
		return "minimal"
	default:
		return profile
	}
}

// containerCapabilities returns the --cap-add list and whether to use
// --privileged instead. The instance profile is chosen via
// NAIRACLOUD_INSTANCE_CAP_SET: "minimal" (baseline only), "docker"
// (baseline + Docker caps, dedicated nodes only), or "full" (privileged).
func (d *DockerRuntime) containerCapabilities(spec Spec) (caps []string, privileged bool) {
	// Determine the effective cap set: per-instance override (from the plan)
	// takes priority over the node-level default, then clamped to what this
	// node's tenancy boundary allows.
	effective := spec.CapSet
	if effective == "" {
		effective = d.cfg.InstanceCapSet
	}
	effective = d.clampCapSet(effective)
	switch effective {
	case "full":
		return nil, true
	case "minimal":
		return platformCapSet, false
	case "docker":
		out := make([]string, 0, len(platformCapSet)+len(dockerExtraCaps))
		out = append(out, platformCapSet...)
		out = append(out, dockerExtraCaps...)
		return out, false
	default:
		// Unknown or unset profile — fail closed to least privilege. A typo'd
		// NAIRACLOUD_INSTANCE_CAP_SET must never silently grant SYS_ADMIN.
		return platformCapSet, false
	}
}

// effectiveCapSet returns the resolved capability profile string for labeling
// and security-opt selection. Per-instance CapSet wins; otherwise the node
// default; an empty/unknown node default fails closed to "minimal".
func (d *DockerRuntime) effectiveCapSet(spec Spec) string {
	if spec.CapSet != "" {
		return d.clampCapSet(spec.CapSet)
	}
	if d.cfg.InstanceCapSet != "" {
		return d.clampCapSet(d.cfg.InstanceCapSet)
	}
	return "minimal"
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

// ensureAppArmorProfile writes the embedded instance profile to disk and
// loads it into the kernel. It returns the profile name Docker should apply
// via --security-opt apparmor=.
//
// The profile is skipped (returns an error) only when AppArmor is not enabled
// on the host, when NAIRACLOUD_APPARMOR_MODE=off, or when the kernel refuses
// to load the profile. Callers log and fall back to the cap/seccomp-only
// hardening when loading fails.
func ensureAppArmorProfile() (string, error) {
	mode := apparmorMode()
	if mode == "off" {
		return "", fmt.Errorf("instance AppArmor profile disabled by NAIRACLOUD_APPARMOR_MODE")
	}
	dir := envDefault("NAIRACLOUD_SECRETS_DIR", "/var/lib/nairacloud")
	path := filepath.Join(dir, "apparmor-instance-profile")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", err
	}
	// Keep the pristine profile on disk for audit, and load a generated variant
	// matching this host's parser and the requested mode.
	if err := os.WriteFile(path, instanceAppArmor, 0o644); err != nil {
		return "", err
	}
	// Load the profile if AppArmor is enabled and the profile is not loaded.
	if enabled, err := apparmorEnabled(); err != nil || !enabled {
		return "", fmt.Errorf("apparmor not enabled on this host")
	}
	prof := instanceAppArmor
	if mode == "complain" {
		prof = apparmorComplain(prof)
	}
	gen := filepath.Join(dir, "apparmor-instance-profile.gen")
	prev, _ := os.ReadFile(gen)
	changed := !bytes.Equal(prev, prof)
	if err := os.WriteFile(gen, prof, 0o644); err != nil {
		return "", err
	}
	name := "nairacloud-instance"
	if loaded, err := apparmorProfileLoaded(name); err == nil && loaded && !changed {
		return name, nil
	}
	// --replace (never -L, which is --skip-kernel-load): runc aborts with
	// "apparmor failed to apply profile: label not found" when the profile was
	// never loaded. Replace also means an upgraded agent applies a changed
	// policy to hosts that already have the profile loaded.
	if out, err := exec.Command("apparmor_parser", "-r", gen).CombinedOutput(); err != nil {
		return "", fmt.Errorf("apparmor_parser %s: %s: %w", gen, strings.TrimSpace(string(out)), err)
	}
	log.Printf("apparmor: instance profile loaded (mode=%s)", mode)
	return name, nil
}

// apparmorMode is the requested confinement mode for instances: "enforce"
// (default), "complain" (denials logged to the audit log but allowed — used to
// roll a policy change out without breaking workloads), or "off".
func apparmorMode() string {
	switch strings.ToLower(strings.TrimSpace(os.Getenv("NAIRACLOUD_APPARMOR_MODE"))) {
	case "off", "disable", "disabled":
		return "off"
	case "complain":
		return "complain"
	default:
		return "enforce"
	}
}

var apparmorFlags = regexp.MustCompile(`flags=\(([^)]*)\)`)

// apparmorComplain rewrites the profile's flags to add complain mode.
func apparmorComplain(profile []byte) []byte {
	return apparmorFlags.ReplaceAll(profile, []byte("flags=($1,complain)"))
}

// apparmorEnabled reports whether the AppArmor module is enabled on the host.
func apparmorEnabled() (bool, error) {
	b, err := os.ReadFile("/sys/module/apparmor/parameters/enabled")
	if err != nil {
		return false, err
	}
	return strings.TrimSpace(string(b)) == "Y", nil
}

// apparmorProfileLoaded reports whether the named profile is loaded into the
// kernel. /sys/kernel/security/apparmor/profiles lists loaded profiles as
// "name (complain|enforce|unconfined)".
func apparmorProfileLoaded(name string) (bool, error) {
	b, err := os.ReadFile("/sys/kernel/security/apparmor/profiles")
	if err != nil {
		return false, err
	}
	for _, line := range strings.Split(string(b), "\n") {
		f := strings.Fields(line)
		if len(f) > 0 && f[0] == name {
			return true, nil
		}
	}
	return false, nil
}

// egressChain is FORWARD: container-bridged traffic hits the ACCEPT rules
// (RELATED/ESTABLISHED and iifname docker0) before DOCKER-USER, so denies
// must live in FORWARD ahead of them to actually drop packets.
const egressChain = "FORWARD"

// ensureForwardEstablishedAccept keeps an unconditional ESTABLISHED/RELATED
// ACCEPT at the top of FORWARD. Without it the egress deny rules would also
// drop the reply half of inbound connections (e.g. a control-plane request
// published into an instance's port), because the container's SYN-ACK back to
// the deny destination is itself destined there. An ESTABLISHED connection
// must already have passed the deny rules as a NEW first packet, so allowing
// its established/related traffic does not weaken the egress block.
func ensureForwardEstablishedAccept() {
	args := []string{"-m", "conntrack", "--ctstate", "ESTABLISHED,RELATED", "-j", "ACCEPT"}
	if exec.Command("iptables", append([]string{"-C", egressChain}, args...)...).Run() == nil {
		return
	}
	if out, err := exec.Command("iptables", append([]string{"-I", egressChain, "1"}, args...)...).CombinedOutput(); err != nil {
		log.Printf("egress: iptables FORWARD established accept insert: %s (%v)", strings.TrimSpace(string(out)), err)
	}
}

// ensureEgressDrop inserts an iptables DROP rule in FORWARD if missing, ahead
// of the ACCEPT rules so it actually fires for container-bridged traffic. The
// unconditional ESTABLISHED/RELATED ACCEPT is kept at position 1 so replies to
// inbound connections are never dropped; new drops are inserted at position 2.
func ensureEgressDrop(args ...string) {
	ensureForwardEstablishedAccept()
	check := append([]string{"-C", egressChain}, args...)
	if exec.Command("iptables", check...).Run() == nil {
		return
	}
	insert := append([]string{"-I", egressChain, "2"}, args...)
	out, err := exec.Command("iptables", insert...).CombinedOutput()
	if err != nil {
		log.Printf("egress: iptables insert %v: %s (%v)", args, strings.TrimSpace(string(out)), err)
	} else {
		log.Printf("egress: inserted %v", args)
	}
}

func deleteEgressDrop(args ...string) {
	_ = exec.Command("iptables", append([]string{"-D", egressChain}, args...)...).Run()
}

// ensureNetworkIsolation establishes the host-wide network invariants that keep
// managed instances off each other and off the host:
//
//   - FORWARD docker0→docker0 DROP: an instance may not talk to another
//     tenant's instance on the shared bridge (cross-tenant lateral movement),
//     including via the host's published-port DNAT.
//   - INPUT docker0 NEW DROP: an instance may not initiate a connection to the
//     host itself (SSH :22, HTTP/HTTPS, the agent :8443, the Docker socket).
//     Outbound internet is FORWARD (the host is the router, not the
//     destination), and replies to inbound connections are ESTABLISHED, not
//     NEW, so neither is affected.
//
// These are invariants, not instance-owned rules: idempotent, never removed by
// clearInstanceEgress (a single instance delete must not re-open isolation for
// the tenants that remain), and re-applied at startup by EnforceEgressPolicy.
func ensureNetworkIsolation() {
	// A FORWARD rule on bridged traffic is only consulted when br_netfilter is
	// loaded; without it both invariants below are inert (see
	// EnsureBridgeNetfilter in bridgenf.go).
	EnsureBridgeNetfilter()
	ensureEgressDrop("-i", "docker0", "-o", "docker0", "-j", "DROP")
	ensureInputDrop("-i", "docker0", "-m", "conntrack", "--ctstate", "NEW", "-j", "DROP")
}

// ensureInputDrop inserts an iptables DROP rule in the INPUT chain for
// locally-destined traffic. Container traffic to IPs that are local to the
// host (e.g. the control plane) bypasses FORWARD entirely — the kernel
// delivers it to INPUT — so FORWARD DROP rules never fire for those destinations.
func ensureInputDrop(args ...string) {
	check := append([]string{"-C", "INPUT"}, args...)
	if exec.Command("iptables", check...).Run() == nil {
		return
	}
	insert := append([]string{"-I", "INPUT", "1"}, args...)
	out, err := exec.Command("iptables", insert...).CombinedOutput()
	if err != nil {
		log.Printf("egress: iptables INPUT insert %v: %s (%v)", args, strings.TrimSpace(string(out)), err)
	} else {
		log.Printf("egress: inserted INPUT %v", args)
	}
}

func deleteInputDrop(args ...string) {
	_ = exec.Command("iptables", append([]string{"-D", "INPUT"}, args...)...).Run()
}

// applyInstanceEgress drops SMTP/25, link-local cloud metadata, and any
// operator/control-plane destinations listed in cfg.EgressDeny. Rules live in
// FORWARD ahead of Docker's ACCEPT rules so they survive container start/stop;
// host reboots flush them and EnforceEgressPolicy repairs that at agent startup.
//
// EgressDeny destinations that are local to the host (e.g. the control-plane
// API IP) bypass FORWARD entirely — the kernel delivers them to INPUT — so we
// also insert matching INPUT rules so a compromised instance cannot reach the
// operator's own endpoints even when those IPs live on the host.
//
// Every deny rule matches only `ctstate NEW`: the policy is "an instance may
// not *initiate* a connection to these destinations". Matching every state
// instead also swallowed the reply half of inbound connections (e.g. the
// control plane connecting into an instance's SSH port), which broke that
// access and made ScanBreakouts report false "control-plane" egress breaches
// for the dropped replies. Established/related traffic can only exist for a
// flow that already passed as NEW, so the block itself is unchanged.
func (d *DockerRuntime) applyInstanceEgress(ip string) {
	if ip == "" {
		log.Printf("egress: applyInstanceEgress called with empty ip — skipping")
		return
	}
	log.Printf("egress: applying denies for %s", ip)
	ensureEgressDrop(egressDenyArgs(ip, "-p", "tcp", "--dport", "25")...)
	ensureInputDrop(egressDenyArgs(ip, "-p", "tcp", "--dport", "25")...)
	ensureEgressDrop(egressDenyArgs(ip, "-d", "169.254.169.254/32")...)
	ensureInputDrop(egressDenyArgs(ip, "-d", "169.254.169.254/32")...)
	for _, dst := range d.cfg.EgressDeny {
		ensureEgressDrop(egressDenyArgs(ip, "-d", dst)...)
		ensureInputDrop(egressDenyArgs(ip, "-d", dst)...)
	}
	// Cross-tenant and host isolation are host-wide invariants — never removed
	// per-instance (see ensureNetworkIsolation).
	ensureNetworkIsolation()
}

// egressDenyArgs builds a source-scoped DROP rule for an egress violation. The
// `ctstate NEW` match keeps it to instance-initiated connections so replies to
// inbound traffic are never dropped (see applyInstanceEgress).
func egressDenyArgs(ip string, match ...string) []string {
	args := append([]string{"-s", ip, "-m", "conntrack", "--ctstate", "NEW"}, match...)
	return append(args, "-j", "DROP")
}

func (d *DockerRuntime) clearInstanceEgress(ip string) {
	if ip == "" {
		return
	}
	deleteEgressDrop(egressDenyArgs(ip, "-p", "tcp", "--dport", "25")...)
	deleteInputDrop(egressDenyArgs(ip, "-p", "tcp", "--dport", "25")...)
	deleteEgressDrop(egressDenyArgs(ip, "-d", "169.254.169.254/32")...)
	deleteInputDrop(egressDenyArgs(ip, "-d", "169.254.169.254/32")...)
	for _, dst := range d.cfg.EgressDeny {
		deleteEgressDrop(egressDenyArgs(ip, "-d", dst)...)
		deleteInputDrop(egressDenyArgs(ip, "-d", dst)...)
	}
	// NOTE: the cross-tenant (docker0→docker0) and host (docker0→host) isolation
	// rules are intentionally NOT removed here. They are host-wide invariants,
	// not instance-owned rules; deleting them on instance teardown would
	// re-open lateral movement and host access for every remaining tenant.
}

// EnforceEgressPolicy re-applies per-instance egress denies to every running
// managed container. Called at agent startup so a host reboot (which flushes
// iptables) does not silently lift the AUP's default egress block.
// Also discovers inner DinD containers (nested Docker) and applies the same
// deny rules so services running inside an instance's Docker are protected.
func (d *DockerRuntime) EnforceEgressPolicy() {
	out, err := exec.Command("docker", "ps", "-q", "--filter", "label=nairacloud.instance").Output()
	if err != nil {
		log.Printf("egress: docker ps failed: %v", err)
		return
	}
	cids := strings.Fields(string(out))
	log.Printf("egress: enforcing policy (deny list=%v) for %d managed container(s)", d.cfg.EgressDeny, len(cids))
	// Establish host-wide network isolation unconditionally, even with zero
	// managed containers, so the invariants hold before the first instance.
	ensureNetworkIsolation()
	for _, cid := range cids {
		ip := inspectIP(cid)
		d.applyInstanceEgress(ip)
		log.Printf("egress: applied for %s (deny=%v)", ip, d.cfg.EgressDeny)
		// Apply egress to inner DinD containers too. The host Docker network
		// sees inner containers on docker0 (or bridge) IPs, so the same FORWARD
		// rules cover them — but we must insert their source IPs as well.
		d.enforceInnerEgress(cid)
	}
}

// enforceInnerEgress discovers containers running inside a managed instance's
// nested Docker environment and applies the egress deny rules to their IPs.
func (d *DockerRuntime) enforceInnerEgress(outerCid string) {
	innerIPs := d.innerContainerIPs(outerCid)
	for _, ip := range innerIPs {
		d.applyInstanceEgress(ip)
		log.Printf("egress: applied inner egress for %s (container=%s)", ip, outerCid)
	}
}

// innerContainerIPs returns the IP addresses of all containers running inside
// a managed instance's nested Docker. Uses docker exec to query the inner
// Docker daemon so we can enforce egress on the inner container network.
func (d *DockerRuntime) innerContainerIPs(outerCid string) []string {
	out, err := exec.Command("docker", "exec", outerCid,
		"docker", "inspect", "--format", "{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}",
		"$(docker ps -q 2>/dev/null)").Output()
	if err != nil {
		return nil
	}
	var ips []string
	for _, ip := range strings.Fields(strings.TrimSpace(string(out))) {
		if ip != "" && ip != "0.0.0.0" {
			ips = append(ips, ip)
		}
	}
	return ips
}

// EnforceSmtpPolicy is kept as a thin alias for older call sites / docs.
func (d *DockerRuntime) EnforceSmtpPolicy() { d.EnforceEgressPolicy() }

// blockSmtp / unblockSmtp keep the historical names used around Create/Delete.
// They delegate to applyInstanceEgress / clearInstanceEgress so the full deny
// set (SMTP/25, metadata, control plane, hairpin) is enforced, not just port 25.
func (d *DockerRuntime) blockSmtp(ip string)   { d.applyInstanceEgress(ip) }
func (d *DockerRuntime) unblockSmtp(ip string) { d.clearInstanceEgress(ip) }

// ScanBreakouts polls the FORWARD DROP-rule counters for new packets from
// managed instances to denied destinations. Each new hit is logged and
// forwarded to the configured webhook so the on-call admin is paged in
// near-real time. The iptables DROP still holds, so the attempt fails; this is
// detection, not defense. Runs as a goroutine; exits when the channel is
// closed.
func (d *DockerRuntime) ScanBreakouts(stop <-chan struct{}) {
	if d.cfg.AlertWebhookURL == "" {
		return
	}
	ticker := time.NewTicker(5 * time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-stop:
			return
		case <-ticker.C:
		}
		d.scanOnce()
	}
}

func (d *DockerRuntime) scanOnce() {
	// Build the set of managed instance IPs so we attribute events.
	managed := map[string]string{} // IP -> instanceID
	// Use --format (without -q, which conflicts with --format in Docker) to get
	// both container ID and the nairacloud.instance label value (the real instance
	// ID) in one call.
	if ps, e := exec.Command("docker", "ps", "--filter", "label=nairacloud.instance",
		"--format", "{{.ID}}\t{{.Label \"nairacloud.instance\"}}").Output(); e == nil {
		for _, line := range strings.Split(strings.TrimSpace(string(ps)), "\n") {
			if line == "" {
				continue
			}
			fields := strings.SplitN(line, "\t", 2)
			if len(fields) < 2 {
				continue
			}
			cid, instanceID := fields[0], fields[1]
			ip := inspectIP(cid)
			if ip != "" {
				managed[ip] = instanceID
			}
			// Also discover inner DinD containers: their IPs are reachable from
			// the host's FORWARD chain and need egress rules + counter monitoring.
			for _, innerIP := range d.innerContainerIPs(cid) {
				managed[innerIP] = instanceID
			}
		}
	}
	// Each deny rule tracks a counter; we snapshot and report the delta since
	// the last scan so a single attempt produces one alert instead of one per
	// cycle.
	//
	// Rules live in both FORWARD (for non-local destinations like metadata) and
	// INPUT (for locally-destined IPs like the control plane). We check both
	// chains so a breakout attempt to either path triggers an alert. The
	// counter is summed across both chains since each rule tracks independently.
	type rule struct {
		// key is the stable identifier the counter snapshot is stored under.
		// It MUST be the same string used for both the `prev` lookup above and
		// the write below, otherwise the baseline never advances and a rule
		// whose counter is non-zero re-alerts on every scan (throttled to one
		// per minute) forever — e.g. a single blocked SMTP SYN paging the team
		// every 60s. dstIP cannot be used as the key because it is empty for
		// the port-only SMTP rule.
		key     string
		ip      string
		reason  string
		dstIP   string
		dstHost string // original hostname for reporting (may differ from resolved IP)
		port    int
		prev    int64
	}
	var rules []rule
	for _, ip := range keys(managed) {
		// SMTP: port 25 on any destination
		rules = append(rules, rule{
			key: "smtp", ip: ip, reason: "smtp", dstIP: "", port: 25,
			prev: d.egressSeen[ruleKey(ip, "smtp")],
		})
		// Metadata: link-local cloud metadata endpoint
		rules = append(rules, rule{
			key: "metadata", ip: ip, reason: "metadata", dstIP: "169.254.169.254/32", port: 80,
			prev: d.egressSeen[ruleKey(ip, "metadata")],
		})
		// EgressDeny: operator/control-plane destinations (may be hostnames)
		for _, dst := range d.cfg.EgressDeny {
			rules = append(rules, rule{
				key: dst, ip: ip, reason: "control-plane", dstIP: dst, dstHost: dst, port: 0,
				prev: d.egressSeen[ruleKey(ip, dst)],
			})
		}
	}
	// Snapshot counters from both FORWARD and INPUT chains so we catch
	// breakouts regardless of which chain the DROP rule lives in.
	forwardOut, _ := exec.Command("iptables", "-S", "FORWARD", "-v").CombinedOutput()
	inputOut, _ := exec.Command("iptables", "-S", "INPUT", "-v").CombinedOutput()
	ruleTables := []string{string(forwardOut), string(inputOut)}
	for i := range rules {
		r := &rules[i]
		// Find DROP rules for this instance+dest across both chains and sum
		// their counters. In '-S -v' format the counter is "-c <pkts> <bytes>".
		var counter int64
		for _, table := range ruleTables {
			for _, line := range strings.Split(table, "\n") {
				line = strings.TrimSpace(line)
				if !strings.Contains(line, "DROP") {
					continue
				}
				if !strings.Contains(line, "-s "+r.ip+"/32") {
					continue
				}
				if r.dstIP != "" {
					// Match on the destination string, which may be a CIDR,
					// a resolved IP, or an original hostname. iptables -S
					// shows resolved IPs, so accept substring matches.
					resolved := resolveHostForMatch(r.dstIP)
					matched := strings.Contains(line, "-d "+r.dstIP)
					if resolved != "" {
						matched = matched || strings.Contains(line, "-d "+resolved)
					}
					if !matched {
						continue
					}
				}
				if r.dstIP == "" && !strings.Contains(line, "--dport 25") {
					continue
				}
				// Sum packet counts across both tables.
				fields := strings.Fields(line)
				for j, f := range fields {
					if f == "-c" && j+1 < len(fields) {
						if n, e := strconv.ParseInt(fields[j+1], 10, 64); e == nil {
							counter += n
						}
					}
				}
			}
		}
		if !d.egressSeeded {
			// Baseline pass: the kernel counters are cumulative and outlive
			// this process, so record them without alerting. Anything already
			// dropped was already reported by whichever agent process was
			// running at the time; re-reporting it here would page the admin
			// on every restart or upgrade.
			d.egressSeen[ruleKey(r.ip, r.key)] = counter
			continue
		}
		if counter > r.prev {
			d.egressSeen[ruleKey(r.ip, r.key)] = counter
			dstDisplay := r.dstIP
			if r.dstHost != "" {
				dstDisplay = r.dstHost
			}
			d.breakout.report(BreakoutAttempt{
				NodeID:      d.registeredNodeID(),
				InstanceID:  managed[r.ip],
				ContainerIP: r.ip,
				DstIP:       dstDisplay,
				DstPort:     r.port,
				Proto:       "tcp",
				DenyReason:  r.reason,
				Timestamp:   time.Now().Unix(),
			})
		}
	}
	// Every rule has now been recorded, so subsequent scans compare against a
	// real baseline instead of zero.
	d.egressSeeded = true
}

func ruleKey(ip, dst string) string {
	return ip + "|" + dst
}

// registeredNodeID returns the node ID set by the heartbeat loop after
// registration, falling back to the config value (usually empty).
func (d *DockerRuntime) registeredNodeID() string {
	if d.nodeIDPtr != nil && *d.nodeIDPtr != "" {
		return *d.nodeIDPtr
	}
	return d.cfg.NodeID
}

// resolveHostForMatch resolves a hostname (if the iptables rule used one)
// so the scanner can match against the IP that iptables actually stored.
// Returns the resolved IP; if already an IP/CIDR or unresolvable, returns "".
func resolveHostForMatch(host string) string {
	if host == "" {
		return ""
	}
	// Already an IP or CIDR — iptables stores it as-is.
	if strings.Contains(host, ".") || strings.Contains(host, ":") {
		// If it looks like a CIDR, return as-is.
		if strings.Contains(host, "/") {
			return ""
		}
		// If it's already an IP (digits and dots), no resolution needed.
		if net.ParseIP(host) != nil {
			return ""
		}
	}
	// Try resolving the hostname.
	if ips, err := net.LookupHost(host); err == nil && len(ips) > 0 {
		return ips[0]
	}
	return ""
}

func keys(m map[string]string) []string {
	out := make([]string, 0, len(m))
	for k := range m {
		out = append(out, k)
	}
	return out
}

// instanceIDFromCID recovers the instance id from a container name (nc-<id>).
func instanceIDFromCID(cid string) string {
	return strings.TrimPrefix(cid, "nc-")
}

// normalizeInstanceID strips any container-name prefix from an id so the same
// instance always maps to one bare id. The control plane normally sends the
// bare id, but a rebuild/delete may arrive with the prefixed container name;
// without this every such request would create a second "nc-nc-<id>" container
// and a fresh disk image, orphaning the instance's real data.
func normalizeInstanceID(id string) string {
	return strings.TrimPrefix(id, "nc-")
}

func (d *DockerRuntime) Name(id string) string { return "nc-" + normalizeInstanceID(id) }

// SetNodeID updates the registered node id so breakout alerts can be routed
// to the control plane's /internal/nodes/:id/breakouts endpoint. Called by
// the heartbeat loop once registration succeeds.
func (d *DockerRuntime) SetNodeID(id string) {
	if d.nodeIDPtr == nil {
		return
	}
	*d.nodeIDPtr = id
}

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

// SetRootPassword resets the root password of a running instance and persists
// it to credentials.conf so a later rebuild keeps the new password. Used by the
// control plane's "restore cluster access" flow when a user forgets the password.
func (d *DockerRuntime) SetRootPassword(id string, password string) error {
	id = normalizeInstanceID(id)
	name := d.Name(id)
	if out, err := exec.Command("docker", "inspect", "-f", "{{.State.Running}}", name).CombinedOutput(); err != nil {
		return fmt.Errorf("instance not found: %s", strings.TrimSpace(string(out)))
	}
	// Change the password inside the running container. chpasswd reads
	// "user:password" from stdin, so the password is never interpolated into a
	// shell string (no injection surface).
	cmd := exec.Command("docker", "exec", "-i", name, "chpasswd")
	cmd.Stdin = strings.NewReader("root:" + password + "\n")
	if out, err := cmd.CombinedOutput(); err != nil {
		return fmt.Errorf("chpasswd: %v: %s", err, strings.TrimSpace(string(out)))
	}
	// Persist for rebuilds. Best-effort: the live password is already changed.
	_ = d.updateStoredPassword(id, password)
	return nil
}

// updateStoredPassword rewrites the ROOT_PASSWORD line in credentials.conf,
// preserving every other key, and keeps the file at 0600.
func (d *DockerRuntime) updateStoredPassword(id, password string) error {
	p := filepath.Join(d.secretsBase, id, "credentials.conf")
	b, err := os.ReadFile(p)
	if err != nil {
		if mkErr := os.MkdirAll(filepath.Dir(p), 0o700); mkErr != nil {
			return mkErr
		}
		return os.WriteFile(p, []byte("ROOT_PASSWORD="+shellEscape(password)+"\n"), 0o600)
	}
	lines := strings.Split(strings.TrimRight(string(b), "\n"), "\n")
	replaced := false
	for i, line := range lines {
		if strings.HasPrefix(strings.TrimSpace(line), "ROOT_PASSWORD=") {
			lines[i] = "ROOT_PASSWORD=" + shellEscape(password)
			replaced = true
		}
	}
	if !replaced {
		lines = append(lines, "ROOT_PASSWORD="+shellEscape(password))
	}
	out := strings.Join(lines, "\n") + "\n"
	if err := os.WriteFile(p, []byte(out), 0o600); err != nil {
		return err
	}
	return os.Chown(p, os.Getuid(), os.Getgid())
}

func (d *DockerRuntime) Create(spec Spec) (Ref, error) {
	// Normalize the id once: labels, secret paths, disk image names and the
	// container name must all be derived from the bare id, never a prefixed
	// one, or rebuilds fork into nc-nc-<id> duplicates with empty data.
	spec.InstanceID = normalizeInstanceID(spec.InstanceID)
	// Resolve port mappings: if the caller provides none, default to SSH-only.
	mappings := spec.PortMappings
	if len(mappings) == 0 {
		sshPort := d.reservePort(spec.InstanceID)
		mappings = []PortMapping{{HostPort: sshPort, ContainerPort: 22}}
	} else {
		// For rebuilds with existing mappings, reuse the persisted SSH port
		// and any previously allocated extra ports.
		mappings = d.reserveExtraPorts(spec.InstanceID, mappings)
	}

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
		// /tmp MUST be executable. Docker's default tmpfs options include
		// noexec, and any workload that unpacks a binary or shared object into
		// /tmp and then loads it dies with "failed to map segment from shared
		// object" (mmap(PROT_EXEC) refused). Confirmed with bun/opencode, and
		// it equally breaks `go build`, npm postinstall helpers and pip
		// wheels. Explicit exec keeps nosuid,nodev and the 1777 mode.
		"--tmpfs", "/tmp:rw,exec,nosuid,nodev,mode=1777",
		"--mount", "type=tmpfs,destination=/dev/shm",
		"--mount", "type=tmpfs,destination=/run",
		"--mount", "type=tmpfs,destination=/var/run",
		"-v", creds + ":/run/nairacloud/credentials.conf:ro",
		"-v", diskMount + ":/var/lib/docker",
		"-l", "nairacloud.instance=" + spec.InstanceID,
		"--label", "nairacloud.disk-image=" + diskImage,
		"--label", "nairacloud.cap-set=" + d.effectiveCapSet(spec),
	}

	// Publish each port mapping: -p host:container for every entry (SSH + extras).
	for _, pm := range mappings {
		args = append(args, "-p", fmt.Sprintf("%d:%d", pm.HostPort, pm.ContainerPort))
	}

	caps, privileged := d.containerCapabilities(spec)
	if privileged {
		args = append(args, "--privileged")
	} else {
		// Capabilities: drop everything, then grant the profile's set.
		args = append(args, "--cap-drop", "ALL")
		for _, c := range caps {
			args = append(args, "--cap-add", c)
		}
		// NOTE: the root filesystem is intentionally NOT mounted read-only.
		// The instance entrypoint writes to /root/.ssh (authorized_keys),
		// /etc/profile.d (MOTD), /etc/ssh/sshd_config.d, /etc/docker
		// (daemon.json), /etc/shadow (chpasswd) and /var/log — all on the
		// rootfs. A read-only root made every instance crash in a restart
		// loop. Filesystem isolation comes from the bind-mounted disk image
		// (state never touches the host), the tmpfs mounts below, the
		// capability/seccomp profile, and the iptables egress enforcement.
		// Drop access to host devices that are never needed inside a managed
		// instance (GPU, KVM, DRI, random, full disk). Docker's default
		// already hides most; this makes the intent explicit and survives
		// daemon restarts.
		args = append(args, "--device", "/dev/null:/dev/null:rw")
		args = append(args, "--device", "/dev/zero:/dev/zero:rw")
		args = append(args, "--device", "/dev/random:/dev/random:rw")
		args = append(args, "--device", "/dev/urandom:/dev/urandom:rw")
		// AppArmor hardens the instance beyond the cap/seccomp set, but only
		// when the host actually has it loaded. On hosts without AppArmor
		// (or where the module is present but the profile fails to load, e.g.
		// a missing fsmount abstraction) applying the profile makes runc
		// abort with "apparmor failed to apply profile" — every instance
		// would fail to start. Detect first and skip when unavailable.
		if aa, err := ensureAppArmorProfile(); err == nil {
			args = append(args, "--security-opt", "apparmor="+aa)
		} else {
			log.Printf("apparmor: skipping instance profile: %v", err)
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
	// Self-heal guest sshd for Alpine/custom snapshots that skip the bootstrap
	// entrypoint. Only touches the container; never DNATs or binds host :22.
	// Instance SSH is published as -p <high>:22 above. Runs after a short wait
	// so bootstrap images can exec sshd -D without racing a second daemon.
	go func(containerName string) {
		time.Sleep(5 * time.Second)
		if err := remountProcSysReadOnly(containerName); err != nil {
			log.Printf("remountProcSysReadOnly %s: %v", containerName, err)
		}
		if err := ensureGuestSshd(containerName); err != nil {
			log.Printf("ensureGuestSshd %s: %v", containerName, err)
		}
	}(name)
	sshPort := 0
	for _, pm := range mappings {
		if pm.ContainerPort == 22 {
			sshPort = pm.HostPort
			break
		}
	}
	return Ref{
		InstanceID:   spec.InstanceID,
		NodeID:       spec.NodeID,
		Provider:     d.cfg.Provider,
		ExternalID:   cid,
		IP:           ip,
		SSHPort:      sshPort,
		PortMappings: mappings,
	}, nil
}

// remountProcSysReadOnly remounts /proc/sys read-only inside the instance's
// mount namespace, from the host, so it holds for every capability profile.
// AppArmor already denies /proc/sys writes when it is loaded; this makes the
// subtree read-only at the VFS layer so a root process inside the instance
// cannot raise host-global sysctls even on hosts without AppArmor. Many
// /proc/sys entries are host-global and writable by euid 0 without a specific
// capability, so an in-container `mount` (which needs CAP_SYS_ADMIN and is a
// no-op for "minimal" instances) is not enough — enter the namespace with
// nsenter and use host privileges.
func remountProcSysReadOnly(container string) error {
	out, err := exec.Command("docker", "inspect", "-f", "{{.State.Pid}}", container).Output()
	if err != nil {
		return err
	}
	pid := strings.TrimSpace(string(out))
	if pid == "" || pid == "0" {
		return fmt.Errorf("container %s has no live pid", container)
	}
	// Bind /proc/sys over itself, then remount that bind read-only. This leaves
	// the rest of /proc (oom_score_adj, the AppArmor exec transition,
	// /proc/self/fd) writable — only the sysctl subtree becomes read-only.
	script := `mount --bind /proc/sys /proc/sys && mount -o remount,ro,bind /proc/sys /proc/sys`
	if o, err := exec.Command("nsenter", "--mount", "--target", pid, "--", "sh", "-c", script).CombinedOutput(); err != nil {
		return fmt.Errorf("remount /proc/sys ro: %s: %w", strings.TrimSpace(string(o)), err)
	}
	return nil
}

// ensureGuestSshd installs and starts openssh inside the instance container when
// missing (common on Alpine snapshots). Guest listens on container :22 only;
// host port 22 is never modified — the agent already published a high host port.
func ensureGuestSshd(container string) error {
	// Raw string: backslashes are literal. Shell sees \n as intended.
	script := `
set +e
# --- sshd keepalive policy (normalized on every instance start) -----------
# sshd_config is first-match-wins, so an override must EDIT the existing file,
# never add a later one. The baked-in image config shipped ClientAliveCountMax
# 3, i.e. sshd dropped any client that went quiet for ~180s — customers saw
# that as being "logged out" of their instance a few minutes after connecting.
# sshd re-reads its configuration for every new connection, so editing the file
# is enough even when sshd is already running.
CONF=/etc/ssh/sshd_config.d/10-nairacloud.conf
if [ -d /etc/ssh/sshd_config.d ]; then
  if [ ! -f "$CONF" ]; then
    printf 'Port 22\nPubkeyAuthentication yes\n' > "$CONF"
  fi
  if grep -qE '^[[:space:]]*ClientAliveCountMax' "$CONF" 2>/dev/null; then
    sed -i 's/^[[:space:]]*ClientAliveCountMax[[:space:]].*/ClientAliveCountMax 60/' "$CONF"
  else
    printf 'ClientAliveCountMax 60\n' >> "$CONF"
  fi
  if grep -qE '^[[:space:]]*ClientAliveInterval' "$CONF" 2>/dev/null; then
    sed -i 's/^[[:space:]]*ClientAliveInterval[[:space:]].*/ClientAliveInterval 60/' "$CONF"
  else
    printf 'ClientAliveInterval 60\n' >> "$CONF"
  fi
fi

# Bootstrap entrypoint already brought sshd up — nothing to do.
if pgrep -x sshd >/dev/null 2>&1; then exit 0; fi
if command -v ss >/dev/null 2>&1 && ss -lnt 2>/dev/null | grep -qE ':22([^0-9]|$)'; then exit 0; fi

# If our bootstrap entrypoint is still running, wait for it to exec sshd -D
# instead of starting a competing daemon (would break Address-already-in-use).
if pgrep -f '/entrypoint.sh' >/dev/null 2>&1; then
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    if pgrep -x sshd >/dev/null 2>&1; then exit 0; fi
    sleep 1
  done
  # Entrypoint still running with no sshd — fall through and heal.
fi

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
    echo "no package manager to install openssh-server" >&2
    exit 1
  fi
fi
mkdir -p /run/sshd /var/run/sshd /etc/ssh/sshd_config.d
if [ ! -f /etc/ssh/ssh_host_ed25519_key ] && [ ! -f /etc/ssh/ssh_host_rsa_key ]; then
  ssh-keygen -A 2>/dev/null || true
fi
# Guest-only Port 22. Do not touch the host node's SSH.
if [ -d /etc/ssh/sshd_config.d ]; then
  printf 'Port 22\nPubkeyAuthentication yes\n' > /etc/ssh/sshd_config.d/10-nairacloud-port.conf
fi
if [ -f /etc/ssh/sshd_config ] && ! grep -qE '^Include .*/sshd_config\.d' /etc/ssh/sshd_config 2>/dev/null; then
  if ! grep -qE '^Port[[:space:]]+22' /etc/ssh/sshd_config 2>/dev/null; then
    printf '\nPort 22\n' >> /etc/ssh/sshd_config
  fi
fi
if pgrep -x sshd >/dev/null 2>&1; then exit 0; fi
SSHD=/usr/sbin/sshd
[ -x "$SSHD" ] || SSHD=/usr/bin/sshd
[ -x "$SSHD" ] || SSHD=$(command -v sshd 2>/dev/null)
if [ -z "$SSHD" ] || [ ! -x "$SSHD" ]; then
  echo "sshd binary still missing" >&2
  exit 1
fi
# Daemonize (no -D) so docker exec returns; bootstrap images use exec sshd -D.
"$SSHD"
sleep 1
pgrep -x sshd >/dev/null 2>&1
`
	cmd := exec.Command("docker", "exec", container, "sh", "-c", script)
	out, err := cmd.CombinedOutput()
	if err != nil {
		return fmt.Errorf("%w: %s", err, strings.TrimSpace(string(out)))
	}
	return nil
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
	// Non-privileged instances run with an explicit device allowlist
	// (null/zero/urandom only) and no --read-only — the entrypoint writes to
	// /root/.ssh, /etc/ssh/sshd_config.d, /etc/docker, /etc/profile.d and
	// /etc/shadow, so a read-only root crashes every instance. Confirm the
	// host engine accepts the device allowlist so a fresh node does not
	// silently ship instances with unrestricted device access.
	probeCmd := "test -w /dev/null && test -r /dev/urandom && test ! -w /dev/kvm"
	out, err := exec.Command("docker", "run", "--rm",
		"--device", "/dev/null:/dev/null:rw",
		"--device", "/dev/zero:/dev/zero:rw",
		"--device", "/dev/random:/dev/random:rw",
		"--device", "/dev/urandom:/dev/urandom:rw",
		"alpine:latest", "sh", "-c", probeCmd).CombinedOutput()
	if err != nil {
		return fmt.Errorf("node cannot run instances with the device allowlist: %s: %w", strings.TrimSpace(string(out)), err)
	}
	// If AppArmor is available, confirm the instance profile actually loads
	// so a fresh node does not silently ship instances whose --security-opt
	// apparmor= makes runc abort at start time.
	if _, err := ensureAppArmorProfile(); err != nil {
		log.Printf("apparmor: instance profile unavailable on this host: %v", err)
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
	out, err := exec.Command("docker", "stats", name, "--no-stream", "--format", "{{.CPUPerc}}|{{.MemUsage}}|{{.NetIO}}|{{.BlockIO}}|{{.PIDs}}").Output()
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
	networkInMb := 0.0
	networkOutMb := 0.0
	if len(fields) > 2 {
		parts := strings.Split(fields[2], "/")
		if len(parts) > 0 {
			if f, ok := parseBytesToMb(strings.TrimSpace(parts[0])); ok {
				networkInMb = f
			}
		}
		if len(parts) > 1 {
			if f, ok := parseBytesToMb(strings.TrimSpace(parts[1])); ok {
				networkOutMb = f
			}
		}
		networkMb = networkInMb + networkOutMb
	}
	diskIoMb := 0.0
	if len(fields) > 3 {
		parts := strings.Split(fields[3], "/")
		readMb := 0.0
		writeMb := 0.0
		if len(parts) > 0 {
			if f, ok := parseBytesToMb(strings.TrimSpace(parts[0])); ok {
				readMb = f
			}
		}
		if len(parts) > 1 {
			if f, ok := parseBytesToMb(strings.TrimSpace(parts[1])); ok {
				writeMb = f
			}
		}
		diskIoMb = readMb + writeMb
	}
	pids := 0
	if len(fields) > 4 {
		if p, err := strconv.Atoi(strings.TrimSpace(fields[4])); err == nil {
			pids = p
		}
	}
	diskGb := d.instanceDiskUsedGb(id)
	return Metrics{
		CPUPct:       cpuPct,
		RAMMb:        ramMb,
		DiskGb:       diskGb,
		NetworkMb:    networkMb,
		NetworkInMb:  networkInMb,
		NetworkOutMb: networkOutMb,
		DiskIoMb:     diskIoMb,
		PIDs:         pids,
	}, nil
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

// InspectRebuildState reads cap-set, CPU/RAM, hostname from the live container
// so rebuild keeps the same plan shape without the HTTP layer knowing Docker.
func (d *DockerRuntime) InspectRebuildState(id string) RebuildState {
	st := RebuildState{CPU: 1.0, RAMMb: 512, StorageGb: 10, Hostname: id}
	name := d.Name(id)
	if out, err := exec.Command("docker", "inspect", "-f",
		`{{index .Config.Labels "nairacloud.cap-set"}}`, name).Output(); err == nil {
		st.CapSet = strings.TrimSpace(string(out))
	}
	if out, err := exec.Command("docker", "inspect", "-f",
		`{{.HostConfig.NanoCpus}} {{.HostConfig.Memory}} {{.Config.Hostname}}`,
		name).Output(); err == nil {
		fields := strings.Fields(string(out))
		if len(fields) >= 2 {
			if nano, err := strconv.ParseFloat(fields[0], 64); err == nil && nano > 0 {
				st.CPU = nano / 1e9
			}
			if mem, err := strconv.ParseInt(fields[1], 10, 64); err == nil && mem > 0 {
				st.RAMMb = int(mem / 1024 / 1024)
			}
		}
		if len(fields) >= 3 && fields[2] != "" && fields[2] != "0" {
			st.Hostname = fields[2]
		}
	}
	if out, err := exec.Command("docker", "inspect", "-f",
		`{{index .Config.Labels "nairacloud.storage-gb"}}`, name).Output(); err == nil {
		if n, err := strconv.Atoi(strings.TrimSpace(string(out))); err == nil && n > 0 {
			st.StorageGb = n
		}
	}
	return st
}

// GetPortMappings introspects a running container's port bindings and returns
// the host→container port pairs so Rebuild can preserve them across re-images.
func (d *DockerRuntime) GetPortMappings(instanceID string) []PortMapping {
	name := d.Name(instanceID)
	out, err := exec.Command("docker", "inspect", "-f",
		`{{range $hp, $bps := .NetworkSettings.Ports}}{{range $bp := $bps}}{{$hp}}|{{$bp.HostPort}}{{"\n"}}{{end}}{{end}}`,
		name).Output()
	if err != nil {
		return nil
	}
	var mappings []PortMapping
	for _, line := range strings.Split(strings.TrimSpace(string(out)), "\n") {
		if line == "" {
			continue
		}
		parts := strings.SplitN(line, "|", 2)
		if len(parts) < 2 {
			continue
		}
		// parts[0] is like "0.0.0.0:22098/tcp" or ":::22098/tcp"
		// parts[1] is the HostPort
		hostPort, _ := strconv.Atoi(parts[1])
		// Parse container port from the binding key
		binding := parts[0]
		// Strip protocol suffix
		binding = strings.TrimSuffix(binding, "/tcp")
		binding = strings.TrimSuffix(binding, "/udp")
		// Strip IP prefix (e.g., 0.0.0.0: or :::)
		if idx := strings.LastIndex(binding, ":"); idx >= 0 {
			binding = binding[idx+1:]
		}
		containerPort, _ := strconv.Atoi(binding)
		if hostPort > 0 && containerPort > 0 {
			mappings = append(mappings, PortMapping{HostPort: hostPort, ContainerPort: containerPort})
		}
	}
	return mappings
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
