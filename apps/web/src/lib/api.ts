import { getDevicePayload } from "./device";
import { tokenStorage } from "./storage";
import type {
  AuthResponse,
  AuthTokens,
  FollowRequestItem,
  ListedUser,
  LoginResult,
  PostItem,
  ProfileListUser,
  PublicProfile,
  SafeUser,
  SessionDeviceView,
  UserSettings,
} from "./types";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";

export class ApiError extends Error {
  status: number;
  details: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

type RequestOptions = {
  method?: string;
  body?: unknown;
  auth?: boolean;
  retry?: boolean;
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

  const res = await fetch(`${API_URL}/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      refreshToken,
      device: getDevicePayload(),
    }),
  });

  if (!res.ok) {
    tokenStorage.clear();
    return false;
  }

  const data = (await res.json()) as AuthTokens;
  tokenStorage.set(data);
  return true;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  if (options.auth !== false) {
    const access = tokenStorage.getAccess();
    if (access) headers.Authorization = `Bearer ${access}`;
  }

  const res = await fetch(`${API_URL}${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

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
  return (await res.json()) as T;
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

  login(input: { identifier: string; password: string }) {
    return request<LoginResult>("/auth/login", {
      method: "POST",
      auth: false,
      body: { ...input, device: getDevicePayload() },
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
  }) {
    return request<SafeUser>("/users/me", {
      method: "PATCH",
      body: input,
    });
  },

  getProfile(username: string) {
    return request<PublicProfile>(`/profiles/${encodeURIComponent(username)}`);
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

  listPosts(username: string) {
    return request<PostItem[]>(
      `/profiles/${encodeURIComponent(username)}/posts`,
    );
  },

  createPost(input: { imageUrl: string; caption?: string }) {
    return request<PostItem>("/posts", {
      method: "POST",
      body: input,
    });
  },

  deletePost(postId: string) {
    return request<{ success: true }>(`/posts/${postId}`, {
      method: "DELETE",
    });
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

  muteUser(username: string) {
    return request<{ muted: true }>("/settings/muted", {
      method: "POST",
      body: { username },
    });
  },

  unmuteUser(username: string) {
    return request<{ muted: false }>(
      `/settings/muted/${encodeURIComponent(username)}`,
      { method: "DELETE" },
    );
  },

  listCloseFriends() {
    return request<ListedUser[]>("/settings/close-friends");
  },

  addCloseFriend(username: string) {
    return request<{ closeFriend: true }>("/settings/close-friends", {
      method: "POST",
      body: { username },
    });
  },

  removeCloseFriend(username: string) {
    return request<{ closeFriend: false }>(
      `/settings/close-friends/${encodeURIComponent(username)}`,
      { method: "DELETE" },
    );
  },
};
