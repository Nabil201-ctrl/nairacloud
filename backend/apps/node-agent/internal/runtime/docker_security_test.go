package runtime

import (
	"testing"

	"github.com/nairacloud/node-agent/internal/config"
)

func TestClampCapSetRequiresDedicatedNodeForElevatedProfiles(t *testing.T) {
	tests := []struct {
		name     string
		cfg      config.Config
		profile  string
		expected string
	}{
		{
			name:     "shared Docker pool cannot grant Docker capabilities",
			cfg:      config.Config{AllowsContainerization: true},
			profile:  "docker",
			expected: "minimal",
		},
		{
			name:     "shared Docker pool cannot grant privileged profile",
			cfg:      config.Config{AllowsContainerization: true},
			profile:  "full",
			expected: "minimal",
		},
		{
			name:     "dedicated Docker node can grant Docker capabilities",
			cfg:      config.Config{AllowsContainerization: true, Dedicated: true},
			profile:  "docker",
			expected: "docker",
		},
		{
			name:     "dedicated node can grant privileged profile",
			cfg:      config.Config{Dedicated: true},
			profile:  "full",
			expected: "full",
		},
		{
			name:     "minimal remains minimal on shared nodes",
			cfg:      config.Config{AllowsContainerization: true},
			profile:  "minimal",
			expected: "minimal",
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			runtime := &DockerRuntime{cfg: tt.cfg}
			if got := runtime.clampCapSet(tt.profile); got != tt.expected {
				t.Fatalf("clampCapSet(%q) = %q, want %q", tt.profile, got, tt.expected)
			}
		})
	}
}

func TestContainerCapabilitiesDoesNotEnablePrivilegedOnSharedNode(t *testing.T) {
	runtime := &DockerRuntime{
		cfg: config.Config{AllowsContainerization: true},
	}

	caps, privileged := runtime.containerCapabilities(Spec{CapSet: "full"})
	if privileged {
		t.Fatal("shared node must never create a privileged container")
	}
	if len(caps) == 0 {
		t.Fatal("shared node should retain the minimal baseline capability set")
	}
}
