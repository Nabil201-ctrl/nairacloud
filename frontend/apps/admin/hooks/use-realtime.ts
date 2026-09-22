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
  nodeDbId?: string;
  nodeName?: string;
  step: string;
  cmd?: string;
  out?: string;
  code?: number;
  aiInput?: string;
  aiReason?: string;
  aiSource?: "groq" | "pattern";
  timestamp: string;
};

export function eventMatchesNode(
  event: ProbeProgressData,
  node: { id: string; ip?: string | null },
): boolean {
  if (event.nodeDbId && event.nodeDbId === node.id) return true;
  if (node.ip && event.nodeId === node.ip) return true;
  return event.nodeId === node.id;
}

export function useRealtime() {
  const socketRef = useRef<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [probeProgress, setProbeProgress] = useState<ProbeProgressData[]>([]);
  const [error, setError] = useState<string | null>(null);

  const connect = useCallback(() => {
    if (socketRef.current?.connected) return;

    // nc_access is httpOnly, so JavaScript often cannot read it. The socket
    // still authenticates: the browser sends the cookie to the API host.
    const token = document.cookie
      .split("; ")
      .find((c) => c.startsWith("nc_access="))
      ?.split("=")[1];

    const wsUrl = process.env.NEXT_PUBLIC_WS_URL || "";
    const socket = io(`${wsUrl}/ws`, {
      ...(token ? { auth: { token } } : {}),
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

    socket.on("node.probe.progress", (data: ProbeProgressData) => {
      setProbeProgress((prev) => {
        const next = [...prev, data];
        return next.length > 300 ? next.slice(-300) : next;
      });
    });

    socket.on("error", (err: { message?: string } | string) => {
      setError(typeof err === "string" ? err : err?.message || "WebSocket error");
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
