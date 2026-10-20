package runtime

import (
	"encoding/json"
	"fmt"
	"log"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"strings"

	"github.com/nairacloud/node-agent/internal/edge"
)

func applyRootPassword(container, password string) error {
	if password == "" {
		return nil
	}
	cmd := exec.Command("docker", "exec", "-i", container, "chpasswd")
	cmd.Stdin = strings.NewReader("root:" + password + "\n")
	if out, err := cmd.CombinedOutput(); err != nil {
		return fmt.Errorf("chpasswd: %v: %s", err, strings.TrimSpace(string(out)))
	}
	return nil
}

func healPasswordAuth(container string) {
	script := `
CONF=/etc/ssh/sshd_config.d/10-nairacloud.conf
AUTH=""
if [ -f /run/nairacloud/credentials.conf ]; then
  AUTH=$(awk -F= '/^PASSWORD_AUTH=/{print $2; exit}' /run/nairacloud/credentials.conf)
fi
[ "$AUTH" = "yes" ] || exit 0
mkdir -p /etc/ssh/sshd_config.d
if [ ! -f "$CONF" ]; then
  printf 'Port 22\nPermitRootLogin yes\nPasswordAuthentication yes\nPubkeyAuthentication yes\nUsePAM yes\n' > "$CONF"
fi
if grep -qE '^[[:space:]]*PasswordAuthentication' "$CONF" 2>/dev/null; then
  sed -i 's/^[[:space:]]*PasswordAuthentication[[:space:]].*/PasswordAuthentication yes/' "$CONF"
else
  printf 'PasswordAuthentication yes\n' >> "$CONF"
fi
if grep -qE '^[[:space:]]*PermitRootLogin' "$CONF" 2>/dev/null; then
  sed -i 's/^[[:space:]]*PermitRootLogin[[:space:]].*/PermitRootLogin yes/' "$CONF"
else
  printf 'PermitRootLogin yes\n' >> "$CONF"
fi
if [ -f /etc/ssh/sshd_config ]; then
  sed -i -E 's/^#?PasswordAuthentication.*/PasswordAuthentication yes/' /etc/ssh/sshd_config || true
  sed -i -E 's/^#?PermitRootLogin.*/PermitRootLogin yes/' /etc/ssh/sshd_config || true
fi
`
	if out, err := exec.Command("docker", "exec", container, "sh", "-c", script).CombinedOutput(); err != nil {
		log.Printf("healPasswordAuth %s: %s: %v", container, strings.TrimSpace(string(out)), err)
	}
}

func (d *DockerRuntime) applySwap(id string) {
	name := d.Name(id)
	st := d.InspectRebuildState(id)
	if st.RAMMb <= 0 {
		return
	}
	limit := fmt.Sprintf("%dm", MemorySwapLimitMb(st.RAMMb))
	if out, err := exec.Command("docker", "update",
		"--memory", fmt.Sprintf("%dm", st.RAMMb),
		"--memory-swap", limit, name).CombinedOutput(); err != nil {
		log.Printf("swap heal %s: %s: %v", id, strings.TrimSpace(string(out)), err)
		return
	}
	log.Printf("swap heal %s: memory-swap=%s", id, limit)
}

func (d *DockerRuntime) HealSwap() {
	for _, id := range d.InstanceIDs() {
		d.applySwap(id)
	}
}

func (d *DockerRuntime) HealCredentials() {
	entries, err := os.ReadDir(d.secretsBase)
	if err != nil {
		return
	}
	for _, e := range entries {
		if !e.IsDir() {
			continue
		}
		id := e.Name()
		if err := d.stripGuestRootPassword(id); err != nil && !os.IsNotExist(err) {
			log.Printf("credentials heal %s: %v", id, err)
		}
		name := d.Name(id)
		running, err := exec.Command("docker", "inspect", "-f", "{{.State.Running}}", name).Output()
		if err != nil || strings.TrimSpace(string(running)) != "true" {
			continue
		}
		healPasswordAuth(name)
	}
}

func (d *DockerRuntime) Snapshot(id string) InstanceSnapshot {
	id = normalizeInstanceID(id)
	s := InstanceSnapshot{ID: id, Hostname: inspectHostname(d.Name(id)), Image: inspectImage(d.Name(id))}
	for _, m := range d.GetPortMappings(id) {
		if m.ContainerPort == 22 {
			s.SSHPort = m.HostPort
			break
		}
	}
	return s
}

func (d *DockerRuntime) TLSAskAllowed(domain string) bool {
	if d.edge == nil {
		return false
	}
	return d.edge.Allowed(domain)
}

func (d *DockerRuntime) SetDomains(instanceID string, domains []string) error {
	instanceID = normalizeInstanceID(instanceID)
	cleaned := make([]string, 0, len(domains))
	for _, h := range domains {
		h = strings.ToLower(strings.TrimSpace(h))
		h = strings.TrimSuffix(h, ".")
		if h == "" || net.ParseIP(h) != nil {
			continue
		}
		cleaned = append(cleaned, h)
	}
	all := d.loadDomains()
	if len(cleaned) == 0 {
		delete(all, instanceID)
	} else {
		all[instanceID] = cleaned
	}
	if err := d.saveDomains(all); err != nil {
		return err
	}
	d.HealEdge()
	return nil
}

func (d *DockerRuntime) dropInstanceDomains(id string) {
	all := d.loadDomains()
	if _, ok := all[id]; !ok {
		return
	}
	delete(all, id)
	_ = d.saveDomains(all)
}

func (d *DockerRuntime) loadDomains() map[string][]string {
	out := map[string][]string{}
	b, err := os.ReadFile(d.domainsFile)
	if err != nil {
		return out
	}
	_ = json.Unmarshal(b, &out)
	if out == nil {
		out = map[string][]string{}
	}
	return out
}

func (d *DockerRuntime) saveDomains(m map[string][]string) error {
	if err := os.MkdirAll(filepath.Dir(d.domainsFile), 0o700); err != nil {
		return err
	}
	b, err := json.MarshalIndent(m, "", "  ")
	if err != nil {
		return err
	}
	tmp := d.domainsFile + ".tmp"
	if err := os.WriteFile(tmp, b, 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, d.domainsFile)
}

func (d *DockerRuntime) HealEdge() {
	if d.edge == nil {
		d.edge = edge.NewManager()
	}
	nodeIP := d.nodePublicIP()
	sites := d.edgeSites(nodeIP)
	d.edge.Update(nodeIP, sites)
	if err := d.edge.WriteAndReload(edge.DefaultCaddyfile); err != nil {
		log.Printf("edge heal: %v", err)
		return
	}
	log.Printf("edge heal: %d site(s) nodeIP=%s", len(sites), nodeIP)
}

func (d *DockerRuntime) edgeSites(nodeIP string) []edge.Site {
	_ = nodeIP
	extras := d.loadDomains()
	var sites []edge.Site
	for _, id := range d.InstanceIDs() {
		name := d.Name(id)
		ip := inspectIP(name)
		if ip == "" {
			continue
		}
		hostname := inspectHostname(name)
		hosts := edge.DefaultHosts(hostname)
		hosts = append(hosts, extras[id]...)
		sites = append(sites, edge.Site{
			InstanceID: id,
			Upstream:   ip + ":80",
			Hosts:      hosts,
		})
	}
	return mergeImportedSiteHosts(sites)
}

// mergeImportedSiteHosts attaches leftover /etc/caddy/sites/*.caddy names to
// the instance whose container IP matches that file's reverse_proxy target,
// so HTTP-01 for those domains is forwarded even when domains.json is empty.
func mergeImportedSiteHosts(sites []edge.Site) []edge.Site {
	matches, err := filepath.Glob("/etc/caddy/sites/*.caddy")
	if err != nil || len(matches) == 0 {
		return sites
	}
	byIP := map[string]int{}
	for i, s := range sites {
		ip, _, _ := net.SplitHostPort(s.Upstream)
		if ip != "" {
			byIP[ip] = i
		}
	}
	for _, p := range matches {
		host := strings.ToLower(strings.TrimSuffix(filepath.Base(p), ".caddy"))
		if host == "" {
			continue
		}
		body, err := os.ReadFile(p)
		if err != nil {
			continue
		}
		proxyIP := proxyIPFromCaddy(string(body))
		idx, ok := byIP[proxyIP]
		if !ok {
			continue
		}
		sites[idx].Hosts = append(sites[idx].Hosts, host)
	}
	return sites
}

func proxyIPFromCaddy(body string) string {
	for _, line := range strings.Split(body, "\n") {
		line = strings.TrimSpace(line)
		if !strings.HasPrefix(line, "reverse_proxy ") {
			continue
		}
		target := strings.TrimSpace(strings.TrimPrefix(line, "reverse_proxy "))
		fields := strings.Fields(target)
		if len(fields) == 0 {
			continue
		}
		target = fields[0]
		host, _, err := net.SplitHostPort(target)
		if err != nil {
			host = target
		}
		if net.ParseIP(host) != nil {
			return host
		}
	}
	return ""
}

func (d *DockerRuntime) nodePublicIP() string {
	if d.cfg.NodePublicIP != "" {
		return d.cfg.NodePublicIP
	}
	if b, err := os.ReadFile(filepath.Join(d.secretsBase, "node-ip")); err == nil {
		if ip := strings.TrimSpace(string(b)); net.ParseIP(ip) != nil {
			return ip
		}
	}
	if ip := strings.TrimSpace(os.Getenv("NODE_PUBLIC_IP")); net.ParseIP(ip) != nil {
		return ip
	}
	out, err := exec.Command("hostname", "-I").Output()
	if err == nil {
		for _, f := range strings.Fields(string(out)) {
			ip := net.ParseIP(f)
			if ip == nil || ip.IsLoopback() || ip.IsPrivate() {
				// Prefer a public address; fall through to first non-loopback.
				continue
			}
			if v4 := ip.To4(); v4 != nil {
				return v4.String()
			}
		}
		for _, f := range strings.Fields(string(out)) {
			ip := net.ParseIP(f)
			if ip != nil && !ip.IsLoopback() && ip.To4() != nil {
				return ip.To4().String()
			}
		}
	}
	return ""
}
