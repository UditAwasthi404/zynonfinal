import type * as AblyTypes from "ably";
import { io, type Socket } from "socket.io-client";
import { api, ApiError } from "./api";
import { getApiOrigin } from "./api-base";
import { tokenStorage } from "./storage";

/**
 * Realtime transport.
 *
 * - Ably (default when the backend exposes GET /api/realtime/token): the client
 *   subscribes to its own `user:<id>` channel; anything the client "emits" goes
 *   over REST. Works on Vercel Functions, which can't hold Socket.IO sessions.
 * - Socket.IO fallback: used when the backend answers 503/404 on the token
 *   endpoint (no ABLY_API_KEY, e.g. local `nest start`), or when
 *   NEXT_PUBLIC_REALTIME_PROVIDER=socket.
 *
 * Public API (getRealtimeSocket / onRealtime / syncRealtimeAuth / …) is kept
 * so hooks don't need to know which transport is active.
 */

type Handler = (...args: unknown[]) => void;
// Ack payload shape is event-specific (mirrors socket.io-client typing).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Ack = (err: Error | null, res?: any) => void;
type Mode = "unknown" | "ably" | "socket";

export type RealtimeHandle = {
  readonly transport: "ably" | "socket" | "pending";
  readonly connected: boolean;
  connect(): void;
  disconnect(): void;
  on(event: string, handler: Handler): void;
  off(event: string, handler: Handler): void;
  emit(event: string, payload?: unknown, ack?: Ack): void;
  timeout(ms: number): { emit(event: string, payload: unknown, ack: Ack): void };
};

const bus = new Map<string, Set<Handler>>();

let mode: Mode = "unknown";
let socket: Socket | null = null;
let ably: AblyTypes.Realtime | null = null;
let ablyChannel: AblyTypes.RealtimeChannel | null = null;
let ablyUserId: string | null = null;
let initPromise: Promise<void> | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let retryDelay = 2000;
/** Bumped on teardown so late async init results are discarded. */
let generation = 0;

function readAccessToken() {
  return tokenStorage.getAccess();
}

function forcedSocket() {
  return process.env.NEXT_PUBLIC_REALTIME_PROVIDER?.trim() === "socket";
}

function dispatch(event: string, ...args: unknown[]) {
  const handlers = bus.get(event);
  if (!handlers) return;
  for (const handler of [...handlers]) {
    try {
      handler(...args);
    } catch (err) {
      if (process.env.NODE_ENV === "development") {
        console.error(`[realtime] handler for ${event} threw`, err);
      }
    }
  }
}

// ── Socket.IO fallback ──────────────────────────────────────────────────────

function attachBus(s: Socket) {
  for (const [event, handlers] of bus) {
    for (const handler of handlers) {
      s.on(event, handler);
    }
  }
}

function ensureSocket(): Socket {
  if (!socket) {
    socket = io(`${getApiOrigin()}/ws`, {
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

function teardownSocket() {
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

// ── Ably ────────────────────────────────────────────────────────────────────

function isAblyConnected() {
  return ably?.connection.state === "connected";
}

function teardownAbly() {
  if (ablyChannel) {
    ablyChannel.unsubscribe();
    ablyChannel = null;
  }
  if (ably) {
    const wasConnected = isAblyConnected();
    ably.connection.off();
    try {
      ably.close();
    } catch {
      /* ignore */
    }
    ably = null;
    if (wasConnected) dispatch("disconnect", "io client disconnect");
  }
  ablyUserId = null;
}

/**
 * Resolve once the page has loaded and the main thread is idle (capped at
 * 6 s), so the ~55 KB realtime client never competes with first paint.
 */
function afterFirstPaint(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    const cap = window.setTimeout(finish, 6000);
    const idle = () => {
      const ric = window.requestIdleCallback;
      const go = () => {
        window.clearTimeout(cap);
        finish();
      };
      if (ric) ric(go, { timeout: 2000 });
      else window.setTimeout(go, 500);
    };
    if (document.readyState === "complete") idle();
    else window.addEventListener("load", idle, { once: true });
  });
}

async function startAbly(first: AblyTypes.TokenRequest, gen: number) {
  await afterFirstPaint();
  if (gen !== generation) return;
  const Ably = await import("ably");
  if (gen !== generation) return;

  let prefetched: AblyTypes.TokenRequest | null = first;
  const userId = first.clientId;
  if (!userId) throw new Error("Realtime token missing clientId");

  const client = new Ably.Realtime({
    clientId: userId,
    autoConnect: true,
    echoMessages: false,
    authCallback: (_params, callback) => {
      if (prefetched) {
        const tr = prefetched;
        prefetched = null;
        callback(null, tr);
        return;
      }
      api
        .realtimeToken()
        .then((tr) => callback(null, tr))
        .catch((err: unknown) =>
          callback(err instanceof Error ? err.message : "auth failed", null),
        );
    },
  });

  ably = client;
  ablyUserId = userId;
  mode = "ably";

  client.connection.on((change) => {
    if (change.current === "connected") {
      dispatch("connect");
    } else if (
      change.previous === "connected" &&
      (change.current === "disconnected" ||
        change.current === "suspended" ||
        change.current === "failed" ||
        change.current === "closed")
    ) {
      dispatch("disconnect", change.reason?.message ?? change.current);
    }
  });

  const channel = client.channels.get(`user:${userId}`);
  ablyChannel = channel;
  void channel
    .subscribe((msg) => {
      if (!msg.name) return;
      dispatch(msg.name, msg.data);
    })
    .catch((err: unknown) => {
      if (process.env.NODE_ENV === "development") {
        console.warn("[realtime] Ably subscribe failed", err);
      }
    });
}

function scheduleRetry() {
  if (retryTimer) return;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    if (readAccessToken()) ensureTransport();
  }, retryDelay);
  retryDelay = Math.min(retryDelay * 2, 30_000);
}

/** Decide the transport once per session and start it. */
function ensureTransport() {
  if (typeof window === "undefined" || !readAccessToken()) return;

  if (mode === "socket") {
    ensureSocket();
    return;
  }
  if (mode === "ably") {
    if (ably && ably.connection.state !== "connected" && ably.connection.state !== "connecting") {
      ably.connect();
    }
    return;
  }
  if (forcedSocket()) {
    mode = "socket";
    ensureSocket();
    return;
  }
  if (initPromise) return;

  const gen = generation;
  initPromise = api
    .realtimeToken()
    .then((tr) => startAbly(tr, gen))
    .then(() => {
      retryDelay = 2000;
    })
    .catch((err: unknown) => {
      if (gen !== generation) return;
      if (
        err instanceof ApiError &&
        (err.status === 503 || err.status === 404)
      ) {
        // Backend has no Ably key (local dev) → classic Socket.IO.
        mode = "socket";
        ensureSocket();
        return;
      }
      if (process.env.NODE_ENV === "development") {
        console.warn("[realtime] token fetch failed", err);
      }
      scheduleRetry();
    })
    .finally(() => {
      if (gen === generation) initPromise = null;
    });
}

// ── REST-backed "emits" for Ably mode ───────────────────────────────────────

function restEmit(event: string, payload: unknown, ack?: Ack) {
  const body = (payload ?? {}) as Record<string, unknown>;
  const conversationId =
    typeof body.conversationId === "string" ? body.conversationId : null;
  let p: Promise<unknown>;
  switch (event) {
    case "call:signal":
      p =
        conversationId && typeof body.callId === "string"
          ? api.sendCallSignal(
              conversationId,
              body.callId,
              body.signal as Record<string, unknown>,
            )
          : Promise.reject(new Error("Invalid call:signal payload"));
      break;
    case "typing":
      p = conversationId
        ? api.sendTyping(conversationId, Boolean(body.typing))
        : Promise.reject(new Error("Invalid typing payload"));
      break;
    case "message:delivered":
      p = conversationId
        ? api.markDelivered(conversationId)
        : Promise.reject(new Error("Invalid payload"));
      break;
    case "presence:heartbeat":
      p = api.presenceHeartbeat();
      break;
    default:
      // e.g. message:send — callers fall back to their HTTP path on error.
      p = Promise.reject(new Error(`${event} is not available over Ably`));
  }
  p.then(
    (res) => ack?.(null, res),
    (err: unknown) => {
      if (ack) ack(err instanceof Error ? err : new Error(String(err)));
    },
  );
}

const handle: RealtimeHandle = {
  get transport() {
    return mode === "unknown" ? "pending" : mode;
  },
  get connected() {
    if (mode === "ably") return isAblyConnected();
    if (mode === "socket") return Boolean(socket?.connected);
    return false;
  },
  connect() {
    ensureTransport();
  },
  disconnect() {
    disconnectRealtimeSocket();
  },
  on(event, handler) {
    onRealtime(event, handler);
  },
  off(event, handler) {
    const set = bus.get(event);
    set?.delete(handler);
    socket?.off(event, handler);
    if (set && set.size === 0) bus.delete(event);
  },
  emit(event, payload, ack) {
    if (mode === "ably") {
      restEmit(event, payload, ack);
      return;
    }
    if (mode === "socket" && socket) {
      if (ack) socket.emit(event, payload, ack);
      else socket.emit(event, payload);
      return;
    }
    ack?.(new Error("Realtime not connected"));
  },
  timeout(ms) {
    return {
      emit(event, payload, ack) {
        if (mode === "socket" && socket) {
          socket.timeout(ms).emit(event, payload, ack);
          return;
        }
        handle.emit(event, payload, ack);
      },
    };
  },
};

// ── Public API ──────────────────────────────────────────────────────────────

/** Subscribe to a realtime event. Survives transport reconnect / recreation. */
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

/** Get the realtime handle, starting the transport if needed. */
export function getRealtimeSocket(): RealtimeHandle | null {
  if (typeof window === "undefined") return null;
  if (!readAccessToken()) return null;
  ensureTransport();
  return handle;
}

/** Send a WebRTC signal to the other call member(s). */
export function sendCallSignal(
  conversationId: string,
  callId: string,
  signal: Record<string, unknown>,
) {
  if (!readAccessToken()) return;
  if (mode === "socket" && socket?.connected) {
    socket.emit("call:signal", { conversationId, callId, signal });
    return;
  }
  // Ably mode, or still deciding: REST relay works either way.
  void api.sendCallSignal(conversationId, callId, signal).catch(() => undefined);
}

/**
 * Keep realtime in sync with the auth session.
 * - no token → tear down
 * - forceReconnect (login / token refresh) → new handshake; for Ably only
 *   re-subscribe when the signed-in user changed.
 */
export function syncRealtimeAuth(opts?: { forceReconnect?: boolean }) {
  if (!readAccessToken()) {
    disconnectRealtimeSocket();
    return;
  }
  if (opts?.forceReconnect && mode === "ably") {
    const gen = generation;
    void api
      .realtimeToken()
      .then((tr) => {
        if (gen !== generation) return;
        if (tr.clientId && tr.clientId === ablyUserId) {
          ensureTransport();
          return;
        }
        teardownAbly();
        generation += 1;
        mode = "unknown";
        return startAbly(tr, generation);
      })
      .catch(() => undefined);
    return;
  }
  const s = getRealtimeSocket();
  if (opts?.forceReconnect && s && mode === "socket" && socket) {
    socket.io.opts.reconnection = true;
    socket.disconnect();
    socket.connect();
  }
}

export function isRealtimeConnected() {
  return handle.connected;
}

export function disconnectRealtimeSocket() {
  generation += 1;
  initPromise = null;
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
  teardownAbly();
  teardownSocket();
  mode = "unknown";
}
