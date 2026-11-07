import type {
  AuthResponse,
  AuthTokens,
  BloomSnapshot,
  LoginResult,
  PostItem,
  ProfileListUser,
  PublicProfile,
  SafeUser,
} from "@zynon/shared";
import { getApiBaseUrl } from "@/lib/api-base";
import { getDevicePayload } from "@/lib/device";
import { tokenStorage } from "@/lib/storage";

type RequestOptions = {
  method?: string;
  body?: unknown;
  auth?: boolean;
  retry?: boolean;
};

function apiUrl() {
  return getApiBaseUrl();
}

function isUserFacingMessage(value: string) {
  if (value.length > 160) return false;
  if (/exception|stack|ECONN|ENOENT|prisma|sql/i.test(value)) return false;
  return true;
}

export class ApiError extends Error {
  status: number;
  details: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

async function toApiError(res: Response): Promise<ApiError> {
  let message = `Request failed (${res.status})`;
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

  if (!isUserFacingMessage(message)) {
    if (res.status === 401) message = "Your session expired. Please sign in again.";
    else if (res.status === 403) message = "You don’t have permission to do that.";
    else if (res.status === 404) message = "We couldn’t find that.";
    else if (res.status >= 500) message = "Something went wrong on our side. Try again.";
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
      device: await getDevicePayload(),
    }),
  });

  if (!res.ok) {
    if (res.status === 400 || res.status === 401 || res.status === 403) {
      await tokenStorage.clear();
      return false;
    }
    throw new ApiError("Session refresh is temporarily unavailable", res.status);
  }

  const data = (await res.json()) as AuthTokens;
  await tokenStorage.set(data);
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

  const method = options.method ?? (options.body ? "POST" : "GET");
  const res = await fetch(`${apiUrl()}${path}`, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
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

  if (!res.ok) throw await toApiError(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  async register(input: {
    email: string;
    username: string;
    password: string;
    fullName?: string;
  }) {
    return request<AuthResponse>("/auth/register", {
      method: "POST",
      auth: false,
      body: { ...input, device: await getDevicePayload() },
    });
  },

  usernameBloom() {
    return request<BloomSnapshot>("/auth/username-bloom", { auth: false });
  },

  usernameAvailable(username: string) {
    const q = new URLSearchParams({ username });
    return request<{
      available: boolean;
      reason?: "invalid" | "reserved" | "taken";
      via: "bloom" | "db" | "rules";
    }>(`/auth/username-available?${q}`, { auth: false });
  },

  emailBloom() {
    return request<BloomSnapshot>("/auth/email-bloom", { auth: false });
  },

  emailAvailable(email: string) {
    const q = new URLSearchParams({ email });
    return request<{
      available: boolean;
      reason?: "invalid" | "taken";
      via: "bloom" | "db" | "rules";
    }>(`/auth/email-available?${q}`, { auth: false });
  },

  async login(input: { identifier: string; password: string }) {
    return request<LoginResult>("/auth/login", {
      method: "POST",
      auth: false,
      body: { ...input, device: await getDevicePayload() },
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

  async verifyTwoFactorLogin(input: { preAuthToken: string; code: string }) {
    return request<AuthResponse>("/auth/2fa/verify-login", {
      method: "POST",
      auth: false,
      body: { ...input, device: await getDevicePayload() },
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

  setInvitedBy(username: string) {
    return request<{ recorded: boolean }>("/profiles/me/invited-by", {
      method: "POST",
      body: { username },
    });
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

  async uploadAvatar(uri: string, mimeType = "image/jpeg", fileName = "avatar.jpg") {
    const access = tokenStorage.getAccess();
    const form = new FormData();
    form.append("file", {
      uri,
      type: mimeType,
      name: fileName,
    } as unknown as Blob);

    const res = await fetch(`${apiUrl()}/users/me/avatar`, {
      method: "POST",
      headers: access ? { Authorization: `Bearer ${access}` } : undefined,
      body: form,
    });
    if (!res.ok) throw await toApiError(res);
    return (await res.json()) as SafeUser;
  },

  removeAvatar() {
    return request<SafeUser>("/users/me/avatar", { method: "DELETE" });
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

  listPosts(username: string) {
    return request<PostItem[]>(`/profiles/${encodeURIComponent(username)}/posts`);
  },

  listTaggedPosts(username: string) {
    return request<PostItem[]>(
      `/profiles/${encodeURIComponent(username)}/tagged`,
    );
  },

  listSavedPosts() {
    return request<PostItem[]>("/posts/saved");
  },
};
