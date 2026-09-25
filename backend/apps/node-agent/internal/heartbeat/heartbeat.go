package heartbeat

import (
	"bytes"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"strconv"
	"time"

	"github.com/nairacloud/node-agent/internal/auth"
	"github.com/nairacloud/node-agent/internal/config"
	"github.com/nairacloud/node-agent/internal/runtime"
)

func Loop(cfg config.Config, nodeID string, rt *runtime.DockerRuntime) {
	client := &http.Client{Timeout: 10 * time.Second}
	for {
		if nodeID == "" {
			id, err := register(client, cfg, rt)
			if err != nil {
				log.Printf("register: %v", err)
				time.Sleep(cfg.HeartbeatEvery)
				continue
			}
			nodeID = id
			log.Printf("registered as %s", nodeID)
		}
		if err := beat(client, cfg, nodeID, rt); err != nil {
			log.Printf("heartbeat: %v", err)
		}
		reportInstanceMetrics(client, cfg, nodeID, rt)
		time.Sleep(cfg.HeartbeatEvery)
	}
}

// reportInstanceMetrics pushes a usage sample per running managed container.
// The control plane stores these as UsageMetric rows, which feed the hourly
// rollup and the automated sustained-high-CPU abuse scan.
func reportInstanceMetrics(client *http.Client, cfg config.Config, nodeID string, rt *runtime.DockerRuntime) {
	if rt == nil {
		return
	}
	for _, instanceID := range rt.InstanceIDs() {
		m, err := rt.Metrics(instanceID)
		if err != nil {
			continue
		}
		body, _ := json.Marshal(map[string]any{
			"instanceId": instanceID,
			"cpuPct":     m.CPUPct,
			"ramMb":      m.RAMMb,
			"diskGb":     m.DiskGb,
			"networkMb":  m.NetworkMb,
		})
		resp, err := signed(client, cfg, http.MethodPost, "/internal/nodes/"+nodeID+"/metrics", body)
		if err != nil {
			continue
		}
		resp.Body.Close()
	}
}

func register(client *http.Client, cfg config.Config, rt *runtime.DockerRuntime) (string, error) {
	// Report observed usage at registration time so the control plane's
	// sellable pool reflects what is actually running on a newly-added server
	// (including pre-existing containers), instead of assuming zero.
	var usedCpu float64
	usedRamMb, usedStorageGb := 0, 0
	if rt != nil {
		uc, ur, us := rt.Used()
		usedCpu, usedRamMb, usedStorageGb = uc, ur, us
	}
	body, _ := json.Marshal(map[string]any{
		"name": cfg.NodeName, "provider": cfg.Provider, "region": cfg.Region,
		"hostname": cfg.NodeName, "agentVersion": cfg.AgentVersion,
		"totalCpu": cfg.TotalCPU, "totalRamMb": cfg.TotalRAMMb, "totalStorageGb": cfg.TotalStorageGb,
		"reservedCpu": cfg.ReservedCPU, "reservedRamMb": cfg.ReservedRAMMb, "reservedStorageGb": cfg.ReservedStorageGb,
		"usedCpu": usedCpu, "usedRamMb": usedRamMb, "usedStorageGb": usedStorageGb,
	})
	resp, err := signed(client, cfg, http.MethodPost, "/internal/nodes/register", body)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	var out struct {
		Data struct {
			ID string `json:"id"`
		} `json:"data"`
		ID string `json:"id"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&out); err != nil {
		return "", err
	}
	if out.Data.ID != "" {
		return out.Data.ID, nil
	}
	return out.ID, nil
}

func beat(client *http.Client, cfg config.Config, id string, rt *runtime.DockerRuntime) error {
	// Report real, observed usage so the control plane reconciles its
	// sellable pool against what is actually running on the host (including
	// pre-existing containers). Falls back to zeros if Docker isn't reachable.
	var usedCpu float64
	usedRamMb, usedStorageGb, instanceCount := 0, 0, 0
	if rt != nil {
		cs, err := rt.List()
		if err == nil {
			for _, c := range cs {
				usedCpu += c.CPULimit
				usedRamMb += c.RAMMb
				usedStorageGb += c.StorageGb
			}
			instanceCount = len(cs)
		}
	}
	body, _ := json.Marshal(map[string]any{
		"cpuPct":         0,
		"ramUsedMb":      usedRamMb,
		"diskUsedGb":     usedStorageGb,
		"instanceCount":  instanceCount,
		"usedCpu":        usedCpu,
		"usedRamMb":      usedRamMb,
		"usedStorageGb":  usedStorageGb,
	})
	resp, err := signed(client, cfg, http.MethodPost, "/internal/nodes/"+id+"/heartbeat", body)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		return fmt.Errorf("status %s", resp.Status)
	}
	return nil
}

func signed(client *http.Client, cfg config.Config, method, path string, body []byte) (*http.Response, error) {
	req, err := http.NewRequest(method, cfg.ControlPlaneURL+path, bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	ts := strconv.FormatInt(time.Now().Unix(), 10)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Timestamp", ts)
	req.Header.Set("X-Signature", auth.Sign(cfg.HMACSecret, ts, method, path, string(body)))
	return client.Do(req)
}
