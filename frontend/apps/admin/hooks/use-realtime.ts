"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { io, Socket } from "socket.io-client";

export type RealtimeEvent = {
  event: string;
  data: unknown;
  room?: string;
};

export type ProbeProgressData = {
  nodeId: string;
  step: string;
  cmd?: string;
  out?: string;
  code?: number;
  timestamp: string;
};

export function useRealtime() {
  const socketRef = useRef<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [probeProgress, setProbeProgress] = useState<ProbeProgressData[]>([]);
  const [error, setError] = useState<string | null>(null);

  const connect = useCallback(() => {
    if (socketRef.current?.connected) return;

    const token = document.cookie
      .split("; ")
      .find((c) => c.startsWith("nc_access="))
      ?.split("=")[1];

    if (!token) {
      setError("No auth token found");
      return;
    }

    const wsUrl = process.env.NEXT_PUBLIC_WS_URL || "";
    const socket = io(`${wsUrl}/ws`, {
      auth: { token },
      transports: ["websocket", "polling"],
      withCredentials: true,
    });

    socket.on("connect", () => {
      setIsConnected(true);
      setError(null);
    });

    socket.on("disconnect", () => {
      setIsConnected(false);
    });

    socket.on("connect_error", (err) => {
      setError(err.message);
      setIsConnected(false);
    });

    socket.on("node.probe.progress", (data: any) => {
      setProbeProgress((prev) => [...prev, data]);
    });

    socket.on("error", (err: any) => {
      setError(err.message || "WebSocket error");
    });

    socketRef.current = socket;
  }, []);

  const disconnect = useCallback(() => {
    socketRef.current?.disconnect();
    socketRef.current = null;
    setIsConnected(false);
  }, []);

  const clearProbeProgress = useCallback(() => {
    setProbeProgress([]);
  }, []);

  useEffect(() => {
    connect();
    return () => disconnect();
  }, [connect, disconnect]);

  return {
    isConnected,
    probeProgress,
    error,
    connect,
    disconnect,
    clearProbeProgress,
  };
}
