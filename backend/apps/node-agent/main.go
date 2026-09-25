package main

import (
	"crypto/tls"
	"log"
	"net/http"
	"os"
	"time"

	"github.com/nairacloud/node-agent/internal/config"
	"github.com/nairacloud/node-agent/internal/heartbeat"
	"github.com/nairacloud/node-agent/internal/runtime"
	"github.com/nairacloud/node-agent/internal/server"
)

func main() {
	cfg := config.Load()
	rt := runtime.New(cfg)
	rt.EnforceSmtpPolicy()
	srv := server.New(cfg, rt)

	go heartbeat.Loop(cfg, cfg.NodeID, rt)

	httpServer := &http.Server{
		Addr:              cfg.ListenAddr,
		Handler:           srv.Handler(),
		ReadHeaderTimeout: 10 * time.Second,
	}

	cert := os.Getenv("AGENT_TLS_CERT")
	key := os.Getenv("AGENT_TLS_KEY")
	if cert != "" && key != "" {
		httpServer.TLSConfig = &tls.Config{MinVersion: tls.VersionTLS12}
		log.Printf("node-agent mTLS listen %s name=%s", cfg.ListenAddr, cfg.NodeName)
		log.Fatal(httpServer.ListenAndServeTLS(cert, key))
	}
	log.Printf("node-agent listen %s name=%s (HMAC, set AGENT_TLS_* for mTLS)", cfg.ListenAddr, cfg.NodeName)
	log.Fatal(httpServer.ListenAndServe())
}
