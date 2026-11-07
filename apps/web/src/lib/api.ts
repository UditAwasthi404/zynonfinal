import type { TokenRequest } from "ably";
import { getApiBaseUrl } from "./api-base";
import { getDevicePayload } from "./device";
import { syncRealtimeAuth } from "./socket";
import { tokenStorage } from "./storage";
import type {
  StoryPollResult,
  AuthResponse,
  AuthTokens,
  ChatMessage,
  ChatUser,
  CloseFriendList,
  CommentItem,
  ConversationThread,
  FeedMode,
  FeedPage,
  FollowRequestItem,
  GifItem,
  InboxThread,
  InstantAudience,
  InstantItem,
  ListedUser,
  LoginResult,
  MessageType,
  MusicSearchItem,
  NotificationsPage,
  PostDraft,
  PostItem,
  PostPoll,
  UsageSummary,
  AudioPage,
  CommunityNotesList,
  CommunityNoteStatus,
  InsightsOverview,
  MapCity,
  MapFriend,
  MapPresenceView,
  CollectionCover,
  Community,
  CommunityPost,
  ChannelSummary,
  ChannelCard,
  ChannelDetail,
  DmStreak,
  CollabInvite,
  PostLikersPage,
  ProfileListUser,
  PublicProfile,
  SafeUser,
  SaveCollection,
  SessionDeviceView,
  StoryHighlight,
  StoryItem,
  AddYoursChain,
  StoryPeoplePage,
  StorySticker,
  StoryTrayGroup,
  UserSettings,
} from "./types";

/** Resolve per call so Vercel `BACKEND_URL` is read at runtime, not build time. */
function apiUrl() {
  return getApiBaseUrl();
}

const TECHNICAL_MSG =
  /(failed to (fetch|execute)|networkerror|typeerror|referenceerror|syntaxerror|cannot read|undefined is not|is not a function|prisma|econn|etimedout|socket hang up|internal server error|unexpected token|\bat \S+:\d+|stack|sql|cloudinary|deezer|itunes|load failed|aborterror|\{|\})/i;

/** Friendly copy for an HTTP status when the server message isn't usable. */
function friendlyForStatus(status: number): string {
  if (status === 0) return "You seem to be offline. Check your connection and try again.";
  if (status === 401) return "Your session expired. Please log in again.";
  if (status === 403) return "You don't have permission to do that.";
  if (status === 404) return "We couldn't find that. It may have been removed.";
  if (status === 408 || status === 504) return "That took too long. Please try again.";
  if (status === 413) return "That file is too large.";
  if (status === 429) return "You're doing that too often. Wait a moment and try again.";
  return "Something went wrong on our side. Please try again.";
}

/** True when a message is safe and meaningful to show to a user. */
export function isUserFacingMessage(message: unknown): message is string {
  return (
    typeof message === "string" &&
    message.trim().length > 0 &&
    message.length <= 160 &&
    !TECHNICAL_MSG.test(message)
  );
}

export class ApiError extends Error {
  status: number;
  details: unknown;
  /** Original (possibly technical) message — for logs only, never UI. */
  rawMessage: string;

  constructor(message: string, status: number, details?: unknown) {
    const safe =
      status < 500 && status !== 0 && isUserFacingMessage(message)
        ? message
        : friendlyForStatus(status);
    super(safe);
    this.status = status;
    this.details = details;
    this.rawMessage = message;
    if (safe !== message && typeof console !== "undefined") {
      console.warn(`[api] ${status}:`, message);
    }
  }
}

type RequestOptions = {
  method?: string;
  body?: unknown;
  auth?: boolean;
  retry?: boolean;
  /** Client idempotency key — server should dedupe on this */
  idempotencyKey?: string;
  /** Optional ETag for conditional GET */
  ifNoneMatch?: string;
};

async function parseError(res: Response): Promise<ApiError> {
  let message = res.statusText || "Request failed";
  let details: unknown;
  try {
    const data = (await res.json()) as {
      message?: string | string[];
      error?: string;
    };
    details = data;
    if (Array.isArray(data.message)) message = data.message.join(", ");
    else if (typeof data.message === "string") message = data.message;
    else if (data.error) message = data.error;
  } catch {
    // ignore
  }
  return new ApiError(message, res.status, details);
}

let refreshPromise: Promise<boolean> | null = null;

async function refreshTokens(): Promise<boolean> {
  const refreshToken = tokenStorage.getRefresh();
  if (!refreshToken) return false;

  const res = await fetch(`${apiUrl()}/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      refreshToken,
      device: getDevicePayload(),
    }),
  });

  if (!res.ok) {
    // Only a rejected refresh token ends the session; a 5xx/edge blip is
    // surfaced as a temporary error so callers don't sign the user out.
    if (res.status === 400 || res.status === 401 || res.status === 403) {
      tokenStorage.clear();
      return false;
    }
    throw new ApiError("Session refresh is temporarily unavailable", res.status);
  }

  const data = (await res.json()) as AuthTokens;
  tokenStorage.set(data);
  // Re-handshake so the server re-joins user rooms with the new JWT
  syncRealtimeAuth({ forceReconnect: true });
  return true;
}

/**
 * Requests that are safe to replay transparently: reads, idempotent toggles
 * (like/save/follow/pin/react) and message sends that carry a clientId (the
 * server returns the stored message on a duplicate clientId).
 */
const IDEMPOTENT_TOGGLE = /\/(like|save|follow|pin|react|vote)$/;
function isRetrySafe(method: string, path: string, body: unknown) {
  if (method === "GET" || method === "HEAD") return true;
  const bare = path.split("?")[0];
  if ((method === "POST" || method === "DELETE") && IDEMPOTENT_TOGGLE.test(bare)) return true;
  if (method === "POST" && /^\/messages\/[^/]+$/.test(bare)) {
    return Boolean(body && typeof body === "object" && (body as { clientId?: unknown }).clientId);
  }
  return false;
}

const TRANSIENT = new Set([408, 429, 502, 503, 504]);

/**
 * Optimistic UI's safety net: retry transient failures (network drop,
 * 429/5xx gateway errors) a couple of times with jittered backoff before
 * surfacing an error, so a flaky connection doesn't roll back a like or a
 * send. Offline requests are left to the offline mutation queue.
 */
async function fetchWithSilentRetry(url: string, init: RequestInit, retries: number) {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, init);
      if (attempt < retries && TRANSIENT.has(res.status)) {
        const ra = Number(res.headers.get("retry-after"));
        await sleep(Number.isFinite(ra) && ra > 0 ? Math.min(ra * 1000, 4000) : backoff(attempt));
        continue;
      }
      return res;
    } catch (err) {
      const offline = typeof navigator !== "undefined" && navigator.onLine === false;
      if (attempt >= retries || offline || !(err instanceof TypeError)) throw err;
      await sleep(backoff(attempt));
    }
  }
}
const backoff = (n: number) => 350 * 2 ** n + Math.random() * 200;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  if (options.auth !== false) {
    const access = tokenStorage.getAccess();
    if (access) headers.Authorization = `Bearer ${access}`;
  }
  if (options.idempotencyKey) {
    headers["X-Idempotency-Key"] = options.idempotencyKey;
  }
  if (options.ifNoneMatch) {
    headers["If-None-Match"] = options.ifNoneMatch;
  }

  const method = options.method ?? "GET";
  const res = await fetchWithSilentRetry(
    `${apiUrl()}${path}`,
    {
      method,
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
    },
    isRetrySafe(method, path, options.body) ? 2 : 0,
  );

  if (res.status === 304) {
    return undefined as T;
  }

  if (res.status === 401 && options.auth !== false && options.retry !== false) {
    refreshPromise ??= refreshTokens().finally(() => {
      refreshPromise = null;
    });
    const ok = await refreshPromise;
    if (ok) {
      return request<T>(path, { ...options, retry: false });
    }
  }

  if (!res.ok) throw await parseError(res);
  if (res.status === 204) return undefined as T;
  // Nest serialises a `null` return as an empty 200 body.
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

async function requestForm<T>(
  path: string,
  file: File,
  fieldName = "file",
  retry = true,
): Promise<T> {
  const headers: Record<string, string> = {};
  const access = tokenStorage.getAccess();
  if (access) headers.Authorization = `Bearer ${access}`;

  const body = new FormData();
  body.append(fieldName, file);

  const res = await fetch(`${apiUrl()}${path}`, {
    method: "POST",
    headers,
    body,
  });

  if (res.status === 401 && retry) {
    refreshPromise ??= refreshTokens().finally(() => {
      refreshPromise = null;
    });
    const ok = await refreshPromise;
    if (ok) return requestForm<T>(path, file, fieldName, false);
  }

  if (!res.ok) throw await parseError(res);
  return (await res.json()) as T;
}

type CloudinaryPurpose = "posts" | "stories" | "avatars" | "messages";

type CloudinarySignResponse =
  | {
      provider: "cloudinary";
      cloudName: string;
      apiKey: string;
      timestamp: number;
      signature: string;
      folder: string;
      uploadUrl: string;
    }
  | { provider: "server" };

type DirectUploadResult = {
  url: string;
  mediaType: "IMAGE" | "VIDEO";
};

async function signCloudinaryUpload(purpose: CloudinaryPurpose) {
  return request<CloudinarySignResponse>("/media/cloudinary/sign", {
    method: "POST",
    body: { purpose },
  });
}

/** Upload file straight to Cloudinary using a backend-issued signature. */
async function uploadToCloudinary(
  file: File,
  sign: Extract<CloudinarySignResponse, { provider: "cloudinary" }>,
): Promise<DirectUploadResult> {
  const form = new FormData();
  form.append("file", file);
  form.append("api_key", sign.apiKey);
  form.append("timestamp", String(sign.timestamp));
  form.append("signature", sign.signature);
  form.append("folder", sign.folder);

  const res = await fetch(sign.uploadUrl, { method: "POST", body: form });
  if (!res.ok) {
    let message = "Cloudinary upload failed";
    try {
      const data = (await res.json()) as { error?: { message?: string } };
      if (data.error?.message) message = data.error.message;
    } catch {
      /* ignore */
    }
    throw new ApiError(message, res.status);
  }

  const data = (await res.json()) as {
    secure_url?: string;
    url?: string;
    resource_type?: string;
  };
  const url = data.secure_url || data.url;
  if (!url) throw new ApiError("Cloudinary did not return a URL", 502);

  return {
    url,
    mediaType: data.resource_type === "video" ? "VIDEO" : "IMAGE",
  };
}

export const api = {
  register(input: {
    email: string;
    username: string;
    password: string;
    fullName?: string;
  }) {
    return request<AuthResponse>("/auth/register", {
      method: "POST",
      auth: false,
      body: { ...input, device: getDevicePayload() },
    });
  },

  /** Bloom filter of taken usernames for instant signup checks. */
  usernameBloom() {
    return request<{
      m: number;
      k: number;
      n: number;
      bits: string;
      version: number;
    }>("/auth/username-bloom", { auth: false });
  },

  /** Bloom-first availability check (DB only on maybe-taken). */
  usernameAvailable(username: string) {
    const q = new URLSearchParams({ username });
    return request<{
      available: boolean;
      reason?: "invalid" | "reserved" | "taken";
      via: "bloom" | "db" | "rules";
    }>(`/auth/username-available?${q}`, { auth: false });
  },

  /** Bloom filter of taken emails for instant signup checks. */
  emailBloom() {
    return request<{
      m: number;
      k: number;
      n: number;
      bits: string;
      version: number;
    }>("/auth/email-bloom", { auth: false });
  },

  /** Bloom-first email availability check (DB only on maybe-taken). */
  emailAvailable(email: string) {
    const q = new URLSearchParams({ email });
    return request<{
      available: boolean;
      reason?: "invalid" | "taken";
      via: "bloom" | "db" | "rules";
    }>(`/auth/email-available?${q}`, { auth: false });
  },

  login(input: { identifier: string; password: string }) {
    return request<LoginResult>("/auth/login", {
      method: "POST",
      auth: false,
      body: { ...input, device: getDevicePayload() },
    });
  },

  forgotPassword(email: string) {
    return request<{
      success: true;
      message: string;
      devResetUrl?: string;
    }>("/auth/forgot-password", {
      method: "POST",
      auth: false,
      body: { email },
    });
  },

  resetPassword(input: { token: string; newPassword: string }) {
    return request<{ success: true }>("/auth/reset-password", {
      method: "POST",
      auth: false,
      body: input,
    });
  },

  verifyTwoFactorLogin(input: { preAuthToken: string; code: string }) {
    return request<AuthResponse>("/auth/2fa/verify-login", {
      method: "POST",
      auth: false,
      body: { ...input, device: getDevicePayload() },
    });
  },

  twoFactorStatus() {
    return request<{
      enabled: boolean;
      enabledAt: string | null;
      pendingSetup: boolean;
      backupCodesRemaining: number;
    }>("/auth/2fa/status");
  },

  twoFactorSetup() {
    return request<{
      secret: string;
      otpauthUrl: string;
      qrCodeDataUrl: string;
    }>("/auth/2fa/setup", { method: "POST" });
  },

  twoFactorEnable(code: string) {
    return request<{ enabled: true; backupCodes: string[] }>("/auth/2fa/enable", {
      method: "POST",
      body: { code },
    });
  },

  twoFactorDisable(input: { password: string; code: string }) {
    return request<{ enabled: false }>("/auth/2fa/disable", {
      method: "POST",
      body: input,
    });
  },

  twoFactorRegenerateBackupCodes(input: { password: string; code: string }) {
    return request<{ backupCodes: string[] }>("/auth/2fa/backup-codes", {
      method: "POST",
      body: input,
    });
  },

  logout() {
    const refreshToken = tokenStorage.getRefresh();
    if (!refreshToken) return Promise.resolve({ success: true as const });
    return request<{ success: true }>("/auth/logout", {
      method: "POST",
      auth: false,
      body: { refreshToken },
    });
  },

  me() {
    return request<SafeUser>("/auth/me");
  },

  updateProfile(input: {
    username?: string;
    fullName?: string;
    bio?: string;
    avatarUrl?: string | null;
    profileMusicTitle?: string | null;
    profileMusicArtist?: string | null;
    profileMusicVideoId?: string | null;
    profileMusicUrl?: string | null;
  }) {
    return request<SafeUser>("/users/me", {
      method: "PATCH",
      body: input,
    });
  },

  async uploadAvatar(file: File) {
    const sign = await signCloudinaryUpload("avatars");
    if (sign.provider === "cloudinary") {
      const uploaded = await uploadToCloudinary(file, sign);
      return request<SafeUser>("/users/me", {
        method: "PATCH",
        body: { avatarUrl: uploaded.url },
      });
    }
    return requestForm<SafeUser>("/users/me/avatar", file);
  },

  removeAvatar() {
    return request<SafeUser>("/users/me/avatar", {
      method: "DELETE",
    });
  },

  getProfile(username: string) {
    return request<PublicProfile>(`/profiles/${encodeURIComponent(username)}`);
  },

  searchProfiles(q: string) {
    const params = new URLSearchParams({ q });
    return request<ProfileListUser[]>(`/profiles/search?${params}`);
  },

  follow(username: string) {
    return request<{ following: boolean; requested: boolean }>(
      `/profiles/${encodeURIComponent(username)}/follow`,
      { method: "POST" },
    );
  },

  unfollow(username: string) {
    return request<{ following: false; requested: false }>(
      `/profiles/${encodeURIComponent(username)}/follow`,
      { method: "DELETE" },
    );
  },

  listFollowers(username: string) {
    return request<ProfileListUser[]>(
      `/profiles/${encodeURIComponent(username)}/followers`,
    );
  },

  listFollowing(username: string) {
    return request<ProfileListUser[]>(
      `/profiles/${encodeURIComponent(username)}/following`,
    );
  },

  getFeed(opts?: {
    cursor?: string;
    limit?: number;
    mode?: FeedMode;
  }) {
    const params = new URLSearchParams();
    if (opts?.cursor) params.set("cursor", opts.cursor);
    if (opts?.limit) params.set("limit", String(opts.limit));
    if (opts?.mode) params.set("mode", opts.mode);
    const q = params.toString();
    return request<FeedPage>(`/posts/feed${q ? `?${q}` : ""}`);
  },

  submitFeedFeedback(input: {
    type: "SEE_FEWER" | "NOT_INTERESTED";
    postId?: string;
    authorId?: string;
    topic?: string;
  }) {
    return request<{ ok: true }>("/posts/feed/feedback", {
      method: "POST",
      body: input,
    });
  },

  bulkArchivePosts(postIds: string[]) {
    return request<{ archived: number }>("/posts/bulk-archive", {
      method: "POST",
      body: { postIds },
    });
  },

  getExplore(opts?: { cursor?: string; limit?: number }) {
    const params = new URLSearchParams();
    if (opts?.cursor) params.set("cursor", opts.cursor);
    if (opts?.limit) params.set("limit", String(opts.limit));
    const q = params.toString();
    return request<FeedPage>(`/posts/explore${q ? `?${q}` : ""}`);
  },

  getReelsForYou(opts?: { cursor?: string; limit?: number }) {
    const params = new URLSearchParams();
    if (opts?.cursor) params.set("cursor", opts.cursor);
    if (opts?.limit) params.set("limit", String(opts.limit));
    const q = params.toString();
    return request<FeedPage>(`/reels/foryou${q ? `?${q}` : ""}`);
  },

  getReelsFollowing(opts?: { cursor?: string; limit?: number }) {
    const params = new URLSearchParams();
    if (opts?.cursor) params.set("cursor", opts.cursor);
    if (opts?.limit) params.set("limit", String(opts.limit));
    const q = params.toString();
    return request<FeedPage>(`/reels/following${q ? `?${q}` : ""}`);
  },

  listUserReels(username: string) {
    return request<PostItem[]>(
      `/reels/user/${encodeURIComponent(username)}`,
    );
  },

  createReel(input: {
    imageUrl: string;
    caption?: string;
    audioTitle?: string;
    audioUrl?: string;
    alsoOnFeed?: boolean;
  }) {
    return request<PostItem>("/reels", { method: "POST", body: input });
  },

  recordReelWatch(id: string, durationMs?: number) {
    return request<{ ok: true; focusStop: boolean }>(
      `/reels/${encodeURIComponent(id)}/watch`,
      { method: "POST", body: { durationMs } },
    );
  },

  clearReelHistory() {
    return request<{ cleared: number }>("/reels/history", {
      method: "DELETE",
    });
  },

  notesTray() {
    return request<
      {
        id: string;
        text: string;
        audioTitle?: string | null;
        audioUrl?: string | null;
        expiresAt: string;
        createdAt?: string;
        user: {
          id: string;
          username: string;
          fullName?: string | null;
          avatarUrl: string | null;
        };
        likesCount: number;
        repliesCount: number;
        likedByViewer: boolean;
        isOwn: boolean;
      }[]
    >("/notes/tray");
  },

  createNote(
    text: string,
    music?: { audioTitle?: string; audioUrl?: string },
  ) {
    return request<{ id: string; text: string }>("/notes", {
      method: "POST",
      body: {
        text,
        ...(music?.audioTitle ? { audioTitle: music.audioTitle } : {}),
        ...(music?.audioUrl ? { audioUrl: music.audioUrl } : {}),
      },
    });
  },

  likeNote(id: string) {
    return request<{ liked: true; likesCount: number }>(
      `/notes/${encodeURIComponent(id)}/like`,
      { method: "POST" },
    );
  },

  unlikeNote(id: string) {
    return request<{ liked: false; likesCount: number }>(
      `/notes/${encodeURIComponent(id)}/like`,
      { method: "DELETE" },
    );
  },

  replyToNote(id: string, text: string) {
    return request<{
      id: string;
      text: string;
      createdAt: string;
      conversationId: string | null;
      messageId: string;
      user: {
        id: string;
        username: string;
        fullName: string | null;
        avatarUrl: string | null;
      };
    }>(`/notes/${encodeURIComponent(id)}/reply`, {
      method: "POST",
      body: { text },
    });
  },

  noteReplies(id: string) {
    return request<{
      count: number;
      items: {
        id: string;
        text: string;
        createdAt: string;
        user: {
          id: string;
          username: string;
          fullName: string | null;
          avatarUrl: string | null;
        };
      }[];
    }>(`/notes/${encodeURIComponent(id)}/replies`);
  },

  noteLikers(id: string) {
    return request<{
      count: number;
      items: {
        id: string;
        username: string;
        fullName: string | null;
        avatarUrl: string | null;
        likedAt: string;
      }[];
    }>(`/notes/${encodeURIComponent(id)}/likes`);
  },

  /** Deezer search (iTunes fallback) via backend · 30s previews. */
  searchMusic(q: string, limit = 12) {
    const params = new URLSearchParams({
      q,
      limit: String(limit),
    });
    return request<MusicSearchItem[]>(`/music/search?${params}`);
  },

  /** Picker suggestions (Trending / Popular in India) shown before typing. */
  musicSuggestions(limit = 15) {
    return request<
      Array<{ id: string; title: string; tracks: MusicSearchItem[] }>
    >(`/music/suggestions?limit=${limit}`);
  },

  /** Copy a track preview into Zynon storage → durable audioUrl. */
  importMusic(source: MusicSearchItem["source"], id: string) {
    return request<{
      track: MusicSearchItem;
      audioUrl: string;
      audioTitle: string;
      storage: "cloudinary" | "bucket" | "local";
    }>("/music/import", { method: "POST", body: { source, id } });
  },

  deleteNote(id: string) {
    return request<{ deleted: true }>(`/notes/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },

  listHiddenWords() {
    return request<{ id: string; word: string }[]>("/settings/hidden-words");
  },

  addHiddenWord(word: string) {
    return request<{ id: string; word: string }>("/settings/hidden-words", {
      method: "POST",
      body: { word },
    });
  },

  removeHiddenWord(word: string) {
    return request<{ deleted: true }>(
      `/settings/hidden-words/${encodeURIComponent(word)}`,
      { method: "DELETE" },
    );
  },

  panicMute(hours = 24) {
    return request<{ panicMuteUntil: string }>("/settings/panic-mute", {
      method: "POST",
      body: { hours },
    });
  },

  clearPanicMute() {
    return request<{ cleared: true }>("/settings/panic-mute", {
      method: "DELETE",
    });
  },

  reportContent(input: {
    targetType: "POST" | "COMMENT" | "STORY" | "USER" | "MESSAGE" | "REEL";
    targetId: string;
    reason:
      | "SPAM"
      | "HARASSMENT"
      | "HATE"
      | "NUDITY"
      | "VIOLENCE"
      | "IMPERSONATION"
      | "OTHER";
    details?: string;
  }) {
    return request<{ caseId: string; id: string }>("/reports", {
      method: "POST",
      body: input,
    });
  },

  communityNotes(postId: string) {
    return request<CommunityNotesList>(`/posts/${postId}/community-notes`);
  },

  addCommunityNote(postId: string, input: { text: string; sourceUrl?: string }) {
    return request<{ id: string; status: CommunityNoteStatus }>(
      `/posts/${postId}/community-notes`,
      { method: "POST", body: input },
    );
  },

  rateCommunityNote(noteId: string, helpful: boolean | null) {
    return request<{ id: string; status: CommunityNoteStatus; helpfulCount: number; notHelpfulCount: number }>(
      `/community-notes/${noteId}/rate`,
      { method: "POST", body: { helpful } },
    );
  },

  deleteCommunityNote(noteId: string) {
    return request<{ ok: true }>(`/community-notes/${noteId}`, { method: "DELETE" });
  },

  getInsightsOverview(days = 30) {
    return request<InsightsOverview>(`/insights/overview?days=${days}`);
  },

  recordViews(ids: string[]) {
    return request<{ ok: true; recorded: number }>("/insights/views", {
      method: "POST",
      body: { ids },
    });
  },

  getInsights(days?: number) {
    const q = days ? `?days=${days}` : "";
    return request<{
      days: number;
      postsPublished: number;
      reelsPublished: number;
      likes: number;
      comments: number;
      saves: number;
      newFollowers: number;
      profileVisitsApprox: number;
      reachApprox: number;
    }>(`/insights${q}`);
  },

  setProfessional(enabled: boolean) {
    return request<{ isProfessional: boolean }>("/insights/professional", {
      method: "POST",
      body: { enabled },
    });
  },

  exportPostPack(postId: string) {
    return request<unknown>(
      `/insights/export/${encodeURIComponent(postId)}`,
    );
  },

  listLive() {
    return request<
      {
        id: string;
        title: string | null;
        viewerCount: number;
        host: { username: string; avatarUrl: string | null };
      }[]
    >("/live");
  },

  goLive(input?: { title?: string; isPrivate?: boolean }) {
    return request<{ id: string }>("/live", {
      method: "POST",
      body: input ?? {},
    });
  },

  endLive(id: string, recordingUrl?: string) {
    return request<{ id: string }>(`/live/${encodeURIComponent(id)}/end`, {
      method: "POST",
      body: { recordingUrl },
    });
  },

  listChannels() {
    return request<ChannelSummary[]>("/channels");
  },

  searchCommunities(q?: string) {
    const params = new URLSearchParams();
    if (q?.trim()) params.set("q", q.trim());
    const qs = params.toString();
    return request<Community[]>(`/communities${qs ? `?${qs}` : ""}`);
  },

  /** Same-college people you don't follow yet (onboarding / suggestions). */
  classmates(limit = 20) {
    return request<(ProfileListUser & { community: { name: string; slug: string } | null })[]>(
      `/communities/mine/classmates?limit=${limit}`,
    );
  },

  /** Record the invite link you signed up through (one-shot, server-validated). */
  setInvitedBy(username: string) {
    return request<{ recorded: boolean }>("/profiles/me/invited-by", {
      method: "POST",
      body: { username },
    });
  },

  myCommunities() {
    return request<Community[]>("/communities/mine");
  },

  communitiesOfUser(username: string) {
    return request<{ slug: string; name: string }[]>(
      `/communities/user/${encodeURIComponent(username)}`,
    );
  },

  createCommunity(input: { name: string; city?: string; description?: string }) {
    return request<Community>("/communities", { method: "POST", body: input });
  },

  community(slug: string) {
    return request<Community>(`/communities/${encodeURIComponent(slug)}`);
  },

  deleteCommunity(slug: string) {
    return request<{ deleted: true }>(`/communities/${encodeURIComponent(slug)}`, {
      method: "DELETE",
    });
  },

  joinCommunity(slug: string) {
    return request<Community>(`/communities/${encodeURIComponent(slug)}/join`, {
      method: "POST",
    });
  },

  leaveCommunity(slug: string) {
    return request<Community>(`/communities/${encodeURIComponent(slug)}/leave`, {
      method: "POST",
    });
  },

  communityPosts(slug: string, cursor?: string) {
    const q = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
    return request<{ items: CommunityPost[]; nextCursor: string | null }>(
      `/communities/${encodeURIComponent(slug)}/posts${q}`,
    );
  },

  async createCommunityPost(slug: string, input: { text: string; file?: File | null }) {
    let imageUrl: string | undefined;
    if (input.file) {
      const sign = await signCloudinaryUpload("posts");
      if (sign.provider !== "cloudinary") {
        throw new ApiError("Photo upload isn't available right now", 503);
      }
      imageUrl = (await uploadToCloudinary(input.file, sign)).url;
    }
    return request<CommunityPost>(
      `/communities/${encodeURIComponent(slug)}/posts`,
      { method: "POST", body: { text: input.text, imageUrl } },
    );
  },

  deleteCommunityPost(postId: string) {
    return request<{ deleted: true }>(
      `/communities/posts/${encodeURIComponent(postId)}`,
      { method: "DELETE" },
    );
  },

  likeCommunityPost(postId: string, on: boolean) {
    return request<{ liked: boolean; likesCount: number }>(
      `/communities/posts/${encodeURIComponent(postId)}/like`,
      { method: on ? "POST" : "DELETE" },
    );
  },

  channelsByUser(username: string) {
    return request<ChannelCard[]>(
      `/channels/user/${encodeURIComponent(username)}`,
    );
  },

  channelDetail(id: string) {
    return request<ChannelDetail>(`/channels/${encodeURIComponent(id)}`);
  },

  joinChannel(id: string) {
    return request<{ joined: true }>(`/channels/${encodeURIComponent(id)}/join`, {
      method: "POST",
    });
  },

  leaveChannel(id: string) {
    return request<{ left: true }>(`/channels/${encodeURIComponent(id)}/leave`, {
      method: "POST",
    });
  },

  muteChannel(id: string, muted: boolean) {
    return request<{ muted: boolean }>(`/channels/${encodeURIComponent(id)}/mute`, {
      method: "POST",
      body: { muted },
    });
  },

  deleteChannel(id: string) {
    return request<{ deleted: true }>(`/channels/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },

  reactChannelMessage(messageId: string, emoji: string | null) {
    return request<{
      messageId: string;
      myReaction: string | null;
      reactions: Record<string, number>;
    }>(`/channels/msg/${encodeURIComponent(messageId)}/react`, {
      method: "POST",
      body: { emoji },
    });
  },

  deleteChannelMessage(messageId: string) {
    return request<{ deleted: true }>(
      `/channels/msg/${encodeURIComponent(messageId)}`,
      { method: "DELETE" },
    );
  },

  createChannel(name: string, description?: string) {
    return request<{ id: string; name: string }>("/channels", {
      method: "POST",
      body: { name, description },
    });
  },

  broadcastChannel(id: string, text: string) {
    return request<{ id: string; text: string; createdAt: string }>(
      `/channels/${encodeURIComponent(id)}/broadcast`,
      { method: "POST", body: { text } },
    );
  },

  rankingExplain() {
    return request<{
      enabled: boolean;
      items: { postId: string; reason: string | null; author?: string }[];
    }>("/ranking/explain");
  },

  listSavedPosts(opts?: { collectionId?: string | null }) {
    const params = new URLSearchParams();
    if (opts?.collectionId === null) params.set("collectionId", "all");
    else if (opts?.collectionId) params.set("collectionId", opts.collectionId);
    const q = params.toString();
    return request<PostItem[]>(`/posts/saved${q ? `?${q}` : ""}`);
  },

  listArchivedPosts() {
    return request<PostItem[]>("/posts/archived");
  },

  savePost(postId: string, collectionId?: string | null) {
    return request<{ saved: true; collectionId: string | null }>(
      `/posts/${encodeURIComponent(postId)}/save`,
      {
        method: "POST",
        body:
          collectionId === undefined ? {} : { collectionId },
      },
    );
  },

  unsavePost(postId: string) {
    return request<{ saved: false }>(
      `/posts/${encodeURIComponent(postId)}/save`,
      { method: "DELETE" },
    );
  },

  archivePost(postId: string) {
    return request<{ archived: true }>(
      `/posts/${encodeURIComponent(postId)}/archive`,
      { method: "POST" },
    );
  },

  unarchivePost(postId: string) {
    return request<{ archived: false }>(
      `/posts/${encodeURIComponent(postId)}/archive`,
      { method: "DELETE" },
    );
  },

  getPost(postId: string) {
    return request<PostItem>(`/posts/${encodeURIComponent(postId)}`);
  },

  listPosts(username: string) {
    return request<PostItem[]>(
      `/profiles/${encodeURIComponent(username)}/posts`,
    );
  },

  /** Hashtags starting with `q`, busiest first (Search → Tags). */
  searchTags(q: string) {
    return request<{ name: string; postCount: number }[]>(
      `/search/tags?q=${encodeURIComponent(q)}`,
    );
  },

  /** Caption search (Search → Posts). */
  searchPosts(q: string) {
    return request<PostItem[]>(`/search/posts?q=${encodeURIComponent(q)}`);
  },

  /** Posts this user is tagged in (profile Tagged tab). */
  listTaggedPosts(username: string) {
    return request<PostItem[]>(
      `/profiles/${encodeURIComponent(username)}/tagged`,
    );
  },

  createPost(input: {
    imageUrl?: string;
    mediaUrls?: string[];
    mediaType?: "IMAGE" | "VIDEO";
    caption?: string;
    altText?: string;
    location?: string;
    taggedUsernames?: string[];
    isReel?: boolean;
    alsoOnFeed?: boolean;
    audioTitle?: string;
    audioUrl?: string;
    /** width / height of the first media (fixed-ratio feed frames) */
    aspectRatio?: number;
    /** Only the author's followers can see the post. */
    followersOnly?: boolean;
    collabUsernames?: string[];
    remixOfId?: string;
    scheduledAt?: string;
    distributionDial?: "REACH_NEW" | "NOTIFY_FOLLOWERS";
    poll?: { question: string; options: string[]; durationHours: number };
  }) {
    return request<PostItem>("/posts", {
      method: "POST",
      body: input,
    });
  },

  /** Pending collab invites for the current user. */
  listCollabInvites() {
    return request<CollabInvite[]>("/posts/collab-invites");
  },

  /** Accept / decline a collab invite (decline also removes an accepted collab). */
  respondCollab(postId: string, accept: boolean) {
    return request<{ status: string }>(
      `/posts/${encodeURIComponent(postId)}/collab/respond`,
      { method: "POST", body: { accept } },
    );
  },

  updatePost(
    postId: string,
    input: {
      caption?: string;
      altText?: string | null;
      location?: string | null;
      taggedUsernames?: string[];
    },
  ) {
    return request<PostItem>(`/posts/${encodeURIComponent(postId)}`, {
      method: "PATCH",
      body: input,
    });
  },

  myActivity(type: "likes" | "comments", cursor?: string | null) {
    const q = new URLSearchParams({ type });
    if (cursor) q.set("cursor", cursor);
    return request<MyActivityPage>(`/users/me/activity?${q}`);
  },

  accountStatus() {
    return request<AccountStatus>("/users/me/account-status");
  },

  exportMyData() {
    return request<Record<string, unknown>>("/users/me/export");
  },

  postPoll(postId: string) {
    return request<PostPoll>(`/posts/${encodeURIComponent(postId)}/poll`);
  },

  votePostPoll(postId: string, option: number) {
    return request<PostPoll>(`/posts/${encodeURIComponent(postId)}/poll`, {
      method: "POST",
      body: { option },
    });
  },

  listBlends() {
    return request<BlendList>("/blends");
  },

  blendCandidates() {
    return request<BlendUser[]>("/blends/candidates");
  },

  inviteBlend(username: string) {
    return request<{ id: string; status: string }>("/blends", {
      method: "POST",
      body: { username },
    });
  },

  acceptBlend(id: string) {
    return request<{ id: string; status: string }>(`/blends/${encodeURIComponent(id)}/accept`, {
      method: "POST",
    });
  },

  declineBlend(id: string) {
    return request<{ ok: true }>(`/blends/${encodeURIComponent(id)}/decline`, { method: "POST" });
  },

  leaveBlend(id: string) {
    return request<{ ok: true }>(`/blends/${encodeURIComponent(id)}`, { method: "DELETE" });
  },

  blendFeed(id: string, kind: "all" | "reels" = "all") {
    return request<BlendFeed>(`/blends/${encodeURIComponent(id)}?kind=${kind}`);
  },

  friendship(username: string) {
    return request<Friendship>(`/friendship/${encodeURIComponent(username)}`);
  },

  getDraft() {
    return request<PostDraft | null>("/posts/draft");
  },

  upsertDraft(input: {
    caption?: string | null;
    altText?: string | null;
    mediaUrls?: string[];
  }) {
    return request<PostDraft | null>("/posts/draft", {
      method: "PUT",
      body: input,
    });
  },

  clearDraft() {
    return request<{ cleared: true }>("/posts/draft", { method: "DELETE" });
  },

  listCollections() {
    return request<{
      collections: SaveCollection[];
      uncategorizedCount: number;
      totalCount?: number;
      allCovers?: CollectionCover[];
    }>("/posts/collections");
  },

  createCollection(name: string) {
    return request<SaveCollection>("/posts/collections", {
      method: "POST",
      body: { name },
    });
  },

  renameCollection(id: string, name: string) {
    return request<SaveCollection>(
      `/posts/collections/${encodeURIComponent(id)}`,
      { method: "PATCH", body: { name } },
    );
  },

  deleteCollection(id: string) {
    return request<{ deleted: true }>(
      `/posts/collections/${encodeURIComponent(id)}`,
      { method: "DELETE" },
    );
  },

  moveSavedPost(postId: string, collectionId: string | null) {
    return request<{ saved: true; collectionId: string | null }>(
      `/posts/${encodeURIComponent(postId)}/save`,
      { method: "PATCH", body: { collectionId } },
    );
  },

  postsByTag(name: string, opts?: { cursor?: string; limit?: number }) {
    const params = new URLSearchParams();
    if (opts?.cursor) params.set("cursor", opts.cursor);
    if (opts?.limit) params.set("limit", String(opts.limit));
    const q = params.toString();
    return request<{
      name: string;
      items: PostItem[];
      nextCursor: string | null;
    }>(`/tags/${encodeURIComponent(name)}/posts${q ? `?${q}` : ""}`);
  },

  async uploadPostImage(file: File) {
    const sign = await signCloudinaryUpload("posts");
    if (sign.provider === "cloudinary") {
      const uploaded = await uploadToCloudinary(file, sign);
      return {
        imageUrl: uploaded.url,
        mediaType: uploaded.mediaType,
      };
    }
    return requestForm<{
      imageUrl: string;
      mediaType: "IMAGE" | "VIDEO";
    }>("/posts/upload", file);
  },

  deletePost(postId: string) {
    return request<{ success: true }>(`/posts/${postId}`, {
      method: "DELETE",
    });
  },

  likePost(postId: string) {
    return request<{ liked: true; likesCount: number }>(
      `/posts/${encodeURIComponent(postId)}/like`,
      { method: "POST" },
    );
  },

  unlikePost(postId: string) {
    return request<{ liked: false; likesCount: number }>(
      `/posts/${encodeURIComponent(postId)}/like`,
      { method: "DELETE" },
    );
  },

  listComments(postId: string) {
    return request<CommentItem[]>(
      `/posts/${encodeURIComponent(postId)}/comments`,
    );
  },

  createComment(postId: string, text: string, parentId?: string) {
    return request<CommentItem>(
      `/posts/${encodeURIComponent(postId)}/comments`,
      { method: "POST", body: { text, ...(parentId ? { parentId } : {}) } },
    );
  },

  suggestions() {
    return request<ProfileListUser[]>("/profiles/suggestions");
  },

  deleteComment(postId: string, commentId: string) {
    return request<{ success: true }>(
      `/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`,
      { method: "DELETE" },
    );
  },

  pinComment(postId: string, commentId: string) {
    return request<{ pinnedCommentId: string | null }>(
      `/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/pin`,
      { method: "POST" },
    );
  },

  unpinComment(postId: string) {
    return request<{ pinnedCommentId: string | null }>(
      `/posts/${encodeURIComponent(postId)}/comments/pin`,
      { method: "DELETE" },
    );
  },

  likeComment(postId: string, commentId: string) {
    return request<{ liked: true; likesCount: number }>(
      `/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/like`,
      { method: "POST" },
    );
  },

  unlikeComment(postId: string, commentId: string) {
    return request<{ liked: false; likesCount: number }>(
      `/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/like`,
      { method: "DELETE" },
    );
  },

  changePassword(input: { currentPassword: string; newPassword: string }) {
    return request<{ success: true; revokedOtherSessions: number }>(
      "/auth/password",
      {
        method: "PATCH",
        body: input,
      },
    );
  },

  listSessions() {
    return request<SessionDeviceView[]>("/auth/sessions");
  },

  revokeSession(sessionId: string) {
    return request<{ success: true }>(`/auth/sessions/${sessionId}`, {
      method: "DELETE",
    });
  },

  logoutOthers() {
    return request<{ revoked: number }>("/auth/logout-others", {
      method: "POST",
    });
  },

  disableAccount(input: { password: string; code?: string }) {
    return request<{ success: true; status: "DISABLED" }>(
      "/auth/account/disable",
      {
        method: "POST",
        body: input,
      },
    );
  },

  deleteAccount(input: {
    password: string;
    confirmUsername: string;
    code?: string;
  }) {
    return request<{
      success: true;
      status: "PENDING_DELETION";
      deletionScheduledAt: string;
      graceDays: number;
    }>("/auth/account/delete", {
      method: "POST",
      body: input,
    });
  },

  getSettings() {
    return request<UserSettings>("/settings");
  },

  updateSettings(input: Partial<UserSettings>) {
    return request<UserSettings>("/settings", {
      method: "PATCH",
      body: input,
    });
  },

  reelsAudio(title: string) {
    return request<AudioPage>(`/reels/audio?title=${encodeURIComponent(title)}`);
  },

  mapCities() {
    return request<MapCity[]>("/map/cities");
  },

  mapMe() {
    return request<MapPresenceView>("/map/me");
  },

  mapShare(input: { cityKey: string; audience: "MUTUALS" | "CLOSE_FRIENDS"; hours: number }) {
    return request<MapPresenceView>("/map/me", { method: "PUT", body: input });
  },

  mapGhost() {
    return request<MapPresenceView>("/map/me", { method: "DELETE" });
  },

  mapFriends() {
    return request<{ friends: MapFriend[] }>("/map/friends");
  },

  getUsage(days = 7) {
    return request<UsageSummary>(`/settings/usage?days=${days}`);
  },

  pingUsage(seconds: number) {
    return request<{ day: string; todaySeconds: number; dailyLimitMinutes: number | null }>(
      "/settings/usage/ping",
      { method: "POST", body: { seconds } },
    );
  },

  listFollowRequests() {
    return request<FollowRequestItem[]>("/settings/follow-requests");
  },

  acceptFollowRequest(requestId: string) {
    return request<{ success: true }>(
      `/settings/follow-requests/${requestId}/accept`,
      { method: "POST" },
    );
  },

  declineFollowRequest(requestId: string) {
    return request<{ success: true }>(
      `/settings/follow-requests/${requestId}/decline`,
      { method: "POST" },
    );
  },

  listBlocked() {
    return request<ListedUser[]>("/settings/blocked");
  },

  blockUser(username: string) {
    return request<{ blocked: true }>("/settings/blocked", {
      method: "POST",
      body: { username },
    });
  },

  unblockUser(username: string) {
    return request<{ blocked: false }>(
      `/settings/blocked/${encodeURIComponent(username)}`,
      { method: "DELETE" },
    );
  },

  listRestricted() {
    return request<ListedUser[]>("/settings/restricted");
  },

  restrictUser(username: string) {
    return request<{ restricted: true }>("/settings/restricted", {
      method: "POST",
      body: { username },
    });
  },

  unrestrictUser(username: string) {
    return request<{ restricted: false }>(
      `/settings/restricted/${encodeURIComponent(username)}`,
      { method: "DELETE" },
    );
  },

  listMuted() {
    return request<ListedUser[]>("/settings/muted");
  },

  muteUser(
    username: string,
    opts?: { mutePosts?: boolean; muteStories?: boolean },
  ) {
    return request<{
      muted: boolean;
      mutePosts?: boolean;
      muteStories?: boolean;
    }>("/settings/muted", {
      method: "POST",
      body: { username, ...opts },
    });
  },

  unmuteUser(username: string) {
    return request<{ muted: false }>(
      `/settings/muted/${encodeURIComponent(username)}`,
      { method: "DELETE" },
    );
  },

  listCloseFriendLists() {
    return request<CloseFriendList[]>("/settings/close-friend-lists");
  },

  createCloseFriendList(name: string) {
    return request<CloseFriendList>("/settings/close-friend-lists", {
      method: "POST",
      body: { name },
    });
  },

  deleteCloseFriendList(listId: string) {
    return request<{ deleted: true }>(
      `/settings/close-friend-lists/${encodeURIComponent(listId)}`,
      { method: "DELETE" },
    );
  },

  listCloseFriends(listId?: string) {
    const q = listId ? `?listId=${encodeURIComponent(listId)}` : "";
    return request<ListedUser[]>(`/settings/close-friends${q}`);
  },

  addCloseFriend(username: string, listId?: string) {
    return request<{ closeFriend: true; listId: string }>(
      "/settings/close-friends",
      {
        method: "POST",
        body: { username, listId },
      },
    );
  },

  removeCloseFriend(username: string, listId?: string) {
    const q = listId ? `?listId=${encodeURIComponent(listId)}` : "";
    return request<{ closeFriend: false }>(
      `/settings/close-friends/${encodeURIComponent(username)}${q}`,
      { method: "DELETE" },
    );
  },

  listFavorites() {
    return request<ListedUser[]>("/settings/favorites");
  },

  addFavorite(username: string) {
    return request<{ favorite: true }>("/settings/favorites", {
      method: "POST",
      body: { username },
    });
  },

  removeFavorite(username: string) {
    return request<{ favorite: false }>(
      `/settings/favorites/${encodeURIComponent(username)}`,
      { method: "DELETE" },
    );
  },

  listInbox() {
    return request<InboxThread[]>("/messages/inbox");
  },

  listMessageRequests() {
    return request<InboxThread[]>("/messages/requests");
  },

  /** Conversations with unread — each peer counts as 1 */
  messagesUnreadCount() {
    return request<{ count: number }>("/messages/unread-count");
  },

  getConversation(
    conversationId: string,
    opts?: { cursor?: string; markRead?: boolean },
  ) {
    const params = new URLSearchParams();
    if (opts?.cursor) params.set("cursor", opts.cursor);
    if (opts?.markRead === false) params.set("markRead", "false");
    const q = params.toString();
    return request<ConversationThread>(
      `/messages/${encodeURIComponent(conversationId)}${q ? `?${q}` : ""}`,
    );
  },

  getStreak(conversationId: string) {
    return request<{ streak: DmStreak | null }>(
      `/messages/${encodeURIComponent(conversationId)}/streak`,
    );
  },

  sendMessage(username: string, text: string) {
    return request<ChatMessage>("/messages", {
      method: "POST",
      body: { username, text },
    });
  },

  sendInConversation(
    conversationId: string,
    input:
      | string
      | {
          type?: MessageType;
          text?: string;
          mediaUrl?: string;
          durationMs?: number;
          sharedPostId?: string;
          clientId?: string;
          replyToId?: string;
          vanishMode?: boolean;
        },
  ) {
    const body = typeof input === "string" ? { text: input } : input;
    return request<ChatMessage>(
      `/messages/${encodeURIComponent(conversationId)}`,
      { method: "POST", body },
    );
  },

  reactToMessage(messageId: string, emoji: string) {
    return request<{ success: true }>(
      `/messages/msg/${encodeURIComponent(messageId)}/react`,
      { method: "POST", body: { emoji } },
    );
  },

  unsendMessage(messageId: string) {
    return request<{ success: true }>(
      `/messages/msg/${encodeURIComponent(messageId)}`,
      { method: "DELETE" },
    );
  },

  editMessage(messageId: string, text: string) {
    return request<ChatMessage>(
      `/messages/msg/${encodeURIComponent(messageId)}`,
      { method: "PATCH", body: { text } },
    );
  },

  forwardMessages(
    messageIds: string[],
    conversationIds: string[],
    plainTexts?: Record<string, string>,
  ) {
    return request<{ forwarded: number; failed: number }>("/messages/forward", {
      method: "POST",
      body: { messageIds, conversationIds, plainTexts },
    });
  },

  async uploadSnapMedia(file: File) {
    const sign = await signCloudinaryUpload("messages");
    if (sign.provider === "cloudinary") {
      const uploaded = await uploadToCloudinary(file, sign);
      return { url: uploaded.url };
    }
    const form = new FormData();
    form.append("file", file);
    return requestMultipart<{ url: string }>("/messages/snaps/media", form);
  },

  sendSnap(input: {
    mediaUrl: string;
    text?: string;
    durationMs?: number;
    usernames: string[];
  }) {
    return request<{ sent: number; failed: string[] }>("/messages/snaps", {
      method: "POST",
      body: input,
    });
  },

  instantsFeed() {
    return request<InstantItem[]>("/instants/feed");
  },

  myInstants() {
    return request<InstantItem[]>("/instants/mine");
  },

  async uploadInstantMedia(file: File) {
    const sign = await signCloudinaryUpload("stories");
    if (sign.provider === "cloudinary") {
      const uploaded = await uploadToCloudinary(file, sign);
      return { url: uploaded.url };
    }
    const form = new FormData();
    form.append("file", file);
    return requestMultipart<{ url: string }>("/instants/media", form);
  },

  createInstant(input: {
    mediaUrl: string;
    caption?: string;
    audience: InstantAudience;
  }) {
    return request<InstantItem>("/instants", { method: "POST", body: input });
  },

  viewInstant(id: string) {
    return request<{ viewed: true }>(
      `/instants/${encodeURIComponent(id)}/view`,
      { method: "POST" },
    );
  },

  openSnap(messageId: string) {
    return request<{
      id: string;
      mediaUrl: string;
      text: string | null;
      durationMs: number;
    }>(`/messages/msg/${encodeURIComponent(messageId)}/snap/open`, {
      method: "POST",
    });
  },

  markDelivered(conversationId: string) {
    return request<{ success: true }>(
      `/messages/${encodeURIComponent(conversationId)}/delivered`,
      { method: "POST" },
    );
  },

  updateThreadPrefs(
    conversationId: string,
    prefs: {
      mutedUntil?: string | null;
      pinned?: boolean;
      archived?: boolean;
      hidden?: boolean;
    },
  ) {
    return request<{ success: true }>(
      `/messages/${encodeURIComponent(conversationId)}/prefs`,
      { method: "PATCH", body: prefs },
    );
  },

  setDisappear(conversationId: string, disappearAfterSec: number | null) {
    return request<{ success: true }>(
      `/messages/${encodeURIComponent(conversationId)}/disappear`,
      { method: "POST", body: { disappearAfterSec } },
    );
  },

  setVanish(conversationId: string, on: boolean) {
    return request<{ success: true }>(
      `/messages/${encodeURIComponent(conversationId)}/vanish`,
      { method: "POST", body: { on } },
    );
  },

  setChatTheme(conversationId: string, theme: string | null) {
    return request<{ success: true }>(
      `/messages/${encodeURIComponent(conversationId)}/theme`,
      { method: "POST", body: { theme } },
    );
  },

  getSecurityCode(conversationId: string) {
    return request<{ code: string; qrPayload?: string }>(
      `/messages/${encodeURIComponent(conversationId)}/security-code`,
    );
  },

  getPresence(userIds: string[]) {
    const q = new URLSearchParams({ userIds: userIds.join(",") });
    return request<
      { userId: string; online: boolean; lastSeenAt: string }[]
    >(`/messages/presence?${q}`);
  },

  presenceHeartbeat() {
    return request<{ success: true }>("/messages/presence/heartbeat", {
      method: "POST",
    });
  },

  addGroupMembers(conversationId: string, usernames: string[]) {
    return request<ConversationThread>(
      `/messages/${encodeURIComponent(conversationId)}/members`,
      { method: "POST", body: { usernames } },
    );
  },

  removeGroupMember(conversationId: string, username: string) {
    return request<{ success: true }>(
      `/messages/${encodeURIComponent(conversationId)}/members/${encodeURIComponent(username)}`,
      { method: "DELETE" },
    );
  },

  setGroupRole(
    conversationId: string,
    username: string,
    role: "OWNER" | "ADMIN" | "MEMBER",
  ) {
    return request<{ success: true }>(
      `/messages/${encodeURIComponent(conversationId)}/members/role`,
      { method: "POST", body: { username, role } },
    );
  },

  leaveGroup(conversationId: string) {
    return request<{ success: true }>(
      `/messages/${encodeURIComponent(conversationId)}/leave`,
      { method: "POST" },
    );
  },

  renameGroup(conversationId: string, title: string) {
    return request<ConversationThread>(
      `/messages/${encodeURIComponent(conversationId)}/title`,
      { method: "PATCH", body: { title } },
    );
  },

  startCall(conversationId: string, kind: "AUDIO" | "VIDEO" = "AUDIO") {
    return request<{
      id: string;
      status: string;
      kind?: "AUDIO" | "VIDEO";
      initiatorId?: string;
      conversationId?: string;
    }>(`/messages/${encodeURIComponent(conversationId)}/calls`, {
      method: "POST",
      body: { kind },
    });
  },

  /** WebRTC offer/answer/ICE relay (delivered to peers as `call:signal`). */
  sendCallSignal(
    conversationId: string,
    callId: string,
    signal: Record<string, unknown>,
  ) {
    return request<{ ok: true }>(
      `/messages/${encodeURIComponent(conversationId)}/calls/${encodeURIComponent(callId)}/signal`,
      { method: "POST", body: { signal } },
    );
  },

  sendTyping(conversationId: string, typing: boolean) {
    return request<{ ok: true }>(
      `/messages/${encodeURIComponent(conversationId)}/typing`,
      { method: "POST", body: { typing } },
    );
  },

  /** Ably TokenRequest (subscribe-only on `user:<me>`); 503 → no Ably on server. */
  realtimeToken() {
    return request<TokenRequest>("/realtime/token");
  },

  answerCall(conversationId: string, callId: string) {
    return request<{ id: string; status: string }>(
      `/messages/${encodeURIComponent(conversationId)}/calls/${encodeURIComponent(callId)}/answer`,
      { method: "POST" },
    );
  },

  declineCall(conversationId: string, callId: string) {
    return request<{ id: string; status: string }>(
      `/messages/${encodeURIComponent(conversationId)}/calls/${encodeURIComponent(callId)}/decline`,
      { method: "POST" },
    );
  },

  endCall(conversationId: string, callId: string) {
    return request<{ id: string; status: string }>(
      `/messages/${encodeURIComponent(conversationId)}/calls/${encodeURIComponent(callId)}/end`,
      { method: "POST" },
    );
  },

  listLinkedDevices() {
    return request<
      {
        id: string;
        name: string;
        deviceKey?: string | null;
        lastActiveAt: string;
        createdAt: string;
      }[]
    >("/messages/devices");
  },

  registerLinkedDevice(name: string, deviceKey?: string) {
    return request<{ id: string }>("/messages/devices", {
      method: "POST",
      body: { name, deviceKey },
    });
  },

  revokeLinkedDevice(deviceId: string) {
    return request<{ success: true }>(
      `/messages/devices/${encodeURIComponent(deviceId)}`,
      { method: "DELETE" },
    );
  },

  getEncryptedBackup() {
    return request<{
      blobKey: string | null;
      sizeBytes: number;
      lastBackupAt: string | null;
    }>("/messages/backup");
  },

  saveEncryptedBackup(input: { blobKey?: string; sizeBytes?: number }) {
    return request<{ success: true }>("/messages/backup", {
      method: "POST",
      body: input,
    });
  },

  sharePost(input: {
    postId: string;
    usernames?: string[];
    conversationIds?: string[];
    text?: string;
  }) {
    return request<{ shared: number }>("/messages/share-post", {
      method: "POST",
      body: input,
    });
  },

  shareStory(input: {
    storyId: string;
    usernames?: string[];
    conversationIds?: string[];
    text?: string;
  }) {
    return request<{ shared: number }>("/messages/share-story", {
      method: "POST",
      body: input,
    });
  },

  createGroup(title: string, usernames: string[]) {
    return request<ConversationThread>("/messages/groups", {
      method: "POST",
      body: { title, usernames },
    });
  },

  searchGifs(q: string, kind: "gif" | "sticker" = "gif") {
    const params = new URLSearchParams({ q, kind });
    return request<GifItem[]>(`/messages/gifs?${params}`);
  },

  async uploadMessageMedia(conversationId: string, file: File) {
    const sign = await signCloudinaryUpload("messages");
    if (sign.provider === "cloudinary") {
      const uploaded = await uploadToCloudinary(file, sign);
      return { url: uploaded.url };
    }
    const form = new FormData();
    form.append("file", file);
    return requestMultipart<{ url: string }>(
      `/messages/${encodeURIComponent(conversationId)}/media`,
      form,
    );
  },

  acceptMessageRequest(conversationId: string) {
    return request<ConversationThread>(
      `/messages/${encodeURIComponent(conversationId)}/accept`,
      { method: "POST" },
    );
  },

  declineMessageRequest(conversationId: string) {
    return request<{ success: true }>(
      `/messages/${encodeURIComponent(conversationId)}/decline`,
      { method: "POST" },
    );
  },

  listNotifications(opts?: { cursor?: string; limit?: number }) {
    const params = new URLSearchParams();
    if (opts?.cursor) params.set("cursor", opts.cursor);
    if (opts?.limit) params.set("limit", String(opts.limit));
    // Web understands collab / channel / community notices.
    params.set("include", "extended");
    const q = params.toString();
    return request<NotificationsPage>(
      `/notifications${q ? `?${q}` : ""}`,
    );
  },

  notificationsUnreadCount() {
    return request<{ count: number }>("/notifications/unread-count?include=extended");
  },

  markNotificationsRead(ids?: string[]) {
    return request<{ updated: number }>("/notifications/read", {
      method: "PATCH",
      body: ids?.length ? { ids, include: "extended" } : { include: "extended" },
    });
  },

  addYoursChain(rootId: string) {
    return request<AddYoursChain>(
      `/stories/add-yours/${encodeURIComponent(rootId)}`,
    );
  },

  storiesTray() {
    return request<StoryTrayGroup[]>("/stories/tray");
  },

  async createStory(input: {
    file: File;
    caption?: string;
    closeFriendsOnly?: boolean;
    closeFriendsListId?: string;
    ttlHours?: number;
    stickers?: StorySticker[];
    audioTitle?: string;
    audioUrl?: string;
  }) {
    const sign = await signCloudinaryUpload("stories");
    if (sign.provider === "cloudinary") {
      const uploaded = await uploadToCloudinary(input.file, sign);
      return request<StoryItem>("/stories", {
        method: "POST",
        body: {
          imageUrl: uploaded.url,
          mediaType: uploaded.mediaType,
          caption: input.caption,
          closeFriendsOnly: input.closeFriendsOnly,
          closeFriendsListId: input.closeFriendsListId,
          ttlHours: input.ttlHours,
          stickers: input.stickers,
          audioTitle: input.audioTitle,
          audioUrl: input.audioUrl,
        },
      });
    }
    const form = new FormData();
    form.append("image", input.file);
    if (input.caption) form.append("caption", input.caption);
    if (input.closeFriendsOnly) form.append("closeFriendsOnly", "true");
    if (input.closeFriendsListId)
      form.append("closeFriendsListId", input.closeFriendsListId);
    if (input.ttlHours) form.append("ttlHours", String(input.ttlHours));
    if (input.stickers?.length)
      form.append("stickers", JSON.stringify(input.stickers));
    if (input.audioTitle) form.append("audioTitle", input.audioTitle);
    if (input.audioUrl) form.append("audioUrl", input.audioUrl);
    return requestMultipart<StoryItem>("/stories", form);
  },

  listHighlights(username?: string) {
    if (username) {
      return request<StoryHighlight[]>(
        `/stories/user/${encodeURIComponent(username)}/highlights`,
      );
    }
    return request<StoryHighlight[]>("/stories/highlights");
  },

  getHighlight(highlightId: string) {
    return request<{
      id: string;
      title: string;
      coverUrl: string | null;
      user: ChatUser;
      items: StoryItem[];
    }>(`/stories/highlights/${encodeURIComponent(highlightId)}`);
  },

  createHighlight(title: string) {
    return request<StoryHighlight>("/stories/highlights", {
      method: "POST",
      body: { title },
    });
  },

  addStoryToHighlight(highlightId: string, storyId: string) {
    return request<{ added: true }>(
      `/stories/highlights/${encodeURIComponent(highlightId)}/items`,
      { method: "POST", body: { storyId } },
    );
  },

  deleteHighlight(highlightId: string) {
    return request<{ deleted: true }>(
      `/stories/highlights/${encodeURIComponent(highlightId)}`,
      { method: "DELETE" },
    );
  },

  viewStory(id: string) {
    return request<{ success: true }>(
      `/stories/${encodeURIComponent(id)}/view`,
      { method: "POST" },
    );
  },

  storyViewers(id: string) {
    return request<StoryPeoplePage>(
      `/stories/${encodeURIComponent(id)}/viewers`,
    );
  },

  storyPoll(id: string, stickerIndex: number) {
    return request<StoryPollResult>(
      `/stories/${encodeURIComponent(id)}/poll?sticker=${stickerIndex}`,
    );
  },

  voteStoryPoll(id: string, stickerIndex: number, option: number) {
    return request<StoryPollResult>(`/stories/${encodeURIComponent(id)}/poll`, {
      method: "POST",
      body: { stickerIndex, option },
    });
  },

  likeStory(id: string) {
    return request<{ liked: true; likesCount: number }>(
      `/stories/${encodeURIComponent(id)}/like`,
      { method: "POST" },
    );
  },

  unlikeStory(id: string) {
    return request<{ liked: false; likesCount: number }>(
      `/stories/${encodeURIComponent(id)}/like`,
      { method: "DELETE" },
    );
  },

  storyLikers(id: string) {
    return request<StoryPeoplePage>(
      `/stories/${encodeURIComponent(id)}/likes`,
    );
  },

  deleteStory(id: string) {
    return request<{ success: true }>(
      `/stories/${encodeURIComponent(id)}`,
      { method: "DELETE" },
    );
  },

  replyToStory(id: string, text: string) {
    return request<ChatMessage>(`/stories/${encodeURIComponent(id)}/reply`, {
      method: "POST",
      body: { text },
    });
  },

  reshareStory(
    id: string,
    opts?: { caption?: string; closeFriendsOnly?: boolean },
  ) {
    return request<StoryItem>(`/stories/${encodeURIComponent(id)}/reshare`, {
      method: "POST",
      body: opts ?? {},
    });
  },

  listPostLikers(postId: string) {
    return request<PostLikersPage>(
      `/posts/${encodeURIComponent(postId)}/likes`,
    );
  },

  setEncryptionPublicKey(publicKey: string) {
    return request<SafeUser>("/users/me/encryption-key", {
      method: "PUT",
      body: { publicKey },
    });
  },

  saveE2eKeyWraps(conversationId: string, wraps: Record<string, string>) {
    return request<{ success: true; count: number }>(
      `/messages/${encodeURIComponent(conversationId)}/e2e-keys`,
      { method: "POST", body: { wraps } },
    );
  },

  /** Replay a persisted offline mutation (idempotent via header). */
  replayQueuedRequest(
    req: { path: string; method: string; body?: unknown },
    idempotencyKey: string,
  ) {
    return request<unknown>(req.path, {
      method: req.method,
      body: req.body,
      idempotencyKey,
    });
  },

  /** Delta sync since a server timestamp (ISO). */
  changesSince(since: string) {
    const params = new URLSearchParams({ since });
    return request<{
      serverTime: string;
      posts: { upserted: PostItem[]; deletedIds: string[] };
      inbox: { upserted: InboxThread[]; deletedIds: string[] };
      notifications: {
        upserted: unknown[];
        deletedIds: string[];
      };
    }>(`/sync/changes?${params}`);
  },
};

async function requestMultipart<T>(
  path: string,
  form: FormData,
  retry = true,
): Promise<T> {
  const headers: Record<string, string> = {};
  const access = tokenStorage.getAccess();
  if (access) headers.Authorization = `Bearer ${access}`;

  const res = await fetch(`${apiUrl()}${path}`, {
    method: "POST",
    headers,
    body: form,
  });

  if (res.status === 401 && retry) {
    refreshPromise ??= refreshTokens().finally(() => {
      refreshPromise = null;
    });
    const ok = await refreshPromise;
    if (ok) return requestMultipart<T>(path, form, false);
  }

  if (!res.ok) throw await parseError(res);
  return (await res.json()) as T;
}

export type ActivityPostThumb = {
  id: string;
  imageUrl: string;
  mediaType: "IMAGE" | "VIDEO";
  isReel: boolean;
  caption: string | null;
  user: { username: string; avatarUrl: string | null };
};

export type MyActivityPage = {
  counts: { likes: number; comments: number; posts: number; following: number };
  items: {
    id: string;
    kind: "like" | "comment";
    text: string | null;
    createdAt: string;
    post: ActivityPostThumb;
  }[];
  nextCursor: string | null;
};

export type AccountStatus = {
  status: "ACTIVE" | "DISABLED" | "SUSPENDED" | "DELETED" | string;
  standing: "good" | "warned" | "at_risk" | "suspended";
  memberSince: string | null;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  verified: boolean;
  deletionScheduledAt: string | null;
  violations: {
    caseId: string;
    targetType: string;
    reason: string;
    resolvedAt: string | null;
    createdAt: string;
  }[];
  pendingReviews: number;
};

export type BlendUser = {
  id: string;
  username: string;
  fullName: string | null;
  avatarUrl: string | null;
};

export type BlendSummary = {
  id: string;
  status: "PENDING" | "ACTIVE";
  direction: "incoming" | "outgoing";
  partner: BlendUser;
  createdAt: string;
  acceptedAt: string | null;
  match?: number;
};

export type BlendList = {
  active: BlendSummary[];
  incoming: BlendSummary[];
  outgoing: BlendSummary[];
};

export type BlendReason =
  | { kind: "both_liked" }
  | { kind: "liked_by"; username: string }
  | { kind: "both_follow"; username: string }
  | { kind: "shared_tag"; tag: string };

export type BlendFeed = {
  id: string;
  me: BlendUser;
  partner: BlendUser;
  since: string;
  match: number;
  sharedTags: string[];
  items: { post: PostItem; reason: BlendReason }[];
};

export type Friendship = {
  user: BlendUser;
  youFollow: boolean;
  followsYou: boolean;
  youFollowSince: string | null;
  followsYouSince: string | null;
  friendsSince: string | null;
  counts: {
    likesGiven: number;
    likesReceived: number;
    commentsGiven: number;
    commentsReceived: number;
    collabs: number;
    tagged: number;
    commonFollowing: number;
  };
  common: BlendUser[];
  shared: PostItem[];
  timeline: { kind: string; at: string; postId?: string; text?: string }[];
  blend: { id: string; status: string; outgoing: boolean } | null;
  conversationId: string | null;
  streak: number;
};

/**
 * User-facing message for any thrown value. ApiError messages are already
 * sanitized; anything else (TypeError, DOMException…) gets `fallback`.
 */
export function friendlyError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.message;
  if (err) console.warn("[zynon]", err);
  return fallback;
}
