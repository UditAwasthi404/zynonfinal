import { API_URL } from "./config";
import { getDevicePayload } from "./device";
import { tokenStorage } from "./storage";
import type {
  AuthResponse,
  AuthTokens,
  ChatMessage,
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
  MusicSearchItem,
  NotificationItem,
  PostDraft,
  PostItem,
  ProfileListUser,
  PublicProfile,
  SafeUser,
  PostLikersPage,
  SaveCollection,
  StoryHighlight,
  StoryItem,
  StoryPeoplePage,
  StorySticker,
  StoryTrayGroup,
  UserSettings,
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

  getExplore(opts?: { cursor?: string; limit?: number }) {
    const params = new URLSearchParams();
    if (opts?.cursor) params.set("cursor", opts.cursor);
    if (opts?.limit) params.set("limit", String(opts.limit));
    const q = params.toString();
    return request<FeedPage>(`/posts/explore${q ? `?${q}` : ""}`);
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

  async createPost(input: {
    uri: string;
    name?: string;
    type?: string;
    /** First media width / height; drives the fixed feed frame. */
    aspectRatio?: number;
    /** Extra carousel slides (cover is `uri`). Max 9 extras → 10 total. */
    extras?: Array<{ uri: string; name?: string; type?: string }>;
    /** Still image used as grid/cover ahead of a video (Reels). */
    coverUri?: { uri: string; name?: string; type?: string };
    caption?: string;
    altText?: string;
    isReel?: boolean;
    alsoOnFeed?: boolean;
    audioTitle?: string;
    audioUrl?: string;
    remixOfId?: string;
    location?: string;
    taggedUsernames?: string[];
    collabUsernames?: string[];
    scheduledAt?: string;
    isTrialReel?: boolean;
    templateId?: string;
    captionsUrl?: string;
    distributionDial?: "REACH_NEW" | "NOTIFY_FOLLOWERS";
    /** Image filter id; applied as Cloudinary transform when available. */
    filter?: string;
    /** Video trim window in seconds (Cloudinary URL transform). */
    trim?: { start: number; end: number };
  }) {
    const { applyCloudinaryFilter } = await import("./media-filters");
    const assets = [
      ...(input.coverUri
        ? [
            {
              uri: input.coverUri.uri,
              name: input.coverUri.name ?? "cover.jpg",
              type: input.coverUri.type ?? "image/jpeg",
            },
          ]
        : []),
      {
        uri: input.uri,
        name: input.name,
        type: input.type ?? "image/jpeg",
      },
      ...(input.extras ?? []).slice(0, input.coverUri ? 8 : 9),
    ];

    const urls: string[] = [];
    let coverType: "IMAGE" | "VIDEO" = "IMAGE";
    const filterId = (input.filter ?? "none") as import("./media-filters").FilterId;

    for (let i = 0; i < assets.length; i++) {
      const asset = assets[i]!;
      const mime = asset.type ?? "image/jpeg";
      const isVideo = mime.startsWith("video/");
      const file = {
        uri: asset.uri,
        name:
          asset.name ??
          (isVideo ? `video-${i}.mp4` : `photo-${i}.jpg`),
        type: mime,
      };
      const sign = await signCloudinaryUpload("posts");
      let url: string;
      let mediaType: "IMAGE" | "VIDEO";
      if (sign.provider === "cloudinary") {
        const uploaded = await uploadToCloudinary(file, sign);
        url = uploaded.url;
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
        url = uploaded.imageUrl;
        mediaType = uploaded.mediaType;
      }
      if (
        mediaType === "VIDEO" &&
        input.trim &&
        input.trim.end > input.trim.start &&
        url.includes("res.cloudinary.com") &&
        url.includes("/upload/")
      ) {
        const so = Math.max(0, Math.floor(input.trim.start));
        const eo = Math.max(so + 1, Math.floor(input.trim.end));
        url = url.replace("/upload/", `/upload/so_${so},eo_${eo}/`);
      }
      if (mediaType === "IMAGE" && filterId !== "none") {
        url = applyCloudinaryFilter(url, filterId);
      }
      urls.push(url);
      if (i === 0) coverType = mediaType;
    }

    // Primary media type: video wins for reels / video posts even if cover still is first
    const hasVideo = assets.some((a) =>
      (a.type ?? "").startsWith("video/"),
    );
    const mediaType = input.isReel || hasVideo ? ("VIDEO" as const) : coverType;

    return request<PostItem>("/posts", {
      method: "POST",
      body: {
        imageUrl: urls[0],
        mediaUrls: urls.length > 1 ? urls : undefined,
        mediaType,
        aspectRatio:
          input.aspectRatio && Number.isFinite(input.aspectRatio)
            ? Math.round(input.aspectRatio * 10000) / 10000
            : undefined,
        caption: input.caption,
        altText: input.altText,
        isReel: input.isReel,
        alsoOnFeed: input.alsoOnFeed,
        audioTitle: input.audioTitle,
        audioUrl: input.audioUrl,
        remixOfId: input.remixOfId,
        location: input.location,
        taggedUsernames: input.taggedUsernames?.length
          ? input.taggedUsernames
          : undefined,
        collabUsernames: input.collabUsernames?.length
          ? input.collabUsernames
          : undefined,
        scheduledAt: input.scheduledAt,
        isTrialReel: input.isTrialReel,
        templateId: input.templateId,
        captionsUrl: input.captionsUrl,
        distributionDial: input.distributionDial,
      },
    });
  },

  /** Deezer search (iTunes fallback) via backend · 30s previews. */
  searchMusic(q: string, limit = 15) {
    const params = new URLSearchParams({ q, limit: String(limit) });
    return request<MusicSearchItem[]>(`/music/search?${params}`);
  },

  /** Copy a preview into Zynon storage → durable audioUrl for the reel. */
  importMusic(source: MusicSearchItem["source"], id: string) {
    return request<{
      track: MusicSearchItem;
      audioUrl: string;
      audioTitle: string;
    }>("/music/import", { method: "POST", body: { source, id } });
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

  postsByPlace(name: string, opts?: { cursor?: string; limit?: number }) {
    const params = new URLSearchParams();
    if (opts?.cursor) params.set("cursor", opts.cursor);
    if (opts?.limit) params.set("limit", String(opts.limit));
    const q = params.toString();
    return request<{
      name: string;
      items: PostItem[];
      nextCursor: string | null;
    }>(`/places/${encodeURIComponent(name)}/posts${q ? `?${q}` : ""}`);
  },

  listLive() {
    return request<
      {
        id: string;
        title: string | null;
        viewerCount: number;
        isPrivate?: boolean;
        host: {
          id: string;
          username: string;
          fullName?: string | null;
          avatarUrl: string | null;
        };
      }[]
    >("/live");
  },

  goLive(input?: {
    title?: string;
    isPrivate?: boolean;
    practice?: boolean;
  }) {
    return request<{
      id: string;
      title: string | null;
      viewerCount: number;
      host: {
        id: string;
        username: string;
        avatarUrl: string | null;
      };
    }>("/live", {
      method: "POST",
      body: input ?? {},
    });
  },

  getLive(id: string) {
    return request<{
      id: string;
      title: string | null;
      status: string;
      viewerCount: number;
      isPrivate: boolean;
      hostId: string;
      host: {
        id: string;
        username: string;
        fullName?: string | null;
        avatarUrl: string | null;
      };
      comments: { id: string; text: string; userId: string; createdAt: string }[];
    }>(`/live/${encodeURIComponent(id)}`);
  },

  joinLive(id: string) {
    return request<{ joined: true; liveId: string }>(
      `/live/${encodeURIComponent(id)}/join`,
      { method: "POST", body: {} },
    );
  },

  endLive(id: string, recordingUrl?: string) {
    return request<{ id: string }>(`/live/${encodeURIComponent(id)}/end`, {
      method: "POST",
      body: { recordingUrl },
    });
  },

  commentLive(id: string, text: string) {
    return request<{ id: string; text: string }>(
      `/live/${encodeURIComponent(id)}/comments`,
      { method: "POST", body: { text } },
    );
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

  recordReelWatch(id: string, durationMs?: number) {
    return request<{ ok: true; focusStop: boolean }>(
      `/reels/${encodeURIComponent(id)}/watch`,
      { method: "POST", body: { durationMs } },
    );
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

  createNote(text: string, music?: { audioTitle?: string; audioUrl?: string }) {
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

  deleteNote(id: string) {
    return request<{ deleted: true }>(`/notes/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },

  registerPushToken(deviceId: string, pushToken: string) {
    return request<{ registered: true }>("/users/me/push-token", {
      method: "POST",
      body: { deviceId, pushToken },
    });
  },

  acceptMessageRequest(conversationId: string) {
    return request<{ status: string }>(
      `/messages/${encodeURIComponent(conversationId)}/accept`,
      { method: "POST" },
    );
  },

  declineMessageRequest(conversationId: string) {
    return request<{ status: string }>(
      `/messages/${encodeURIComponent(conversationId)}/decline`,
      { method: "POST" },
    );
  },

  listMessageRequests() {
    return request<InboxThread[]>("/messages/requests");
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
      `/settings/follow-requests/${encodeURIComponent(requestId)}/accept`,
      { method: "POST" },
    );
  },

  declineFollowRequest(requestId: string) {
    return request<{ success: true }>(
      `/settings/follow-requests/${encodeURIComponent(requestId)}/decline`,
      { method: "POST" },
    );
  },

  listCloseFriends() {
    return request<ListedUser[]>("/settings/close-friends");
  },

  addCloseFriend(username: string) {
    return request<{ closeFriend: true; listId: string }>(
      "/settings/close-friends",
      { method: "POST", body: { username } },
    );
  },

  removeCloseFriend(username: string) {
    return request<{ closeFriend: false }>(
      `/settings/close-friends/${encodeURIComponent(username)}`,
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

  searchGifs(q: string, kind: "gif" | "sticker" = "gif") {
    const params = new URLSearchParams({ q, kind });
    return request<GifItem[]>(`/messages/gifs?${params}`);
  },

  createGroup(title: string, usernames: string[]) {
    return request<ConversationThread>("/messages/groups", {
      method: "POST",
      body: { title, usernames },
    });
  },

  async uploadMessageMedia(
    conversationId: string,
    file: { uri: string; name: string; type: string },
  ) {
    const form = new FormData();
    form.append("file", {
      uri: file.uri,
      name: file.name,
      type: file.type,
    } as unknown as Blob);
    return requestMultipart<{ url: string }>(
      `/messages/${encodeURIComponent(conversationId)}/media`,
      form,
    );
  },

  startCall(conversationId: string, kind: "AUDIO" | "VIDEO" = "AUDIO") {
    return request<{
      id: string;
      status: string;
      kind?: "AUDIO" | "VIDEO";
    }>(`/messages/${encodeURIComponent(conversationId)}/calls`, {
      method: "POST",
      body: { kind },
    });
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

  savePost(postId: string, collectionId?: string | null) {
    return request<{ saved: true }>(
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

  updatePost(
    postId: string,
    input: {
      caption?: string;
      altText?: string | null;
      location?: string | null;
    },
  ) {
    return request<PostItem>(`/posts/${encodeURIComponent(postId)}`, {
      method: "PATCH",
      body: input,
    });
  },

  listCollections() {
    return request<{
      collections: SaveCollection[];
      uncategorizedCount: number;
    }>("/posts/collections");
  },

  createCollection(name: string) {
    return request<SaveCollection>("/posts/collections", {
      method: "POST",
      body: { name },
    });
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

  listSaved(opts?: { collectionId?: string | null }) {
    const params = new URLSearchParams();
    if (opts?.collectionId === null) params.set("collectionId", "");
    else if (opts?.collectionId)
      params.set("collectionId", opts.collectionId);
    const q = params.toString();
    return request<PostItem[]>(`/posts/saved${q ? `?${q}` : ""}`);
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

  /** Posts this user is tagged in (profile Tagged tab). */
  getTaggedPosts(username: string) {
    return request<PostItem[]>(
      `/profiles/${encodeURIComponent(username)}/tagged`,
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
    ttlHours?: number;
    stickers?: StorySticker[];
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
          ttlHours: input.ttlHours,
          stickers: input.stickers,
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
    if (input.ttlHours != null) form.append("ttlHours", String(input.ttlHours));
    if (input.stickers?.length)
      form.append("stickers", JSON.stringify(input.stickers));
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

  forwardMessages(input: {
    messageIds: string[];
    conversationIds?: string[];
    usernames?: string[];
  }) {
    return request<{ forwarded: number; failed: number }>(
      "/messages/forward",
      { method: "POST", body: input },
    );
  },

  uploadSnapMedia(file: { uri: string; name: string; type: string }) {
    const form = new FormData();
    form.append("file", {
      uri: file.uri,
      name: file.name,
      type: file.type,
    } as unknown as Blob);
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

  instantsFeed() {
    return request<InstantItem[]>("/instants/feed");
  },

  myInstants() {
    return request<InstantItem[]>("/instants/mine");
  },

  uploadInstantMedia(file: { uri: string; name: string; type: string }) {
    const form = new FormData();
    form.append("file", {
      uri: file.uri,
      name: file.name,
      type: file.type,
    } as unknown as Blob);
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

  deleteInstant(id: string) {
    return request<{ deleted: true }>(`/instants/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },

  reactToMessage(messageId: string, emoji: string) {
    return request<{ success: true }>(
      `/messages/msg/${encodeURIComponent(messageId)}/react`,
      { method: "POST", body: { emoji } },
    );
  },

  sendTyping(conversationId: string, typing: boolean) {
    return request<{ ok: true }>(
      `/messages/${encodeURIComponent(conversationId)}/typing`,
      { method: "POST", body: { typing } },
    );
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

  // —— Waves 7–16 ——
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

  pinPost(postId: string) {
    return request<PostItem>(`/posts/${encodeURIComponent(postId)}/pin`, {
      method: "POST",
    });
  },

  unpinPost(postId: string) {
    return request<PostItem>(`/posts/${encodeURIComponent(postId)}/pin`, {
      method: "DELETE",
    });
  },

  followHashtag(name: string) {
    return request<{ following: true; name: string }>(
      `/tags/${encodeURIComponent(name)}/follow`,
      { method: "POST" },
    );
  },

  unfollowHashtag(name: string) {
    return request<{ following: false; name: string }>(
      `/tags/${encodeURIComponent(name)}/follow`,
      { method: "DELETE" },
    );
  },

  hashtagFollowState(name: string) {
    return request<{ name: string; following: boolean }>(
      `/tags/${encodeURIComponent(name)}/following`,
    );
  },

  listFollowedHashtags() {
    return request<{ items: Array<{ name: string; followedAt: string }> }>(
      "/tags/following",
    );
  },

  suggestCaption(input: {
    location?: string;
    hashtags?: string[];
    mood?: string;
  }) {
    return request<{ suggestions: string[]; labeledAi: true }>(
      "/ai/caption-suggest",
      { method: "POST", body: input },
    );
  },

  profileQr(username: string) {
    return request<{
      username: string;
      deepLink: string;
      qrPayload: string;
      verified: boolean;
    }>(`/qr/${encodeURIComponent(username)}`);
  },

  requestVerification() {
    return request<{
      requested: true;
      verificationRequestedAt: string | null;
      verified: boolean;
    }>("/users/me/verification-request", { method: "POST" });
  },

  listChannels() {
    return request<
      Array<{
        id: string;
        name: string;
        description: string | null;
        ownerId: string;
      }>
    >("/channels");
  },

  createChannel(input: { name: string; description?: string }) {
    return request<{ id: string; name: string }>("/channels", {
      method: "POST",
      body: input,
    });
  },

  channelMessages(id: string) {
    return request<
      Array<{ id: string; text: string; senderId: string; createdAt: string }>
    >(`/channels/${encodeURIComponent(id)}/messages`);
  },

  channelBroadcast(id: string, text: string) {
    return request<{ id: string }>(
      `/channels/${encodeURIComponent(id)}/broadcast`,
      { method: "POST", body: { text } },
    );
  },

  channelReply(id: string, text: string) {
    return request<{ id: string }>(
      `/channels/${encodeURIComponent(id)}/reply`,
      { method: "POST", body: { text } },
    );
  },

  mapPlaces() {
    return request<{
      places: Array<{
        name: string;
        coverUrl: string;
        postId: string;
        count: number;
      }>;
    }>("/map/places");
  },

  reelTemplates() {
    return request<{
      templates: Array<{
        id: string;
        title: string;
        durationSec: number;
        beats: string[];
      }>;
    }>("/reels/templates");
  },

  listShop(username?: string) {
    const path = username
      ? `/shop/${encodeURIComponent(username)}`
      : "/shop";
    return request<{
      items: Array<{
        id: string;
        title: string;
        priceCents: number;
        currency: string;
        imageUrl: string | null;
        url: string | null;
      }>;
    }>(path);
  },

  createShopProduct(input: {
    title: string;
    priceCents: number;
    description?: string;
    url?: string;
  }) {
    return request<{ id: string }>("/shop", {
      method: "POST",
      body: input,
    });
  },

  scheduleLive(input: { title?: string; startsAt?: string }) {
    return request<{ id: string }>("/live/schedule", {
      method: "POST",
      body: input,
    });
  },

  listHiddenWords() {
    return request<Array<{ id: string; word: string }>>(
      "/settings/hidden-words",
    );
  },

  addHiddenWord(word: string) {
    return request<{ id: string; word: string }>("/settings/hidden-words", {
      method: "POST",
      body: { word },
    });
  },

  removeHiddenWord(word: string) {
    return request<{ removed: true }>(
      `/settings/hidden-words/${encodeURIComponent(word)}`,
      { method: "DELETE" },
    );
  },

  updateProfile(input: {
    fullName?: string;
    bio?: string;
    pronouns?: string | null;
    ctaLabel?: string | null;
    ctaUrl?: string | null;
    accountType?: "PERSONAL" | "CREATOR" | "BUSINESS";
  }) {
    return request<SafeUser>("/users/me", {
      method: "PATCH",
      body: input,
    });
  },
};
