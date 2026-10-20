package runtime

// RebuildState carries identity + limits preserved across a rebuild so the
// HTTP layer does not hard-code docker inspect.
type RebuildState struct {
	CapSet    string
	CPU       float64
	RAMMb     int
	StorageGb int
	Hostname  string
}

// Runtime is the compute backend used by the HTTP server and heartbeat loop.
// DockerRuntime and IncusRuntime both implement it; main selects via
// NAIRACLOUD_RUNTIME.
type Runtime interface {
	Create(spec Spec) (Ref, error)
	Delete(id string) error
	Start(id string) error
	Stop(id string) error
	Restart(id string) error
	Rebuild(id, image string, spec Spec) (Ref, error)
	SetRootPassword(id, password string) error
	Metrics(id string) (Metrics, error)
	Health(id string) InstanceHealth
	List() ([]Container, error)
	Used() (cpu float64, ramMb int, storageGb int)
	ValidateCapabilities() error
	EnforceSmtpPolicy()
	// RecoverStrandedInstances brings back instances an engine restart abandoned
	// before the runtime's confinement profile was in place (boot-order race).
	RecoverStrandedInstances()
	// HealDiskQuotas re-tags each running instance's overlay upperdir and
	// workdir with the same XFS project so apt/dpkg/pip stop failing with
	// "Invalid cross-device link" on guests that only got an upperdir tag.
	HealDiskQuotas()
	// HealDpkgOverlay force-copy-ups /var/lib/dpkg status files into the
	// overlay upperdir and installs an apt Pre-Invoke hook so dpkg's
	// status-old rotation never hits the nouserxattr whiteout EXDEV bug.
	HealDpkgOverlay()
	// EnforceNetworkIsolation re-asserts the host-wide rules that keep instances
	// off each other and off the host. Self-healing: anything that flushes the
	// filter table (a daemon restart, a firewall reload) must not silently
	// reopen lateral movement, so the agent re-applies these on a timer.
	EnforceNetworkIsolation()
	ScanBreakouts(stop <-chan struct{})
	SetNodeID(id string)
	InstanceIDs() []string
	Name(id string) string
	GetPortMappings(instanceID string) []PortMapping
	// PublishPort DNATs a high host port to containerPort on a running guest.
	PublishPort(instanceID string, containerPort int, proto string) (PortMapping, error)
	// UnpublishPort removes a previously published service port (not SSH).
	UnpublishPort(instanceID string, hostPort int) error
	// HealPublishedPorts re-installs DNAT rules after agent restart / nat flush.
	HealPublishedPorts()
	InspectRebuildState(id string) RebuildState
}
