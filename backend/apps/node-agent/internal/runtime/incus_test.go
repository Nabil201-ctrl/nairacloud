package runtime

import "testing"

func TestIncusMapImageAllowlist(t *testing.T) {
	r := &IncusRuntime{}
	cases := []struct {
		in      string
		wantErr bool
		want    string
	}{
		{"ubuntu-22.04", false, "images:ubuntu/22.04"},
		{"ubuntu-24.04", false, "images:ubuntu/24.04"},
		{"", false, "images:ubuntu/22.04"},
		{"debian-12", true, ""},
		{"almalinux-9", true, ""},
	}
	for _, c := range cases {
		got, err := r.mapImage(c.in)
		if c.wantErr {
			if err == nil {
				t.Fatalf("mapImage(%q) expected error", c.in)
			}
			continue
		}
		if err != nil {
			t.Fatalf("mapImage(%q): %v", c.in, err)
		}
		if got != c.want {
			t.Fatalf("mapImage(%q)=%q want %q", c.in, got, c.want)
		}
	}
}

func TestIncusName(t *testing.T) {
	r := &IncusRuntime{}
	if got := r.Name("abc"); got != "nc-abc" {
		t.Fatalf("Name=%q", got)
	}
	if got := r.Name("nc-abc"); got != "nc-abc" {
		t.Fatalf("Name normalized=%q", got)
	}
}
