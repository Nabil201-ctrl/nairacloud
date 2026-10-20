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
