package server

import (
	"encoding/json"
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
	mux.HandleFunc("/agent/v1/redeploy", s.redeploy)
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
	id := parts[0]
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
		// Prefer live container limits so rebuild keeps the same plan shape.
		cpu := 1.0
		ramMb := 512
		storageGb := 10
		if out, e := exec.Command("docker", "inspect", "-f",
			`{{.HostConfig.NanoCpus}} {{.HostConfig.Memory}} {{index .Config.Labels "nairacloud.disk-image"}}`,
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
		}
		// Preserve existing port mappings if the caller doesn't supply new ones.
		portMappings := body.PortMappings
		if len(portMappings) == 0 {
			portMappings = s.rt.GetPortMappings(id)
		}
		rebuildRef, err = s.rt.Rebuild(id, body.Image, runtime.Spec{
			InstanceID:    id,
			Image:         body.Image,
			Hostname:      id,
			CPU:           cpu,
			RAMMb:         ramMb,
			StorageGb:     storageGb,
			CapSet:        capSet,
			PortMappings:  portMappings,
		})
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

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}
