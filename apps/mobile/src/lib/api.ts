import { API_URL } from "./config";
import { getDevicePayload } from "./device";
import { tokenStorage } from "./storage";
import type {
  AuthResponse,
  AuthTokens,
  ChatMessage,
  CommentItem,
  ConversationThread,
  FeedPage,
  InboxThread,
  LoginResult,
  NotificationItem,
  PostItem,
  ProfileListUser,
  PublicProfile,
  SafeUser,
  PostLikersPage,
  StoryItem,
  StoryPeoplePage,
  StoryTrayGroup,
} from "./types";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function parseError(res: Response) {
  let message = res.statusText || "Request failed";
  try {
    const data = (await res.json()) as { message?: string | string[] };
    if (Array.isArray(data.message)) message = data.message.join(", ");
    else if (typeof data.message === "string") message = data.message;
  } catch {
    /* ignore */
  }
  return new ApiError(message, res.status);
}

let refreshPromise: Promise<boolean> | null = null;

async function refreshTokens() {
  const refreshToken = await tokenStorage.getRefresh();
  if (!refreshToken) return false;
  const res = await fetch(`${API_URL}/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      refreshToken,
      device: await getDevicePayload(),
    }),
  });
  if (!res.ok) {
    await tokenStorage.clear();
    return false;
  }
  const data = (await res.json()) as AuthTokens;
  await tokenStorage.set(data);
  return true;
}

async function request<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    auth?: boolean;
    retry?: boolean;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (options.auth !== false) {
    const access = await tokenStorage.getAccess();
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
    if (await refreshPromise) {
      return request<T>(path, { ...options, retry: false });
    }
  }

  if (!res.ok) throw await parseError(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

async function requestMultipart<T>(
  path: string,
  form: FormData,
  retry = true,
): Promise<T> {
  const headers: Record<string, string> = {};
  const access = await tokenStorage.getAccess();
  if (access) headers.Authorization = `Bearer ${access}`;

  const res = await fetch(`${API_URL}${path}`, {
    method: "POST",
    headers,
    body: form,
  });

  if (res.status === 401 && retry) {
    refreshPromise ??= refreshTokens().finally(() => {
      refreshPromise = null;
    });
    if (await refreshPromise) return requestMultipart<T>(path, form, false);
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

async function signCloudinaryUpload(purpose: CloudinaryPurpose) {
  return request<CloudinarySignResponse>("/media/cloudinary/sign", {
    method: "POST",
    body: { purpose },
  });
}

async function uploadToCloudinary(
  file: { uri: string; name: string; type: string },
  sign: Extract<CloudinarySignResponse, { provider: "cloudinary" }>,
) {
  const form = new FormData();
  form.append("file", {
    uri: file.uri,
    name: file.name,
    type: file.type,
  } as unknown as Blob);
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
    mediaType: (data.resource_type === "video" ? "VIDEO" : "IMAGE") as
      | "IMAGE"
      | "VIDEO",
  };
}

export const api = {
  register(input: {
    email: string;
    username: string;
    password: string;
    fullName?: string;
  }) {
    return getDevicePayload().then((device) =>
      request<AuthResponse>("/auth/register", {
        method: "POST",
        auth: false,
        body: { ...input, device },
      }),
    );
  },

  login(input: { identifier: string; password: string }) {
    return getDevicePayload().then((device) =>
      request<LoginResult>("/auth/login", {
        method: "POST",
        auth: false,
        body: { ...input, device },
      }),
    );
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
    return getDevicePayload().then((device) =>
      request<AuthResponse>("/auth/2fa/verify-login", {
        method: "POST",
        auth: false,
        body: { ...input, device },
      }),
    );
  },

  async logout() {
    const refreshToken = await tokenStorage.getRefresh();
    if (!refreshToken) return { success: true as const };
    return request<{ success: true }>("/auth/logout", {
      method: "POST",
      auth: false,
      body: { refreshToken },
    });
  },

  me() {
    return request<SafeUser>("/auth/me");
  },

  getFeed(opts?: { cursor?: string; limit?: number }) {
    const params = new URLSearchParams();
    if (opts?.cursor) params.set("cursor", opts.cursor);
    if (opts?.limit) params.set("limit", String(opts.limit));
    const q = params.toString();
    return request<FeedPage>(`/posts/feed${q ? `?${q}` : ""}`);
  },

  getExplore(opts?: { cursor?: string; limit?: number }) {
    const params = new URLSearchParams();
    if (opts?.cursor) params.set("cursor", opts.cursor);
    if (opts?.limit) params.set("limit", String(opts.limit));
    const q = params.toString();
    return request<FeedPage>(`/posts/explore${q ? `?${q}` : ""}`);
  },

  async createPost(input: {
    uri: string;
    name?: string;
    type?: string;
    caption?: string;
  }) {
    const mime = input.type ?? "image/jpeg";
    const isVideo = mime.startsWith("video/");
    const file = {
      uri: input.uri,
      name: input.name ?? (isVideo ? "video.mp4" : "photo.jpg"),
      type: mime,
    };

    const sign = await signCloudinaryUpload("posts");
    let imageUrl: string;
    let mediaType: "IMAGE" | "VIDEO";

    if (sign.provider === "cloudinary") {
      const uploaded = await uploadToCloudinary(file, sign);
      imageUrl = uploaded.url;
      mediaType = uploaded.mediaType;
    } else {
      const form = new FormData();
      form.append("file", {
        uri: file.uri,
        name: file.name,
        type: file.type,
      } as unknown as Blob);
      const uploaded = await requestMultipart<{
        imageUrl: string;
        mediaType: "IMAGE" | "VIDEO";
      }>("/posts/upload", form);
      imageUrl = uploaded.imageUrl;
      mediaType = uploaded.mediaType;
    }

    return request<PostItem>("/posts", {
      method: "POST",
      body: {
        imageUrl,
        mediaType,
        caption: input.caption,
      },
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

  deleteComment(postId: string, commentId: string) {
    return request<{ success: true }>(
      `/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`,
      { method: "DELETE" },
    );
  },

  savePost(postId: string) {
    return request<{ saved: true }>(
      `/posts/${encodeURIComponent(postId)}/save`,
      { method: "POST" },
    );
  },

  unsavePost(postId: string) {
    return request<{ saved: false }>(
      `/posts/${encodeURIComponent(postId)}/save`,
      { method: "DELETE" },
    );
  },

  deletePost(postId: string) {
    return request<{ success: true }>(`/posts/${encodeURIComponent(postId)}`, {
      method: "DELETE",
    });
  },

  archivePost(postId: string) {
    return request<{ archived: true }>(
      `/posts/${encodeURIComponent(postId)}/archive`,
      { method: "POST" },
    );
  },

  getProfile(username: string) {
    return request<PublicProfile>(`/profiles/${encodeURIComponent(username)}`);
  },

  getUserPosts(username: string) {
    return request<PostItem[]>(
      `/profiles/${encodeURIComponent(username)}/posts`,
    );
  },

  searchProfiles(q: string) {
    return request<ProfileListUser[]>(
      `/profiles/search?${new URLSearchParams({ q })}`,
    );
  },

  suggestions() {
    return request<ProfileListUser[]>("/profiles/suggestions");
  },

  follow(username: string) {
    return request<{ following: boolean; requested: boolean }>(
      `/profiles/${encodeURIComponent(username)}/follow`,
      { method: "POST" },
    );
  },

  unfollow(username: string) {
    return request<{ following: false }>(
      `/profiles/${encodeURIComponent(username)}/follow`,
      { method: "DELETE" },
    );
  },

  listInbox() {
    return request<InboxThread[]>("/messages/inbox");
  },

  getConversation(id: string) {
    return request<ConversationThread>(
      `/messages/${encodeURIComponent(id)}`,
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
    input: string | { type?: string; text?: string; mediaUrl?: string },
  ) {
    const body = typeof input === "string" ? { text: input } : input;
    return request<ChatMessage>(
      `/messages/${encodeURIComponent(conversationId)}`,
      { method: "POST", body },
    );
  },

  listNotifications(opts?: { cursor?: string }) {
    const params = new URLSearchParams();
    if (opts?.cursor) params.set("cursor", opts.cursor);
    const q = params.toString();
    return request<{ items: NotificationItem[]; nextCursor: string | null }>(
      `/notifications${q ? `?${q}` : ""}`,
    );
  },

  notificationsUnreadCount() {
    return request<{ count: number }>("/notifications/unread-count");
  },

  markNotificationsRead() {
    return request<{ updated: number }>("/notifications/read", {
      method: "PATCH",
      body: {},
    });
  },

  messagesUnreadCount() {
    return request<{ count: number }>("/messages/unread-count");
  },

  storiesTray() {
    return request<StoryTrayGroup[]>("/stories/tray");
  },

  async createStory(input: {
    uri: string;
    name?: string;
    type?: string;
    caption?: string;
    closeFriendsOnly?: boolean;
  }) {
    const mime = input.type ?? "image/jpeg";
    const isVideo = mime.startsWith("video/");
    const file = {
      uri: input.uri,
      name: input.name ?? (isVideo ? "story.mp4" : "story.jpg"),
      type: mime,
    };

    const sign = await signCloudinaryUpload("stories");
    if (sign.provider === "cloudinary") {
      const uploaded = await uploadToCloudinary(file, sign);
      return request<StoryItem>("/stories", {
        method: "POST",
        body: {
          imageUrl: uploaded.url,
          mediaType: uploaded.mediaType,
          caption: input.caption,
          closeFriendsOnly: input.closeFriendsOnly,
        },
      });
    }

    const form = new FormData();
    form.append("image", {
      uri: file.uri,
      name: file.name,
      type: file.type,
    } as unknown as Blob);
    if (input.caption) form.append("caption", input.caption);
    if (input.closeFriendsOnly) form.append("closeFriendsOnly", "true");
    return requestMultipart<StoryItem>("/stories", form);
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

  listPostLikers(postId: string) {
    return request<PostLikersPage>(
      `/posts/${encodeURIComponent(postId)}/likes`,
    );
  },

  sharePost(input: {
    postId: string;
    usernames?: string[];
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
};
