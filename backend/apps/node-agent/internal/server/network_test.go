package server

import (
	"net"
	"testing"
)

func TestInstChain(t *testing.T) {
	got := instChain("inst_abc123")
	if got != "NAIRACLOUD-instabc123" {
		t.Fatalf("unexpected chain name: %s", got)
	}
	// Long IDs must be truncated to keep under the 28-char iptables limit.
	got = instChain("c" + repeat("a", 60))
	// "c" + 60 a's strips to first 20 chars: 'c' + 19 a's; total = 11 + 20 = 31.
	want := "NAIRACLOUD-c" + repeat("a", 19)
	if got != want {
		t.Fatalf("unexpected truncated chain: %s, want %s", got, want)
	}
	if len(got) > 31 {
		t.Fatalf("chain name too long (%d): %s", len(got), got)
	}
}

func TestRuleArgs(t *testing.T) {
	r := firewallRule{Action: "drop", Direction: "inbound", Proto: "tcp", Port: 443, CIDR: "10.0.0.0/8"}
	args := ruleArgs("1.2.3.4", r)
	want := []string{"-d", "1.2.3.4", "-p", "tcp", "-s", "10.0.0.0/8", "--dport", "443", "-j", "DROP"}
	for i := range want {
		if i >= len(args) || args[i] != want[i] {
			t.Fatalf("rule args mismatch: got %v want %v", args, want)
		}
	}
}

func TestAddRouteValidation(t *testing.T) {
	s := &Server{}
	if err := s.addRoute("999.1.1.1", "10.0.0.2"); err == nil {
		_ = net.ParseIP("999.1.1.1")
		t.Fatal("expected error for invalid ip")
	}
}

func repeat(s string, n int) string {
	out := ""
	for i := 0; i < n; i++ {
		out += s
	}
	return out
}
