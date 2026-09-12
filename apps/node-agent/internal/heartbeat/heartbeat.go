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
)

func Loop(cfg config.Config, nodeID string) {
	client := &http.Client{Timeout: 10 * time.Second}
	for {
		if nodeID == "" {
			id, err := register(client, cfg)
			if err != nil {
				log.Printf("register: %v", err)
				time.Sleep(cfg.HeartbeatEvery)
				continue
			}
			nodeID = id
			log.Printf("registered as %s", nodeID)
		}
		if err := beat(client, cfg, nodeID); err != nil {
			log.Printf("heartbeat: %v", err)
		}
		time.Sleep(cfg.HeartbeatEvery)
	}
}

func register(client *http.Client, cfg config.Config) (string, error) {
	body, _ := json.Marshal(map[string]any{
		"name": cfg.NodeName, "provider": cfg.Provider, "region": cfg.Region,
		"hostname": cfg.NodeName, "agentVersion": cfg.AgentVersion,
		"totalCpu": cfg.TotalCPU, "totalRamMb": cfg.TotalRAMMb, "totalStorageGb": cfg.TotalStorageGb,
		"reservedCpu": cfg.ReservedCPU, "reservedRamMb": cfg.ReservedRAMMb, "reservedStorageGb": cfg.ReservedStorageGb,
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

func beat(client *http.Client, cfg config.Config, id string) error {
	body, _ := json.Marshal(map[string]any{"cpuPct": 0, "ramUsedMb": 0, "diskUsedGb": 0, "instanceCount": 0})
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
