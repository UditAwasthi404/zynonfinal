export type SafeUser = {
  id: string;
  email: string;
  username: string;
  fullName: string | null;
  bio: string | null;
  avatarUrl: string | null;
  pronouns?: string | null;
  ctaLabel?: string | null;
  ctaUrl?: string | null;
  accountType?: string;
  verifiedAt?: string | null;
  verificationRequestedAt?: string | null;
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

export type PostMediaItem = {
  url: string;
  mediaType: MediaKind;
  sortOrder: number;
};

export type PostItem = {
  id: string;
  imageUrl: string;
  mediaType?: MediaKind;
  /** Carousel slides when present. */
  media?: PostMediaItem[];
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
  location?: string | null;
  altText?: string | null;
  audioTitle?: string | null;
  audioUrl?: string | null;
  /** width / height of the first media (null on older posts → 4:5 frame) */
  aspectRatio?: number | null;
  remixOfId?: string | null;
  pinnedAt?: string | null;
  isTrialReel?: boolean;
  captionsUrl?: string | null;
  templateId?: string | null;
  scheduledAt?: string | null;
};

export type PostDraft = {
  caption: string | null;
  altText: string | null;
  mediaUrls: string[];
  updatedAt: string;
  createdAt: string;
};

export type StorySticker =
  | { type: "text"; text: string; x?: number; y?: number }
  | { type: "music"; title: string; url?: string; x?: number; y?: number }
  | { type: "mention"; username: string; x?: number; y?: number }
  | {
      type: "poll";
      question: string;
      options: string[];
      x?: number;
      y?: number;
    }
  | { type: "link"; url: string; label?: string; x?: number; y?: number }
  | {
      type: "countdown";
      title: string;
      endsAt: string;
      x?: number;
      y?: number;
    }
  | { type: "add_yours"; prompt: string; x?: number; y?: number };

export type FeedMode = "FOLLOWING" | "FAVORITES" | "LATEST" | "SUGGESTED";

export type FeedPage = {
  items: PostItem[];
  nextCursor: string | null;
  mode?: FeedMode;
};

export type SaveCollection = {
  id: string;
  name: string;
  postsCount: number;
  createdAt: string;
};

export type StoryHighlight = {
  id: string;
  title: string;
  coverUrl: string | null;
  itemsCount: number;
  sortOrder?: number;
};

export type CommentItem = {
  id: string;
  text: string;
  createdAt: string;
  parentId?: string | null;
  author: PostAuthor;
  isOwn: boolean;
  likesCount?: number;
  likedByViewer?: boolean;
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

export type ListedUser = {
  id: string;
  username: string;
  fullName: string | null;
  avatarUrl: string | null;
};

export type GifItem = {
  id: string;
  url: string;
  previewUrl: string;
  kind?: "gif" | "sticker";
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
  | "IMAGE"
  | "MUSIC"
  | "SYSTEM"
  | "CALL"
  | "SNAP";

export type MessageReaction = {
  emoji: string;
  userId: string;
  username: string;
  avatarUrl: string | null;
  isOwn: boolean;
};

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
  forwardedFromId?: string | null;
  /** SNAP only: media/caption are fetched once via openSnap. */
  snap?: { openedAt: string | null; durationMs: number } | null;
  deletedForAll?: boolean;
  reactions?: MessageReaction[];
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
  link?: string | null;
  aggregation?: {
    target: "post" | "story" | "note";
    count: number;
    actors: ChatUser[];
    othersCount: number;
  } | null;
};

export type StoryItem = {
  id: string;
  imageUrl: string;
  mediaType?: MediaKind;
  caption: string | null;
  closeFriendsOnly?: boolean;
  stickers?: StorySticker[];
  ttlHours?: number;
  expiresAt?: string;
  createdAt: string;
  seen: boolean;
  isOwn: boolean;
  user: ChatUser;
  viewsCount?: number;
  likesCount?: number;
  likedByViewer?: boolean;
};

export type InstantAudience = "FOLLOWERS" | "CLOSE_FRIENDS";

export type InstantItem = {
  id: string;
  imageUrl: string;
  caption: string | null;
  audience: InstantAudience;
  createdAt: string;
  expiresAt: string;
  user: ChatUser;
  /** Only on your own instants. */
  viewsCount?: number;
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

export type AudienceOption =
  | "EVERYONE"
  | "FOLLOWERS"
  | "FOLLOWING"
  | "OFF";

export type UserSettings = {
  isPrivate: boolean;
  allowTagsFrom: AudienceOption;
  allowMentionsFrom: AudienceOption;
  allowCommentsFrom: AudienceOption;
  allowMessageRequestsFrom: AudienceOption;
  allowStoryRepliesFrom: AudienceOption;
  showActivityStatus: boolean;
  hideLikeAndViewCounts: boolean;
  similarAccountSuggestions: boolean;
  allowPostSharing: boolean;
  allowRemixes: boolean;
  limitInteractions: boolean;
  notifications: Record<string, boolean>;
  hideReadReceipts?: boolean;
  panicMuteUntil?: string | null;
  quietModeUntil?: string | null;
  captionsEnabled?: boolean;
  takeABreakReminders?: boolean;
  aiAssistEnabled?: boolean;
  feedMode?: FeedMode;
  suggestedFeedEnabled?: boolean;
  reelsFocusLimit?: number | null;
  updatedAt: string;
};

export type FollowRequestItem = {
  id: string;
  createdAt: string;
  user: ChatUser;
};

/** Normalized track from `GET /music/search` (Deezer, iTunes fallback). */
export type MusicSearchItem = {
  /** Namespaced id, e.g. `deezer:3135556` */
  id: string;
  source: "deezer" | "itunes";
  sourceId: string;
  title: string;
  artist: string;
  album: string | null;
  artworkUrl: string | null;
  previewUrl: string | null;
  durationSec: number | null;
  url: string | null;
};
