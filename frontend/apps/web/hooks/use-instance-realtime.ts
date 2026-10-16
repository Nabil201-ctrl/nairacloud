"use client";

import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";

/** Invoked when the control plane reports a lifecycle change for an instance. */
export type InstanceStatusHandler = (instanceId: string, status: string) => void;

/** Invoked when the provisioning pipeline reports a progress step. */
export type InstanceProgressHandler = (instanceId: string, step: string) => void;

type StatusChangedPayload = { instanceId?: string; status?: string };
type ProgressPayload = { instanceId?: string; step?: string };

/**
 * Live lifecycle feed for the instance page.
 *
 * The control plane broadcasts `instance.status.changed` and
 * `instance.provisioning.progress` on the `/ws` gateway (SOURCE_OF_TRUTH §6).
 * Both are addressed to the signed-in user's room, so one connection receives
 * every event for this browser; the handlers are kept in refs, so the socket
 * is created exactly once per page visit and never reconnects because the
 * page re-renders.
 *
 * While the socket is down the caller falls back to polling (5s), as the spec
 * prescribes.
 */
export function useInstanceRealtime(
  onStatus: InstanceStatusHandler,
  onProgress: InstanceProgressHandler,
): boolean {
  const [connected, setConnected] = useState(false);
  const onStatusRef = useRef(onStatus);
  const onProgressRef = useRef(onProgress);
  useEffect(() => {
    onStatusRef.current = onStatus;
    onProgressRef.current = onProgress;
  }, [onStatus, onProgress]);

  useEffect(() => {
    const wsBase = process.env.NEXT_PUBLIC_WS_URL ?? "";
    const socket = io(`${wsBase}/ws`, {
      withCredentials: true,
      transports: ["websocket", "polling"],
    });
    socket.on("connect", () => setConnected(true));
    socket.on("disconnect", () => setConnected(false));
    socket.on("connect_error", () => setConnected(false));
    socket.on("instance.status.changed", (payload: StatusChangedPayload) => {
      const instanceId = typeof payload?.instanceId === "string" ? payload.instanceId : "";
      const status = typeof payload?.status === "string" ? payload.status : "";
      if (!instanceId || !status) return;
      onStatusRef.current(instanceId, status);
    });
    socket.on("instance.provisioning.progress", (payload: ProgressPayload) => {
      const instanceId = typeof payload?.instanceId === "string" ? payload.instanceId : "";
      const step = typeof payload?.step === "string" ? payload.step : "";
      if (!instanceId || !step) return;
      onProgressRef.current(instanceId, step);
    });
    return () => {
      socket.disconnect();
      setConnected(false);
    };
  }, []);

  return connected;
}
