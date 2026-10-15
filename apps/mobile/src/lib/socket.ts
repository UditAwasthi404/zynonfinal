import { io, type Socket } from "socket.io-client";
import { API_URL } from "./config";
import { tokenStorage } from "./storage";

function wsBaseUrl() {
  return API_URL.replace(/\/api\/?$/, "");
}

let socket: Socket | null = null;
let connecting: Promise<Socket | null> | null = null;

type Handler = (...args: unknown[]) => void;
const bus = new Map<string, Set<Handler>>();

function attachBus(s: Socket) {
  for (const [event, handlers] of bus) {
    for (const handler of handlers) {
      s.on(event, handler);
    }
  }
}

/** Subscribe to a realtime event. Survives socket reconnect. */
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

export async function getRealtimeSocket(): Promise<Socket | null> {
  const token = await tokenStorage.getAccess();
  if (!token) return null;

  if (socket) {
    if (!socket.connected) {
      socket.io.opts.reconnection = true;
      socket.connect();
    }
    return socket;
  }

  if (connecting) return connecting;

  connecting = (async () => {
    socket = io(`${wsBaseUrl()}/ws`, {
      auth: async (cb) => {
        const t = await tokenStorage.getAccess();
        cb(t ? { token: t } : {});
      },
      path: "/socket.io",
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

    return socket;
  })().finally(() => {
    connecting = null;
  });

  return connecting;
}

export async function syncRealtimeAuth(opts?: { forceReconnect?: boolean }) {
  const token = await tokenStorage.getAccess();
  if (!token) {
    disconnectRealtimeSocket();
    return;
  }
  const s = await getRealtimeSocket();
  if (opts?.forceReconnect && s) {
    s.io.opts.reconnection = true;
    s.disconnect();
    s.connect();
  }
}

export function disconnectRealtimeSocket() {
  if (!socket) return;
  for (const [event, handlers] of bus) {
    for (const handler of handlers) {
      socket.off(event, handler);
    }
  }
  socket.removeAllListeners("auth:error");
  socket.disconnect();
  socket = null;
}
