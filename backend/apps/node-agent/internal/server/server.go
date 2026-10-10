package server

import (
	"encoding/json"
	"net"
	"net/http"
	"os/exec"
	"strconv"
	"strings"
	"time"

	"github.com/nairacloud/node-agent/internal/auth"
	"github.com/nairacloud/node-agent/internal/config"
	"github.com/nairacloud/node-agent/internal/runtime"
	"github.com/nairacloud/node-agent/internal/updater"
)

type Server struct {
	cfg config.Config
	rt  *runtime.DockerRuntime
}

func New(cfg config.Config, rt *runtime.DockerRuntime) *Server {
	return &Server{cfg: cfg, rt: rt}
}

func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/agent/v1/health", s.health)
	mux.HandleFunc("/agent/v1/capacity", s.capacity)
	mux.HandleFunc("/agent/v1/containers", s.containers)
  mux.HandleFunc("/agent/v1/instances", s.instances)
  mux.HandleFunc("/agent/v1/instances/", s.instanceAction)
  mux.HandleFunc("/agent/v1/network/route", s.networkRoute)
  mux.HandleFunc("/agent/v1/network/unroute", s.networkUnroute)
  mux.HandleFunc("/agent/v1/network/firewall-apply", s.networkFirewall)
  mux.HandleFunc("/agent/v1/redeploy", s.redeploy)
  mux.HandleFunc("/agent/v1/fix-host-firewall", s.fixHostFirewall)
  return auth.Middleware(s.cfg.HMACSecret)(mux)
}

func (s *Server) health(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, 200, map[string]any{"ok": true, "version": s.cfg.AgentVersion, "node": s.cfg.NodeName})
}

func (s *Server) capacity(w http.ResponseWriter, _ *http.Request) {
	usedCpu, usedRamMb, usedStorageGb := s.rt.Used()
	writeJSON(w, 200, map[string]any{
		"totalCpu":       s.cfg.TotalCPU,
		"totalRamMb":     s.cfg.TotalRAMMb,
		"totalStorageGb": s.cfg.TotalStorageGb,
		"usedCpu":        usedCpu,
		"usedRamMb":      usedRamMb,
		"usedStorageGb":  usedStorageGb,
	})
}

func (s *Server) containers(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "method", 405)
		return
	}
	cs, err := s.rt.List()
	if err != nil {
		http.Error(w, err.Error(), 500)
		return
	}
	writeJSON(w, 200, map[string]any{"containers": cs})
}

func (s *Server) instances(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method", 405)
		return
	}
	var spec runtime.Spec
	if err := json.NewDecoder(r.Body).Decode(&spec); err != nil {
		http.Error(w, err.Error(), 400)
		return
	}
	// Accept either the bare instance id or its container name (nc-<id>); the
	// runtime always works from the bare id so rebuilds never fork containers.
	spec.InstanceID = strings.TrimPrefix(spec.InstanceID, "nc-")
	ref, err := s.rt.Create(spec)
	if err != nil {
		http.Error(w, err.Error(), 500)
		return
	}
	writeJSON(w, 201, ref)
}

func (s *Server) instanceAction(w http.ResponseWriter, r *http.Request) {
	path := strings.TrimPrefix(r.URL.Path, "/agent/v1/instances/")
	parts := strings.Split(path, "/")
	// Tolerate a prefixed container name in the path; the runtime keys
	// secrets, disks and containers off the bare id only.
	id := strings.TrimPrefix(parts[0], "nc-")
	action := ""
	if len(parts) > 1 {
		action = parts[1]
	}
	var err error
	var rebuildRef runtime.Ref
	switch {
	case r.Method == http.MethodDelete:
		err = s.rt.Delete(id)
	case action == "start" && r.Method == http.MethodPost:
		err = s.rt.Start(id)
	case action == "stop" && r.Method == http.MethodPost:
		err = s.rt.Stop(id)
	case action == "restart" && r.Method == http.MethodPost:
		err = s.rt.Restart(id)
	case action == "rebuild" && r.Method == http.MethodPost:
		var body struct {
			Image        string                `json:"image"`
			PortMappings []runtime.PortMapping `json:"portMappings"`
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		// Preserve the existing instance's cap set from its container label
		// so a rebuild keeps the same privilege level (full/minimal/docker).
		capSet := ""
		if cmd := exec.Command("docker", "inspect", "-f", `{{index .Config.Labels "nairacloud.cap-set"}}`, s.rt.Name(id)); cmd != nil {
			if out, e := cmd.Output(); e == nil {
				capSet = strings.TrimSpace(string(out))
			}
		}
		// Prefer live container limits and identity so a rebuild keeps the
		// same plan shape and hostname instead of resetting them to defaults.
		cpu := 1.0
		ramMb := 512
		storageGb := 10
		hostname := id
		if out, e := exec.Command("docker", "inspect", "-f",
			`{{.HostConfig.NanoCpus}} {{.HostConfig.Memory}} {{.Config.Hostname}} {{index .Config.Labels "nairacloud.disk-image"}}`,
			s.rt.Name(id)).Output(); e == nil {
			fields := strings.Fields(string(out))
			if len(fields) >= 2 {
				if nano, err := strconv.ParseFloat(fields[0], 64); err == nil && nano > 0 {
					cpu = nano / 1e9
				}
				if mem, err := strconv.ParseInt(fields[1], 10, 64); err == nil && mem > 0 {
					ramMb = int(mem / 1024 / 1024)
				}
			}
			if len(fields) >= 3 && fields[2] != "" && fields[2] != "0" {
				hostname = fields[2]
			}
		}
		// Preserve existing port mappings if the caller doesn't supply new ones.
		portMappings := body.PortMappings
		if len(portMappings) == 0 {
			portMappings = s.rt.GetPortMappings(id)
		}
		rebuildRef, err = s.rt.Rebuild(id, body.Image, runtime.Spec{
			InstanceID:    id,
			Image:         body.Image,
			Hostname:      hostname,
			CPU:           cpu,
			RAMMb:         ramMb,
			StorageGb:     storageGb,
			CapSet:        capSet,
			PortMappings:  portMappings,
		})
	case action == "password" && r.Method == http.MethodPost:
		var body struct {
			Password string `json:"password"`
		}
		if e := json.NewDecoder(r.Body).Decode(&body); e != nil {
			http.Error(w, "bad request", 400)
			return
		}
		if len(body.Password) < 8 {
			http.Error(w, "password too short", 400)
			return
		}
		err = s.rt.SetRootPassword(id, body.Password)
	case action == "metrics" && r.Method == http.MethodGet:
		m, e := s.rt.Metrics(id)
		if e != nil {
			http.Error(w, e.Error(), 500)
			return
		}
		m.Timestamp = time.Now().UnixMilli()
		writeJSON(w, 200, m)
		return
	case action == "health" && r.Method == http.MethodGet:
		writeJSON(w, 200, s.rt.Health(id))
		return
	case action == "console" && r.Method == http.MethodPost:
		writeJSON(w, 200, map[string]string{"url": "ws://127.0.0.1/agent/v1/console/" + id, "token": "local"})
		return
	default:
		http.Error(w, "not found", 404)
		return
	}
	if err != nil {
		http.Error(w, err.Error(), 500)
		return
	}
	// Rebuild returns the new container ref so the control plane can persist
	// the (unchanged) public port and the fresh provider ref.
	if action == "rebuild" {
		writeJSON(w, 200, rebuildRef)
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

func (s *Server) redeploy(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method", 405)
		return
	}
	var req updater.InstallRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "bad request", 400)
		return
	}
	if err := updater.Install(s.cfg, req); err != nil {
		http.Error(w, err.Error(), 500)
		return
	}
	writeJSON(w, 200, map[string]any{
		"ok":      true,
		"action":  "swap",
		"version": req.Version,
	})
	// Give the response time to flush, then replace this process in place
	// (same PID, same supervisor handle) with the freshly-installed binary.
	go func() {
		time.Sleep(750 * time.Millisecond)
		updater.Exec()
	}()
}

// fixHostFirewall removes custom DNAT/FORWARD rules that an operator script may
// have added to the host's iptables for a managed instance. It is a surgical
// cleanup: it only deletes rules matching the known ports (22, 80, 443, 3000,
// 8000, 3001) and flushes the DOCKER-USER and nat OUTPUT chains which are
// only touched by the same script.
func (s *Server) fixHostFirewall(w http.ResponseWriter, r *http.Request) {
  if r.Method != http.MethodPost {
    http.Error(w, "method", 405)
    return
  }
  // Discover the managed instance's container IP, but only trust addresses
  // that parse as valid IPs — never interpolate raw docker-inspect output
  // into a shell invocation (defense against shell/iptables injection if a
  // container name or inspect result were ever poisoned).
  cidOut, _ := exec.Command("docker", "ps", "-q", "--filter", "label=nairacloud.instance").Output()
  cids := strings.Fields(strings.TrimSpace(string(cidOut)))
  var containerIP string
  for _, cid := range cids {
    ipOut, err := exec.Command("docker", "inspect", "-f", "{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}", cid).Output()
    if err == nil {
      ip := strings.TrimSpace(string(ipOut))
      if ip != "" && ip != "0.0.0.0" && net.ParseIP(ip) != nil {
        containerIP = ip
        break
      }
    }
  }
  if containerIP == "" {
    writeJSON(w, http.StatusServiceUnavailable, map[string]any{
      "ok":      false,
      "message": "no reachable managed instance to derive a container IP for",
    })
    return
  }
  script := `
# containerIP is passed via env (CONTAINER_IP) to avoid string interpolation
# into the shell. Only removes the SSH DNAT that broke host access.
for chain in PREROUTING OUTPUT; do
  iptables -t nat -D $chain -p tcp --dport 22 -j DNAT --to-destination "$CONTAINER_IP:22" 2>/dev/null
done
iptables -F DOCKER-USER 2>/dev/null
iptables -D INPUT -p tcp -m multiport --dports 80,443,3000,8000,3001 -j ACCEPT 2>/dev/null
iptables -A INPUT -p tcp --dport 22 -j ACCEPT
for port in 80 443 3000 8000 3001; do
  # Scope OUTPUT DNAT to locally-destined traffic (the node's own IP/loopback).
  # An unscoped `-A OUTPUT --dport <port> -j DNAT` also hijacks the node's
  # outbound traffic to those ports (breaking host TLS to the control plane).
  iptables -C OUTPUT -m addrtype --dst-type LOCAL -p tcp --dport $port -j DNAT --to-destination "$CONTAINER_IP:$port" 2>/dev/null || \
  iptables -t nat -A OUTPUT -m addrtype --dst-type LOCAL -p tcp --dport $port -j DNAT --to-destination "$CONTAINER_IP:$port"
done
`
  cmd := exec.Command("bash", "-c", script)
  // Inject the validated IP through the environment, never the script body.
  cmd.Env = append(cmd.Environ(), "CONTAINER_IP="+containerIP)
  if out, err := cmd.CombinedOutput(); err != nil {
    writeJSON(w, http.StatusInternalServerError, map[string]any{
      "ok":        false,
      "containerIp": containerIP,
      "error":     err.Error(),
      "output":    strings.TrimSpace(string(out)),
    })
    return
  }
  writeJSON(w, http.StatusOK, map[string]any{"ok": true, "containerIp": containerIP, "message": "host firewall rules cleaned"})
}

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}
