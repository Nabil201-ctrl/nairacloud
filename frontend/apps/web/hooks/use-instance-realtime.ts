"use client";

import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";

/** Invoked when the control plane reports a lifecycle change for an instance. */
export type InstanceStatusHandler = (instanceId: string, status: string) => void;

/** Invoked when the provisioning pipeline reports a progress step. */
export type InstanceProgressHandler = (instanceId: string, step: string) => void;

/** Connection state machine for the realtime socket. */
export type RealtimeState =
  | "connecting" // initial connection attempt
  | "connected" // socket is live
  | "reconnecting" // dropped, retrying with backoff
  | "disconnected"; // gave up, polling fallback active

type StatusChangedPayload = { instanceId?: string; status?: string };
type ProgressPayload = { instanceId?: string; step?: string };

/** Max reconnection attempts before falling back to polling permanently. */
const MAX_RECONNECT_ATTEMPTS = 5;
/** Base delay for exponential backoff (ms). */
const BACKOFF_BASE_MS = 1_000;
/** Max delay for exponential backoff (ms). */
const BACKOFF_MAX_MS = 30_000;
/** Retry cadence once the fast reconnect attempts are exhausted (ms). */
const SLOW_RETRY_MS = 60_000;
/** Interval for heartbeat liveness checks (ms). */
const HEARTBEAT_INTERVAL_MS = 30_000;
/** Timeout for heartbeat response (ms). */
const HEARTBEAT_TIMEOUT_MS = 10_000;
/** Window for throttling event delivery (ms). */
const THROTTLE_WINDOW_MS = 100;

/**
 * Shared socket singleton — one connection per page, regardless of how many
 * components call this hook. Prevents socket exhaustion under multiple
 * concurrent realtime consumers.
 */
let sharedSocket: Socket | null = null;
let sharedSocketRefs = 0;

function getSharedSocket(): Socket {
  if (sharedSocket) return sharedSocket;
  const wsBase = process.env.NEXT_PUBLIC_WS_URL ?? "";
  sharedSocket = io(`${wsBase}/ws`, {
    withCredentials: true,
    transports: ["websocket", "polling"],
    reconnection: false, // we manage reconnection ourselves
  });
  return sharedSocket;
}

function releaseSharedSocket(): void {
  sharedSocketRefs -= 1;
  if (sharedSocketRefs <= 0) {
    sharedSocket?.disconnect();
    sharedSocket = null;
    sharedSocketRefs = 0;
  }
}

/** Exponential backoff with jitter to prevent thundering herd. */
function backoffDelay(attempt: number): number {
  const exponential = Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * 2 ** attempt);
  const jitter = Math.random() * exponential * 0.3;
  return Math.min(BACKOFF_MAX_MS, exponential + jitter);
}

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
 *
 * Scalability features:
 * - Shared singleton socket (one connection per page)
 * - Exponential backoff with jitter on reconnect
 * - Max reconnection attempts before permanent polling fallback
 * - Event deduplication (socket replay + polling can double-deliver)
 * - Throttled event delivery (batch rapid events into one handler call)
 * - Heartbeat liveness detection (catches silent socket death)
 */
export function useInstanceRealtime(
  onStatus: InstanceStatusHandler,
  onProgress: InstanceProgressHandler,
): RealtimeState {
  const [state, setState] = useState<RealtimeState>("connecting");
  const onStatusRef = useRef(onStatus);
  const onProgressRef = useRef(onProgress);
  useEffect(() => {
    onStatusRef.current = onStatus;
    onProgressRef.current = onProgress;
  }, [onStatus, onProgress]);

  useEffect(() => {
    sharedSocketRefs += 1;
    const socket = getSharedSocket();

    let reconnectAttempt = 0;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
    let heartbeatTimeout: ReturnType<typeof setTimeout> | null = null;
    let throttledStatus: { instanceId: string; status: string } | null = null;
    let throttledProgress: { instanceId: string; step: string } | null = null;
    let throttleTimer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;

    /** Deduplicate: track last event key to skip replays. */
    const lastEventKey = new Map<string, number>();

    function dedupe(key: string): boolean {
      const now = Date.now();
      const last = lastEventKey.get(key) ?? 0;
      if (now - last < 1_000) return false; // duplicate within 1s window
      lastEventKey.set(key, now);
      // Keep the map bounded — evict entries older than 10s.
      if (lastEventKey.size > 100) {
        for (const [k, ts] of lastEventKey) {
          if (now - ts > 10_000) lastEventKey.delete(k);
        }
      }
      return true;
    }

    /** Flush throttled events as a single batch. */
    function flushThrottled() {
      if (throttledStatus) {
        onStatusRef.current(throttledStatus.instanceId, throttledStatus.status);
        throttledStatus = null;
      }
      if (throttledProgress) {
        onProgressRef.current(throttledProgress.instanceId, throttledProgress.step);
        throttledProgress = null;
      }
    }

    function scheduleFlush() {
      if (throttleTimer) return;
      throttleTimer = setTimeout(() => {
        throttleTimer = null;
        flushThrottled();
      }, THROTTLE_WINDOW_MS);
    }

    function handleStatus(payload: StatusChangedPayload) {
      const instanceId = typeof payload?.instanceId === "string" ? payload.instanceId : "";
      const status = typeof payload?.status === "string" ? payload.status : "";
      if (!instanceId || !status) return;
      if (!dedupe(`status:${instanceId}:${status}`)) return;
      throttledStatus = { instanceId, status };
      scheduleFlush();
    }

    function handleProgress(payload: ProgressPayload) {
      const instanceId = typeof payload?.instanceId === "string" ? payload.instanceId : "";
      const step = typeof payload?.step === "string" ? payload.step : "";
      if (!instanceId || !step) return;
      if (!dedupe(`progress:${instanceId}:${step}`)) return;
      throttledProgress = { instanceId, step };
      scheduleFlush();
    }

    function startHeartbeat() {
      stopHeartbeat();
      heartbeatTimer = setInterval(() => {
        if (!socket.connected) return;
        // If the socket is connected but silent, the connection is dead.
        // Socket.IO's built-in ping/pong handles transport-level liveness;
        // this is an application-level check for "connected but not receiving".
        heartbeatTimeout = setTimeout(() => {
          if (!disposed) {
            setState("reconnecting");
            socket.disconnect();
            scheduleReconnect();
          }
        }, HEARTBEAT_TIMEOUT_MS);
        // Emit a lightweight ping; the server should pong via the same room.
        socket.emit("ping");
      }, HEARTBEAT_INTERVAL_MS);
    }

    function stopHeartbeat() {
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      if (heartbeatTimeout) clearTimeout(heartbeatTimeout);
      heartbeatTimer = null;
      heartbeatTimeout = null;
    }

    function scheduleReconnect() {
      if (disposed) return;
      if (reconnectAttempt >= MAX_RECONNECT_ATTEMPTS) {
        // Fast attempts are exhausted: drop to the polling fallback but keep
        // probing slowly. Giving up for good here is what made the live feed
        // look "logged out" for the rest of a page visit after one auth blip.
        setState("disconnected");
        reconnectTimer = setTimeout(() => {
          if (disposed) return;
          reconnectAttempt = 0;
          socket.connect();
        }, SLOW_RETRY_MS);
        return;
      }
      setState("reconnecting");
      const delay = backoffDelay(reconnectAttempt);
      reconnectAttempt += 1;
      reconnectTimer = setTimeout(() => {
        if (disposed) return;
        socket.connect();
      }, delay);
    }

    function onConnect() {
      reconnectAttempt = 0;
      setState("connected");
      startHeartbeat();
    }

    function onDisconnect() {
      stopHeartbeat();
      setState("reconnecting");
      scheduleReconnect();
    }

    function onConnectError() {
      stopHeartbeat();
      setState("reconnecting");
      scheduleReconnect();
    }

    /** Reply to our own application-level heartbeat (see startHeartbeat). */
    function onPong() {
      if (heartbeatTimeout) clearTimeout(heartbeatTimeout);
    }

    // Register listeners once.
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("connect_error", onConnectError);
    socket.on("instance.status.changed", handleStatus);
    socket.on("instance.provisioning.progress", handleProgress);
    socket.on("pong", onPong);

    // If the socket is already connected (shared from another component), sync state.
    if (socket.connected) {
      onConnect();
    }

    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (throttleTimer) clearTimeout(throttleTimer);
      stopHeartbeat();
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("connect_error", onConnectError);
      socket.off("instance.status.changed", handleStatus);
      socket.off("instance.provisioning.progress", handleProgress);
      socket.off("pong", onPong);
      releaseSharedSocket();
    };
  }, []);

  return state;
}
