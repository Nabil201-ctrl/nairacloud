package edge

import (
	"strings"
	"testing"
)

func TestRenderCaddyfileSingleTenantForwardsACME(t *testing.T) {
	body := RenderCaddyfile("1.2.3.4", []Site{{
		InstanceID: "abc",
		Upstream:   "172.17.0.2:80",
		Hosts:      []string{"web", "web.nairacloud.app", "app.example.com"},
	}})
	if strings.Contains(body, "acme-challenge") && strings.Contains(body, "respond \"\" 404") {
		t.Fatal("must not 404 ACME challenges")
	}
	if !strings.Contains(body, ":80 {\n	reverse_proxy 172.17.0.2:80") {
		t.Fatalf("single tenant should catch-all :80 to the instance\n%s", body)
	}
	if !strings.Contains(body, "https:// {\n") {
		t.Fatal("single tenant should offer on-demand HTTPS catch-all")
	}
	if !strings.Contains(body, "disable_http_challenge") {
		t.Fatal("Caddy must use TLS-ALPN so guest HTTP-01 still works")
	}
	if !strings.Contains(body, "http://app.example.com") {
		t.Fatal("custom domain missing from HTTP site")
	}
	if !strings.Contains(body, "https://app.example.com") {
		t.Fatal("custom domain missing from HTTPS site")
	}
	if strings.Contains(body, "https://web {") || strings.Contains(body, "https://web,") {
		t.Fatal("single-label names must not be HTTPS site addresses")
	}
}

func TestRenderCaddyfileMultiTenantNoCatchAll(t *testing.T) {
	body := RenderCaddyfile("1.2.3.4", []Site{
		{InstanceID: "a", Upstream: "172.17.0.2:80", Hosts: []string{"a.example.com"}},
		{InstanceID: "b", Upstream: "172.17.0.3:80", Hosts: []string{"b.example.com"}},
	})
	if strings.Contains(body, ":80 {\n	reverse_proxy") {
		t.Fatal("multi-tenant must not catch-all :80 to a tenant")
	}
	if !strings.Contains(body, "respond \"no site on this host\" 404") {
		t.Fatal("unknown Host should 404")
	}
	if strings.Contains(body, "https:// {\n") {
		t.Fatal("multi-tenant must not on-demand-issue for unmapped names")
	}
	if !strings.Contains(body, "reverse_proxy 172.17.0.2:80") || !strings.Contains(body, "reverse_proxy 172.17.0.3:80") {
		t.Fatal("each tenant needs its own upstream")
	}
}

func TestRenderCaddyfileOnDemandAskOnly(t *testing.T) {
	body := RenderCaddyfile("1.2.3.4", []Site{{
		Upstream: "172.17.0.2:80",
		Hosts:    []string{"a.example.com"},
	}})
	if strings.Contains(body, "interval") || strings.Contains(body, "burst") {
		t.Fatal("Caddy 2.11+ dropped on_demand_tls interval/burst")
	}
	if !strings.Contains(body, "ask http://127.0.0.1:2020/tls-ask") {
		t.Fatal("on_demand_tls must keep the ask endpoint")
	}
}

func TestDefaultHosts(t *testing.T) {
	got := DefaultHosts("web")
	want := map[string]bool{"web": true, "web.nairacloud.app": true}
	if len(got) != 2 || !want[got[0]] || !want[got[1]] {
		t.Fatalf("got %v", got)
	}
	if DefaultHosts("1.2.3.4") != nil {
		t.Fatal("IP must not become a hostname")
	}
}

func TestAllowedRejectsIP(t *testing.T) {
	m := NewManager()
	m.Update("1.2.3.4", []Site{{Upstream: "172.17.0.2:80", Hosts: []string{"web.example.com"}}})
	if m.Allowed("1.2.3.4") {
		t.Fatal("on-demand must not issue for the node IP")
	}
	if m.Allowed("") {
		t.Fatal("empty domain")
	}
}
