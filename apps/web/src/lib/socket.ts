import { io, type Socket } from "socket.io-client";
import { tokenStorage } from "./storage";

import { getApiOrigin } from "./api-base";

function wsBaseUrl() {
  return getApiOrigin();
}

let socket: Socket | null = null;

type Handler = (...args: unknown[]) => void;
const bus = new Map<string, Set<Handler>>();

function readAccessToken() {
  return tokenStorage.getAccess();
}

function attachBus(s: Socket) {
  for (const [event, handlers] of bus) {
    for (const handler of handlers) {
      s.on(event, handler);
    }
  }
}

/** Subscribe to a realtime event. Survives socket reconnect / recreation. */
export function onRealtime(event: string, handler: Handler) {
  let set = bus.get(event);
  if (!set) {
    set = new Set();
    bus.set(event, set);
  }
  set.add(handler);
  socket?.on(event, handler);
  return () => {
    set!.delete(handler);
    socket?.off(event, handler);
    if (set!.size === 0) bus.delete(event);
  };
}

/** Create or reuse the /ws socket. Auth token is read on every (re)connect. */
export function getRealtimeSocket(): Socket | null {
  if (typeof window === "undefined") return null;
  if (!readAccessToken()) return null;

  if (!socket) {
    socket = io(`${wsBaseUrl()}/ws`, {
      auth: (cb) => {
        const token = readAccessToken();
        cb(token ? { token } : {});
      },
      path: "/socket.io",
      withCredentials: true,
      transports: ["polling", "websocket"],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 500,
      reconnectionDelayMax: 5000,
      timeout: 10000,
    });

    attachBus(socket);

    socket.on("auth:error", () => {
      if (!socket) return;
      socket.io.opts.reconnection = false;
      socket.disconnect();
    });

    socket.on("connect_error", (err) => {
      if (process.env.NODE_ENV === "development") {
        console.warn("[realtime] connect_error:", err.message);
      }
    });
  } else if (!socket.connected) {
    socket.io.opts.reconnection = true;
    socket.connect();
  }

  return socket;
}

/**
 * Keep the socket in sync with the auth session.
 * - no token → tear down
 * - forceReconnect (login / token refresh) → new handshake + room join
 */
export function syncRealtimeAuth(opts?: { forceReconnect?: boolean }) {
  if (!readAccessToken()) {
    disconnectRealtimeSocket();
    return;
  }
  const s = getRealtimeSocket();
  if (opts?.forceReconnect && s) {
    s.io.opts.reconnection = true;
    s.disconnect();
    s.connect();
  }
}

export function isRealtimeConnected() {
  return Boolean(socket?.connected);
}

export function disconnectRealtimeSocket() {
  if (!socket) return;
  // Detach bus handlers from this instance, but keep bus entries for the next socket
  for (const [event, handlers] of bus) {
    for (const handler of handlers) {
      socket.off(event, handler);
    }
  }
  socket.removeAllListeners("auth:error");
  socket.removeAllListeners("connect_error");
  socket.disconnect();
  socket = null;
}
