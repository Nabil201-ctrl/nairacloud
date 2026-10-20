package runtime

import "testing"

func TestSpecValidateCapsRejectsUnboundedSpecs(t *testing.T) {
	cases := []struct {
		name string
		spec Spec
	}{
		{"zero ram (docker reads --memory 0 as unlimited)", Spec{CPU: 1, RAMMb: 0, StorageGb: 10}},
		{"negative ram", Spec{CPU: 1, RAMMb: -1, StorageGb: 10}},
		{"zero cpu (docker reads --cpus 0 as unlimited)", Spec{CPU: 0, RAMMb: 512, StorageGb: 10}},
		{"zero storage", Spec{CPU: 1, RAMMb: 512, StorageGb: 0}},
		{"negative storage", Spec{CPU: 1, RAMMb: 512, StorageGb: -5}},
	}
	for _, tc := range cases {
		if err := tc.spec.ValidateCaps(); err == nil {
			t.Errorf("%s: expected rejection, got nil", tc.name)
		}
	}
}

func TestSpecValidateCapsAcceptsCompleteSpecs(t *testing.T) {
	spec := Spec{CPU: 0.5, RAMMb: 512, StorageGb: 10}
	if err := spec.ValidateCaps(); err != nil {
		t.Fatalf("expected acceptance, got %v", err)
	}
}

func TestDiskQuotaProjectIDIsStableAndInRange(t *testing.T) {
	const id = "cdab309cbcf76157a6e7153dd"
	first := diskQuotaProjectID(id)
	if first != diskQuotaProjectID(id) {
		t.Fatal("project id must be deterministic for an instance")
	}
	if first < 100000 || first >= 4000000 {
		t.Fatalf("project id %d out of the reserved range", first)
	}
	// A different instance must not land on the same project id by accident.
	if diskQuotaProjectID("cmvdqsvj1byexuiuvew9f9") == first {
		t.Fatal("distinct instances collided on a project id")
	}
}

func TestParseStorageOptSize(t *testing.T) {
	cases := map[string]int{
		"40g":         40,
		"40G":         40,
		"10737418240": 10,
		"1024m":       1,
		"":            0,
		"bogus":       0,
	}
	for in, want := range cases {
		if got := parseStorageOptSize(in); got != want {
			t.Errorf("parseStorageOptSize(%q) = %d, want %d", in, got, want)
		}
	}
}

func TestParseOverlayMountinfoExtractsCommaGluedDirs(t *testing.T) {
	// Real /proc/PID/mountinfo shape: upperdir= and workdir= live inside one
	// comma-separated superblock-options field. Whitespace-only splitting
	// never sees them — that bug left workdir untagged and broke apt with
	// EXDEV ("Invalid cross-device link").
	cases := []struct {
		name      string
		mountinfo string
		wantUpper string
		wantWork  string
	}{
		{
			name: "containerd snapshotter",
			mountinfo: "2090 1913 0:164 / / rw,relatime shared:178 - overlay overlay " +
				"rw,relatime,lowerdir=/var/lib/containerd/io.containerd.snapshotter.v1.overlayfs/snapshots/152/fs:" +
				"/var/lib/containerd/io.containerd.snapshotter.v1.overlayfs/snapshots/151/fs," +
				"upperdir=/var/lib/containerd/io.containerd.snapshotter.v1.overlayfs/snapshots/153/fs," +
				"workdir=/var/lib/containerd/io.containerd.snapshotter.v1.overlayfs/snapshots/153/work",
			wantUpper: "/var/lib/containerd/io.containerd.snapshotter.v1.overlayfs/snapshots/153/fs",
			wantWork:  "/var/lib/containerd/io.containerd.snapshotter.v1.overlayfs/snapshots/153/work",
		},
		{
			name: "docker overlay2",
			mountinfo: "225 183 0:49 / / rw,relatime - overlay overlay " +
				"rw,relatime,lowerdir=/var/lib/docker/overlay2/l/ABC:/var/lib/docker/overlay2/l/DEF," +
				"upperdir=/var/lib/docker/overlay2/xxx/diff,workdir=/var/lib/docker/overlay2/xxx/work",
			wantUpper: "/var/lib/docker/overlay2/xxx/diff",
			wantWork:  "/var/lib/docker/overlay2/xxx/work",
		},
		{
			name: "ignores non-root mounts",
			mountinfo: "100 90 0:40 / /var/lib/docker rw,relatime - overlay overlay " +
				"rw,upperdir=/ignore/fs,workdir=/ignore/work\n" +
				"101 90 0:41 / / rw,relatime - overlay overlay " +
				"rw,upperdir=/real/fs,workdir=/real/work",
			wantUpper: "/real/fs",
			wantWork:  "/real/work",
		},
		{
			name:      "empty when no overlay root",
			mountinfo: "24 29 0:22 / /sys rw,nosuid - sysfs sysfs rw",
			wantUpper: "",
			wantWork:  "",
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			upper, work := parseOverlayMountinfo(tc.mountinfo)
			if upper != tc.wantUpper || work != tc.wantWork {
				t.Fatalf("parseOverlayMountinfo = (%q, %q), want (%q, %q)",
					upper, work, tc.wantUpper, tc.wantWork)
			}
		})
	}
}
