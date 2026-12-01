package edge

import (
	"strings"
	"testing"
)

func TestRenderCaddyfileSingleTenantForwardsACME(t *testing.T) {
	body := RenderCaddyfile("1.2.3.4", "", []Site{{
		InstanceID: "abc",
		Upstream:   "172.17.0.2:80",
		Hosts:      []string{"web", "web.nairacloud.xyz", "app.example.com"},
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
	body := RenderCaddyfile("1.2.3.4", "", []Site{
		{InstanceID: "a", Upstream: "172.17.0.2:80", Hosts: []string{"a.example.com"}},
		{InstanceID: "b", Upstream: "172.17.0.3:80", Hosts: []string{"b.example.com"}},
	})
	if strings.Contains(body, ":80 {\n	reverse_proxy") {
		t.Fatal("multi-tenant must not catch-all :80 to a tenant")
	}
	if !strings.Contains(body, "respond \"No site configured\" 404") {
		t.Fatal("unknown Host should 404")
	}
	if strings.Contains(body, "https:// {\n") {
		t.Fatal("multi-tenant must not on-demand-issue for unmapped names")
	}
	if !strings.Contains(body, "reverse_proxy 172.17.0.2:80") || !strings.Contains(body, "reverse_proxy 172.17.0.3:80") {
		t.Fatal("each tenant needs its own upstream")
	}
	// The node IP has no Host header. Picking the first tenant for it is what
	// made one site look "tied" to the cluster IP; multi-tenant must 404.
	if strings.Contains(body, "http://1.2.3.4 {\n\treverse_proxy") {
		t.Fatalf("multi-tenant node IP must not proxy to a tenant\n%s", body)
	}
}

func TestRenderCaddyfileManySitesOnOneNode(t *testing.T) {
	// One physical node can host many customer instances. Each one must get a
	// distinct Host block and its own origin; no site may claim the node IP or
	// shadow another tenant.
	sites := []Site{
		{InstanceID: "a", Upstream: "172.17.0.2:8080", Hosts: []string{"62.171.155.107.site-a.sslip.io"}},
		{InstanceID: "b", Upstream: "172.17.0.3:3000", Hosts: []string{"62.171.155.107.site-b.sslip.io"}},
		{InstanceID: "c", Upstream: "172.17.0.4:80", Hosts: []string{"62.171.155.107.site-c.sslip.io"}},
	}
	body := RenderCaddyfile("62.171.155.107", "", sites)
	for _, site := range sites {
		if !strings.Contains(body, "reverse_proxy "+site.Upstream) {
			t.Fatalf("missing upstream %s in\n%s", site.Upstream, body)
		}
		if !strings.Contains(body, "https://"+site.Hosts[0]) {
			t.Fatalf("missing HTTPS host %s in\n%s", site.Hosts[0], body)
		}
	}
	if strings.Contains(body, "http://62.171.155.107 {\n\treverse_proxy") {
		t.Fatal("node IP must not route to one tenant when several are hosted")
	}
	if !strings.Contains(body, "respond \"No site configured\" 404") {
		t.Fatal("unknown Host must 404")
	}
}

func TestValidHostRejectsMalformedLabels(t *testing.T) {
	for _, host := range []string{"-bad.example.com", "bad-.example.com", "a..example.com", "a_b.example.com"} {
		if validHost(host) {
			t.Fatalf("validHost(%q) = true", host)
		}
	}
	for _, host := range []string{"web", "web-2", "62.171.155.107.web-2.sslip.io", "app.example.com"} {
		if !validHost(host) {
			t.Fatalf("validHost(%q) = false", host)
		}
	}
}

func TestUpdateDropsDuplicateHost(t *testing.T) {
	m := NewManager()
	m.Update("1.2.3.4", "", []Site{
		{InstanceID: "a", Upstream: "172.17.0.2:80", Hosts: []string{"shared.example.com", "a.example.com"}},
		{InstanceID: "b", Upstream: "172.17.0.3:80", Hosts: []string{"shared.example.com", "b.example.com"}},
	})
	_, _, sites := m.Snapshot()
	if len(sites) != 2 {
		t.Fatalf("want 2 sites, got %v", sites)
	}
	if !strings.Contains(strings.Join(sites[0].Hosts, ","), "shared.example.com") {
		t.Fatalf("first claim should keep the host: %v", sites[0].Hosts)
	}
	for _, h := range sites[1].Hosts {
		if h == "shared.example.com" {
			t.Fatalf("duplicate host must be dropped from the second site: %v", sites[1].Hosts)
		}
	}
	// Rendering the deduped snapshot must be a config Caddy can parse.
	body := RenderCaddyfile("1.2.3.4", "", sites)
	if strings.Count(body, "shared.example.com") != 2 {
		// Once in the HTTP block and once in the HTTPS block.
		t.Fatalf("host rendered %d times, want 2\n%s", strings.Count(body, "shared.example.com"), body)
	}
}

func TestDropImported(t *testing.T) {
	got := dropImported(
		[]string{"api.example.com", "www.example.com", "Web.Example.com."},
		map[string]string{
			"api.example.com": "172.17.0.2:3000",
			"web.example.com": "172.17.0.3:80",
		},
	)
	if len(got) != 1 || got[0] != "www.example.com" {
		t.Fatalf("got %v", got)
	}
}

func TestReverseProxyTarget(t *testing.T) {
	cases := map[string]string{
		"api.example.com {\n\treverse_proxy 172.17.0.2:3000\n}\n":   "172.17.0.2:3000",
		"x.example.com {\n\treverse_proxy backend\n}\n":             "backend:80",
		"x.example.com {\n\treverse_proxy {\n\t\tto a:80\n\t}\n}\n": "",
	}
	for body, want := range cases {
		if got := reverseProxyTarget(body); got != want {
			t.Fatalf("reverseProxyTarget(%q) = %q, want %q", body, got, want)
		}
	}
}

func TestRenderCaddyfileOnDemandAskOnly(t *testing.T) {
	body := RenderCaddyfile("1.2.3.4", "", []Site{{
		Upstream: "172.17.0.2:80",
		Hosts:    []string{"a.example.com"},
	}})
	// on_demand_tls must keep the ask endpoint (Caddy 2.11+ dropped interval/burst there).
	if strings.Contains(body, "on_demand_tls") {
		block := body[strings.Index(body, "on_demand_tls"):]
		if end := strings.Index(block, "}\n"); end > 0 {
			block = block[:end]
		}
		if strings.Contains(block, "interval") || strings.Contains(block, "burst") {
			t.Fatal("Caddy 2.11+ dropped on_demand_tls interval/burst")
		}
	}
	if !strings.Contains(body, "ask http://127.0.0.1:2020/tls-ask") {
		t.Fatal("on_demand_tls must keep the ask endpoint")
	}
	// The stock Caddy binary does not include the third-party ratelimit
	// module. Do not emit rate_limit or key directives: Caddy would reject
	// the generated config and take every tenant route offline. Per-tenant
	// request throttling needs a supported proxy/module before it can be added.
	// Per-site body size cap.
	if !strings.Contains(body, "max_size 16MB") {
		t.Fatal("per-site request_body max_size missing")
	}
	// Stock Caddy must not receive directives from the unavailable module.
	if strings.Contains(body, "rate_limit") || strings.Contains(body, "key {http.request.host}") {
		t.Fatal("generated config must not contain unsupported rate-limit directives")
	}
}

func TestDefaultHosts(t *testing.T) {
	got := DefaultHosts("testednigga", "1.2.3.4", "")
	want := map[string]bool{
		"testednigga.nairacloud.xyz":       true,
		"web-testednigga.nairacloud.xyz":   true,
		"1.2.3.4.testednigga.sslip.io":     true,
		"1.2.3.4.web-testednigga.sslip.io": true,
	}
	if len(got) != 4 {
		t.Fatalf("got %v", got)
	}
	for _, h := range got {
		if !want[h] {
			t.Fatalf("unexpected %s in %v", h, got)
		}
	}
	// sslip.io reads the first four numeric labels. A hostname ending in a
	// digit must not change the resolved address, so the IP has to come first.
	digit := DefaultHosts("web-2", "62.171.155.107", "")
	if !contains(digit, "62.171.155.107.web-2.sslip.io") {
		t.Fatalf("digit hostname lost the IP-first name: %v", digit)
	}
	if !contains(digit, "62.171.155.107.web-web-2.sslip.io") {
		t.Fatalf("missing legacy sslip name: %v", digit)
	}
	if !contains(digit, "web-2.nairacloud.xyz") {
		t.Fatalf("missing platform name: %v", digit)
	}
	if !contains(digit, "web-web-2.nairacloud.xyz") {
		t.Fatalf("missing legacy platform name: %v", digit)
	}
	if DefaultHosts("1.2.3.4", "1.2.3.4", "") != nil {
		t.Fatal("IP must not become a hostname")
	}
}

func TestRouteHosts(t *testing.T) {
	got := RouteHosts("api", "testednigga", "62.171.155.107", "")
	if !contains(got, "api-testednigga.nairacloud.xyz") {
		t.Fatalf("missing platform host: %v", got)
	}
	if !contains(got, "62.171.155.107.api-testednigga.sslip.io") {
		t.Fatalf("missing sslip host: %v", got)
	}
	web := RouteHosts("web", "testednigga", "62.171.155.107", "")
	if !contains(web, "testednigga.nairacloud.xyz") {
		t.Fatalf("web route must use the bare platform host: %v", web)
	}
	if !contains(web, "web-testednigga.nairacloud.xyz") {
		t.Fatalf("web route must keep the legacy platform host: %v", web)
	}
}

func contains(list []string, want string) bool {
	for _, v := range list {
		if v == want {
			return true
		}
	}
	return false
}

func TestAllowedRejectsIP(t *testing.T) {
	m := NewManager()
	m.Update("1.2.3.4", "", []Site{{Upstream: "172.17.0.2:80", Hosts: []string{"web.example.com"}}})
	if m.Allowed("1.2.3.4") {
		t.Fatal("on-demand must not issue for the node IP")
	}
	if m.Allowed("") {
		t.Fatal("empty domain")
	}
}
