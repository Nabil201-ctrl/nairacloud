package runtime

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestWriteCredentialsOmitsRootPassword(t *testing.T) {
	dir := t.TempDir()
	d := &DockerRuntime{secretsBase: dir}
	p, err := d.writeCredentials(Spec{
		InstanceID:   "abc",
		RootPassword: "s3cret-pass",
		SSHPublicKey: "ssh-ed25519 AAAA",
		Hostname:     "web",
		RAMMb:        512,
		CPU:          1,
		StorageGb:    10,
	})
	if err != nil {
		t.Fatal(err)
	}
	body, err := os.ReadFile(p)
	if err != nil {
		t.Fatal(err)
	}
	got := string(body)
	if strings.Contains(got, "s3cret-pass") || strings.Contains(got, "ROOT_PASSWORD=") {
		t.Fatalf("guest credentials leaked the root password:\n%s", got)
	}
	if !strings.Contains(got, "PASSWORD_AUTH=yes") {
		t.Fatalf("expected PASSWORD_AUTH=yes, got:\n%s", got)
	}
	secret, err := os.ReadFile(filepath.Join(dir, "abc", "root.password"))
	if err != nil {
		t.Fatal(err)
	}
	if strings.TrimSpace(string(secret)) != "s3cret-pass" {
		t.Fatalf("host-only secret = %q", secret)
	}
}

func TestStripGuestRootPasswordMigratesLegacy(t *testing.T) {
	dir := t.TempDir()
	id := "legacy"
	d := &DockerRuntime{secretsBase: dir}
	p := filepath.Join(dir, id, "credentials.conf")
	if err := os.MkdirAll(filepath.Dir(p), 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(p, []byte("SSH_PUBLIC_KEY=ssh-ed25519 AAAA\nROOT_PASSWORD=legacy-secret\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := d.stripGuestRootPassword(id); err != nil {
		t.Fatal(err)
	}
	body, _ := os.ReadFile(p)
	if strings.Contains(string(body), "ROOT_PASSWORD=") || strings.Contains(string(body), "legacy-secret") {
		t.Fatalf("still present:\n%s", body)
	}
	if !strings.Contains(string(body), "PASSWORD_AUTH=yes") {
		t.Fatalf("missing PASSWORD_AUTH:\n%s", body)
	}
	if d.readRootPasswordSecret(id) != "legacy-secret" {
		t.Fatalf("secret not migrated: %q", d.readRootPasswordSecret(id))
	}
}
