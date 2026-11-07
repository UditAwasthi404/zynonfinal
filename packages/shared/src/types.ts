/** Shared API contract types (web + mobile). Prefer these over app-local duplicates. */

export type SafeUser = {
  id: string;
  email: string;
  username: string;
  fullName: string | null;
  bio: string | null;
  avatarUrl: string | null;
  status: "ACTIVE" | "DISABLED" | "SUSPENDED" | "DELETED";
  emailVerifiedAt: string | null;
  lastLoginAt: string | null;
  twoFactorEnabled: boolean;
  deletionScheduledAt: string | null;
  encryptionPublicKey?: string | null;
  profileMusicTitle?: string | null;
  profileMusicArtist?: string | null;
  profileMusicVideoId?: string | null;
  profileMusicUrl?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type DevicePlatform = "IOS" | "ANDROID" | "WEB" | "UNKNOWN";

export type DevicePayload = {
  deviceId: string;
  name: string;
  platform: DevicePlatform;
  osVersion?: string;
  appVersion: string;
};

export type AuthTokens = {
  accessToken: string;
  refreshToken: string;
  sessionId: string;
  expiresIn: string;
};

export type AuthResponse = AuthTokens & {
  user: SafeUser;
};

export type LoginChallenge = {
  requiresTwoFactor: true;
  preAuthToken: string;
};

export type LoginResult = AuthResponse | LoginChallenge;

export type PostAuthor = {
  id: string;
  username: string;
  fullName: string | null;
  avatarUrl: string | null;
};

export type MediaKind = "IMAGE" | "VIDEO";

export type PostItem = {
  id: string;
  imageUrl: string;
  mediaType?: MediaKind;
  caption: string | null;
  createdAt: string;
  author?: PostAuthor;
  likesCount?: number;
  commentsCount?: number;
  likedByViewer?: boolean;
  savedByViewer?: boolean;
  archived?: boolean;
  isOwn?: boolean;
  isReel?: boolean;
  /** Optional progressive image extras (filled when media pipeline lands) */
  thumbUrl?: string | null;
  mediumUrl?: string | null;
  blurhash?: string | null;
};

export type FeedPage = {
  items: PostItem[];
  nextCursor: string | null;
};

export type CommentItem = {
  id: string;
  text: string;
  createdAt: string;
  parentId?: string | null;
  author: PostAuthor;
  isOwn: boolean;
  replies?: CommentItem[];
};

export type ProfileListUser = {
  id: string;
  username: string;
  fullName: string | null;
  avatarUrl: string | null;
  isFollowing: boolean;
  isOwnProfile: boolean;
};

export type PublicProfile = {
  id: string;
  username: string;
  fullName: string | null;
  bio: string | null;
  avatarUrl: string | null;
  profileMusicTitle?: string | null;
  profileMusicArtist?: string | null;
  profileMusicVideoId?: string | null;
  profileMusicUrl?: string | null;
  postsCount: number;
  followersCount: number;
  followingCount: number;
  isOwnProfile: boolean;
  isFollowing: boolean;
  isPrivate: boolean;
  hasPendingRequest: boolean;
  canViewContent: boolean;
  isBlockedByViewer: boolean;
  invitesCount?: number;
};

export type ConversationStatus = "ACCEPTED" | "REQUESTED" | "DECLINED";
export type ConversationKind = "DIRECT" | "GROUP";
export type MessageType =
  | "TEXT"
  | "POST_SHARE"
  | "STORY_REPLY"
  | "STORY_SHARE"
  | "VOICE"
  | "GIF"
  | "IMAGE"
  | "MUSIC";

export type ChatUser = {
  id: string;
  username: string;
  fullName: string | null;
  avatarUrl: string | null;
};

export type ChatMessage = {
  id: string;
  type?: MessageType;
  text: string | null;
  mediaUrl?: string | null;
  durationMs?: number | null;
  sharedPostId?: string | null;
  createdAt: string;
  senderId: string;
  sender?: ChatUser;
  isOwn: boolean;
  conversationId?: string;
  /** Client idempotency key echoed by server when provided */
  clientId?: string;
};

export type InboxThread = {
  id: string;
  kind?: ConversationKind;
  title?: string | null;
  status: ConversationStatus;
  otherUser: ChatUser | null;
  members?: ChatUser[];
  lastMessage: {
    id: string;
    type?: MessageType;
    text: string;
    createdAt: string;
    senderId: string;
    isOwn: boolean;
  } | null;
  unread: boolean;
  unreadCount: number;
  updatedAt: string;
};

export type ConversationThread = {
  id: string;
  kind?: ConversationKind;
  title?: string | null;
  status: ConversationStatus;
  isRequest: boolean;
  isRequester: boolean;
  otherUser: ChatUser | null;
  members?: (ChatUser & { role?: string })[];
  peerLastReadAt?: string | null;
  messages: ChatMessage[];
  nextCursor: string | null;
};

export type GifItem = {
  id: string;
  url: string;
  previewUrl: string;
  kind?: "gif" | "sticker";
};

export type StoryItem = {
  id: string;
  imageUrl: string;
  mediaType?: MediaKind;
  caption: string | null;
  closeFriendsOnly: boolean;
  expiresAt: string;
  createdAt: string;
  user: ChatUser;
  seen: boolean;
  isOwn: boolean;
};

export type StoryTrayGroup = {
  user: ChatUser;
  items: StoryItem[];
  hasUnseen: boolean;
};

export type NotificationItem = {
  id: string;
  type:
    | "LIKE"
    | "COMMENT"
    | "FOLLOW"
    | "FOLLOW_REQUEST"
    | "FOLLOW_ACCEPT"
    | "MESSAGE";
  postId: string | null;
  commentId: string | null;
  conversationId: string | null;
  messageId: string | null;
  preview: string | null;
  readAt: string | null;
  createdAt: string;
  actor: {
    id: string;
    username: string;
    fullName: string | null;
    avatarUrl: string | null;
  };
};

/** Delta sync payload — server timestamps only */
export type ChangesSinceResponse = {
  serverTime: string;
  posts: { upserted: PostItem[]; deletedIds: string[] };
  inbox: { upserted: InboxThread[]; deletedIds: string[] };
  notifications: { upserted: NotificationItem[]; deletedIds: string[] };
};
