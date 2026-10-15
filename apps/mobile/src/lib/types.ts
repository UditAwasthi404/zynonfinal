export type SafeUser = {
  id: string;
  email: string;
  username: string;
  fullName: string | null;
  bio: string | null;
  avatarUrl: string | null;
  status: string;
  twoFactorEnabled: boolean;
  createdAt: string;
};

export type DevicePayload = {
  deviceId: string;
  name: string;
  platform: "IOS" | "ANDROID" | "WEB" | "UNKNOWN";
  osVersion?: string;
  appVersion: string;
};

export type AuthTokens = {
  accessToken: string;
  refreshToken: string;
  sessionId: string;
  expiresIn: string;
};

export type AuthResponse = AuthTokens & { user: SafeUser };

export type LoginResult =
  | AuthResponse
  | { requiresTwoFactor: true; preAuthToken: string };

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
};

export type FeedPage = { items: PostItem[]; nextCursor: string | null };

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
  isOwnProfile?: boolean;
};

export type PublicProfile = {
  id: string;
  username: string;
  fullName: string | null;
  bio: string | null;
  avatarUrl: string | null;
  postsCount: number;
  followersCount: number;
  followingCount: number;
  isOwnProfile: boolean;
  isFollowing: boolean;
  isPrivate: boolean;
  hasPendingRequest: boolean;
  canViewContent: boolean;
};

export type ChatUser = {
  id: string;
  username: string;
  fullName: string | null;
  avatarUrl: string | null;
};

export type MessageType =
  | "TEXT"
  | "POST_SHARE"
  | "STORY_REPLY"
  | "STORY_SHARE"
  | "VOICE"
  | "GIF"
  | "IMAGE";

export type ChatMessage = {
  id: string;
  type?: MessageType;
  text: string | null;
  mediaUrl?: string | null;
  createdAt: string;
  senderId: string;
  sender?: ChatUser;
  isOwn: boolean;
  conversationId?: string;
  sharedPost?: {
    id: string;
    imageUrl: string;
    mediaType?: MediaKind;
    caption: string | null;
    author: ChatUser;
  } | null;
  sharedStoryId?: string | null;
  sharedStory?: {
    id: string;
    imageUrl: string;
    mediaType?: MediaKind;
    caption: string | null;
    expiresAt?: string | null;
    author: ChatUser;
  } | null;
};

export type InboxThread = {
  id: string;
  kind?: "DIRECT" | "GROUP";
  title?: string | null;
  otherUser: ChatUser | null;
  members?: ChatUser[];
  lastMessage: {
    id: string;
    text: string;
    createdAt: string;
    isOwn: boolean;
  } | null;
  unread: boolean;
  unreadCount: number;
  updatedAt: string;
};

export type ConversationThread = {
  id: string;
  kind?: "DIRECT" | "GROUP";
  title?: string | null;
  status: string;
  isRequest: boolean;
  isRequester: boolean;
  otherUser: ChatUser | null;
  members?: ChatUser[];
  messages: ChatMessage[];
  nextCursor: string | null;
};

export type NotificationItem = {
  id: string;
  type: string;
  preview: string | null;
  readAt: string | null;
  createdAt: string;
  actor: ChatUser;
  postId?: string | null;
};

export type StoryItem = {
  id: string;
  imageUrl: string;
  mediaType?: MediaKind;
  caption: string | null;
  createdAt: string;
  seen: boolean;
  isOwn: boolean;
  user: ChatUser;
  viewsCount?: number;
  likesCount?: number;
  likedByViewer?: boolean;
};

export type StoryPerson = ChatUser & {
  viewedAt?: string;
  likedAt?: string;
};

export type StoryPeoplePage = {
  count: number;
  items: StoryPerson[];
};

export type PostLiker = ChatUser & { likedAt: string };

export type PostLikersPage = {
  count: number;
  items: PostLiker[];
};

export type StoryTrayGroup = {
  user: ChatUser;
  items: StoryItem[];
  hasUnseen: boolean;
};
