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
	ScanBreakouts(stop <-chan struct{})
	SetNodeID(id string)
	InstanceIDs() []string
	Name(id string) string
	GetPortMappings(instanceID string) []PortMapping
	InspectRebuildState(id string) RebuildState
}
