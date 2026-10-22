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

export type SessionDeviceView = {
  id: string;
  current: boolean;
  ipAddress: string | null;
  userAgent: string | null;
  lastActiveAt: string;
  expiresAt: string;
  absoluteExpiresAt: string;
  createdAt: string;
  device: {
    id: string;
    deviceKey: string;
    name: string | null;
    platform: string;
    osVersion: string | null;
    appVersion: string | null;
    lastSeenAt: string;
  };
};

export type AudienceOption = "EVERYONE" | "FOLLOWERS" | "FOLLOWING" | "OFF";

export type FeedMode = "FOLLOWING" | "FAVORITES" | "LATEST" | "SUGGESTED";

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
  feedMode?: FeedMode;
  suggestedFeedEnabled?: boolean;
  reelsFocusLimit?: number | null;
  hideReadReceipts?: boolean;
  panicMuteUntil?: string | null;
  quietModeUntil?: string | null;
  takeABreakReminders?: boolean;
  quietScheduleStart?: number | null;
  quietScheduleEnd?: number | null;
  quietStatusText?: string | null;
  /** Server-computed; read-only. */
  quiet?: QuietState;
  dailyLimitMinutes?: number | null;
  updatedAt: string;
};

export type QuietState = {
  active: boolean;
  reason: "manual" | "schedule" | null;
  until: string | null;
  statusText: string | null;
};

export type AudioPage = {
  audioTitle: string;
  title: string;
  artist: string | null;
  audioUrl: string | null;
  reelsCount: number;
  originalPostId: string | null;
  originalAuthor: { id: string; username: string; fullName: string | null; avatarUrl: string | null } | null;
  items: PostItem[];
};

export type InsightsOverview = {
  days: number;
  postsPublished: number;
  reelsPublished: number;
  totals: {
    views: number;
    reach: number;
    likes: number;
    comments: number;
    saves: number;
    engagement: number;
    followers: number;
    newFollowers: number;
  };
  previous: { views: number; engagement: number; reach: number; newFollowers: number };
  daily: { day: string; views: number; engagement: number; follows: number }[];
  followerSeries: { day: string; total: number }[];
  topPosts: {
    id: string;
    imageUrl: string;
    mediaType: MediaKind;
    isReel: boolean;
    caption: string | null;
    createdAt: string;
    views: number;
    likes: number;
    comments: number;
    saves: number;
    score: number;
  }[];
  bestTimes: {
    heat: number[][];
    top: { weekday: number; hour: number; score: number }[];
    bestHour: number | null;
    basis: number;
  };
  viewTrackingSince: string | null;
};

export type MapCity = { key: string; name: string; state: string; lat: number; lng: number };
export type MapPresenceView = {
  ghost: boolean;
  city: MapCity | null;
  audience: "MUTUALS" | "CLOSE_FRIENDS" | null;
  expiresAt: string | null;
  updatedAt?: string;
};
export type MapFriend = {
  user: { id: string; username: string; fullName: string | null; avatarUrl: string | null };
  city: MapCity;
  updatedAt: string;
};

export type UsageSummary = {
  days: { day: string; seconds: number }[];
  todaySeconds: number;
  averageSeconds: number;
  dailyLimitMinutes: number | null;
};

export type PublicProfile = {
  id: string;
  username: string;
  fullName: string | null;
  bio: string | null;
  avatarUrl: string | null;
  profileMusicTitle: string | null;
  profileMusicArtist: string | null;
  profileMusicVideoId: string | null;
  profileMusicUrl: string | null;
  postsCount: number;
  followersCount: number;
  followingCount: number;
  isOwnProfile: boolean;
  isFollowing: boolean;
  isPrivate: boolean;
  hasPendingRequest: boolean;
  canViewContent: boolean;
  isBlockedByViewer: boolean;
  /** Accounts that joined via this user's invite link. */
  invitesCount?: number;
};

export type FollowRequestItem = {
  id: string;
  createdAt: string;
  user: {
    id: string;
    username: string;
    fullName: string | null;
    avatarUrl: string | null;
  };
};

export type ListedUser = {
  id: string;
  username: string;
  fullName: string | null;
  avatarUrl: string | null;
};

export type ProfileListUser = {
  id: string;
  username: string;
  fullName: string | null;
  avatarUrl: string | null;
  isFollowing: boolean;
  isOwnProfile: boolean;
};

export type PostAuthor = {
  id: string;
  username: string;
  fullName: string | null;
  avatarUrl: string | null;
};

export type MediaKind = "IMAGE" | "VIDEO";

export type ChannelOwner = {
  id: string;
  username: string;
  fullName?: string | null;
  avatarUrl: string | null;
};

export type ChannelSummary = {
  id: string;
  name: string;
  description: string | null;
  membersCount: number;
  muted?: boolean;
  isOwner?: boolean;
  unreadCount?: number;
  owner?: ChannelOwner;
  lastMessage?: { text: string; createdAt: string } | null;
};

export type ChannelCard = {
  id: string;
  name: string;
  description: string | null;
  owner: ChannelOwner;
  membersCount: number;
  joined: boolean;
  isOwner: boolean;
  canJoin: boolean;
};

export type ChannelBroadcast = {
  id: string;
  text: string;
  createdAt: string;
  reactions: Record<string, number>;
  myReaction: string | null;
};

export type ChannelDetail = ChannelCard & {
  muted: boolean;
  reactions: string[];
  messages: ChannelBroadcast[];
};

export type Community = {
  id: string;
  slug: string;
  name: string;
  city: string | null;
  description: string | null;
  kind: string;
  membersCount: number;
  postsCount: number;
  joined: boolean;
  role: string | null;
  recentMembers?: PostAuthor[];
};

export type CommunityPost = {
  id: string;
  text: string;
  imageUrl: string | null;
  createdAt: string;
  author: PostAuthor;
  likesCount: number;
  likedByViewer: boolean;
  canDelete: boolean;
};

export type CollabInvite = {
  id: string;
  postId: string;
  status: string;
  createdAt: string;
  post: {
    id: string;
    imageUrl: string;
    caption: string | null;
    user: PostAuthor;
  };
};

export type PostMediaItem = {
  url: string;
  mediaType: MediaKind;
  sortOrder: number;
};

export type PostItem = {
  /** Author-only: pending scheduled publish time (ISO). */
  scheduledAt?: string | null;
  id: string;
  imageUrl: string;
  mediaType?: MediaKind;
  /** Carousel slides (Z1). Falls back to [{ url: imageUrl }] on older clients. */
  media?: PostMediaItem[];
  caption: string | null;
  altText?: string | null;
  location?: string | null;
  hashtags?: string[];
  taggedUsers?: PostAuthor[];
  createdAt: string;
  author?: PostAuthor;
  likesCount?: number;
  commentsCount?: number;
  likedByViewer?: boolean;
  savedByViewer?: boolean;
  archived?: boolean;
  isOwn?: boolean;
  /** Author is on viewer’s Favorites list */
  fromFavorite?: boolean;
  /** Why this post appears in the ranked feed (Z4) */
  rankReason?: string | null;
  isReel?: boolean;
  /** Visible to the author's followers only. */
  followersOnly?: boolean;
  /** Accepted co-authors ("A and B"). */
  collaborators?: PostAuthor[];
  /** The viewer is an accepted co-author of this post. */
  isCollaborator?: boolean;
  audioTitle?: string | null;
  audioUrl?: string | null;
  /** width / height of the first media (null on older posts → 4:5 frame) */
  aspectRatio?: number | null;
  remixOfId?: string | null;
  distributionDial?: string | null;
  /** Crowd context rated helpful by a mix of people. */
  communityNote?: CommunityNoteShown | null;
  /** Feed poll attached to the post. */
  poll?: PostPoll | null;
};

export type PostPoll = {
  question: string;
  options: { text: string; votes: number }[];
  total: number;
  myVote: number | null;
  endsAt: string;
  closed: boolean;
};

export type CommunityNoteShown = {
  id: string;
  text: string;
  sourceUrl: string | null;
  helpfulCount: number;
};

export type CommunityNoteStatus = "NEEDS_RATINGS" | "SHOWN" | "NOT_HELPFUL";

export type CommunityNotesList = {
  isPostAuthor: boolean;
  canWrite: boolean;
  notes: {
    id: string;
    text: string;
    sourceUrl: string | null;
    status: CommunityNoteStatus;
    helpfulCount: number;
    notHelpfulCount: number;
    createdAt: string;
    isMine: boolean;
    myRating: boolean | null;
    canRate: boolean;
  }[];
};

export type PostDraft = {
  caption: string | null;
  altText: string | null;
  mediaUrls: string[];
  updatedAt: string;
  createdAt: string;
};

export type CollectionCover = { url: string; mediaType?: MediaKind };

export type SaveCollection = {
  id: string;
  name: string;
  postsCount: number;
  createdAt: string;
  /** Up to 4 recent saves for the mosaic cover. */
  covers?: CollectionCover[];
};

export type FeedPage = {
  items: PostItem[];
  nextCursor: string | null;
  mode?: FeedMode;
  caughtUp?: boolean;
};

export type CloseFriendList = {
  id: string;
  name: string;
  membersCount: number;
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
  /** Pinned to the top by the post author. */
  isPinned?: boolean;
  replies?: CommentItem[];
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
  | "MUSIC"
  | "SYSTEM"
  | "CALL"
  | "SNAP";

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

export type ChatUser = {
  id: string;
  username: string;
  fullName: string | null;
  avatarUrl: string | null;
  encryptionPublicKey?: string | null;
};

export type MessageReaction = {
  emoji: string;
  userId: string;
  username: string;
  avatarUrl: string | null;
  isOwn: boolean;
};

export type ReplyPreview = {
  id: string;
  type?: MessageType;
  text: string | null;
  mediaUrl?: string | null;
  unavailable?: boolean;
  sender: ChatUser;
};

export type SharedPostPreview = {
  id: string;
  imageUrl: string;
  mediaType?: MediaKind;
  caption: string | null;
  author: ChatUser;
};

export type SharedStoryPreview = {
  id: string;
  imageUrl: string;
  mediaType?: MediaKind;
  caption: string | null;
  expiresAt?: string | null;
  author: ChatUser;
};

export type ChatMessage = {
  id: string;
  type?: MessageType;
  text: string | null;
  mediaUrl?: string | null;
  durationMs?: number | null;
  clientId?: string | null;
  replyToId?: string | null;
  replyTo?: ReplyPreview | null;
  forwardedFromId?: string | null;
  /** SNAP only: media/caption are fetched once via openSnap. */
  snap?: { openedAt: string | null; durationMs: number } | null;
  deletedForAll?: boolean;
  editedAt?: string | null;
  expiresAt?: string | null;
  vanishMode?: boolean;
  reactions?: MessageReaction[];
  sharedPostId?: string | null;
  sharedPost?: SharedPostPreview | null;
  sharedStoryId?: string | null;
  sharedStory?: SharedStoryPreview | null;
  createdAt: string;
  senderId: string;
  sender?: ChatUser;
  isOwn: boolean;
  conversationId?: string;
};

/** Snapchat-style DM streak (both people messaged on consecutive IST days). */
export type DmStreak = {
  count: number;
  /** No exchange yet today: the streak ends at expiresAt. */
  atRisk: boolean;
  expiresAt: string;
  hoursLeft: number;
  /** You already sent today; waiting on them. */
  waitingOnThem: boolean;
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
  /** Unread messages from this peer (0 when caught up) */
  unreadCount: number;
  updatedAt: string;
  mutedUntil?: string | null;
  pinnedAt?: string | null;
  archivedAt?: string | null;
  streak?: DmStreak | null;
};

export type ConversationThread = {
  id: string;
  kind?: ConversationKind;
  title?: string | null;
  status: ConversationStatus;
  isRequest: boolean;
  isRequester: boolean;
  otherUser: ChatUser | null;
  members?: (ChatUser & {
    role?: string;
    lastReadAt?: string | null;
    lastDeliveredAt?: string | null;
  })[];
  /** When the other person last read this thread */
  peerLastReadAt?: string | null;
  peerLastDeliveredAt?: string | null;
  /** Peer is in quiet mode (accepted 1:1 chats only). */
  peerQuiet?: QuietState | null;
  disappearAfterSec?: number | null;
  vanishMode?: boolean;
  theme?: string | null;
  mutedUntil?: string | null;
  pinnedAt?: string | null;
  archivedAt?: string | null;
  /** My wrapped AES room key for group E2E (iv.ct) */
  e2eKeyWrap?: string | null;
  streak?: DmStreak | null;
  messages: ChatMessage[];
  nextCursor: string | null;
};

export type PresenceState = {
  userId: string;
  online: boolean;
  lastSeenAt: string;
};

export type SecurityCode = {
  code: string;
  verified?: boolean;
};

export type GifItem = {
  id: string;
  url: string;
  previewUrl: string;
  kind?: "gif" | "sticker";
};

/** Live tally for a story poll sticker. */
export type StoryPollResult = {
  stickerIndex: number;
  counts: number[];
  total: number;
  myVote: number | null;
};

/**
 * Placement shared by every story sticker. All values are normalized so a
 * story renders identically at any size: x/y are the sticker centre as a
 * fraction of the 9:16 canvas, scale multiplies the base size (which is
 * expressed in container-width units), rotation is in degrees. Legacy
 * stickers without x/y are stacked in the centre by the viewer.
 */
export type StickerPlacement = {
  x?: number;
  y?: number;
  scale?: number;
  rotation?: number;
};

export type StoryTextStyle = {
  font?: "classic" | "modern" | "serif" | "typewriter" | "strong" | "neon";
  color?: string;
  /** none = plain shadowed text, solid = filled pill, soft = translucent pill */
  bg?: "none" | "solid" | "soft";
  align?: "left" | "center" | "right";
};

export type StorySticker = StickerPlacement &
  (
    | ({ type: "text"; text: string } & StoryTextStyle)
    | {
        type: "music";
        title: string;
        url?: string;
        artist?: string;
        artworkUrl?: string | null;
        variant?: "card" | "chip" | "lyrics";
      }
    | { type: "mention"; username: string }
    | { type: "hashtag"; tag: string }
    | { type: "location"; name: string }
    | { type: "poll"; question: string; options: string[] }
    | { type: "question"; prompt: string }
    | { type: "link"; url: string; label?: string }
    | { type: "emoji"; emoji: string }
    | { type: "gif"; url: string }
    | { type: "time"; label: string }
    | {
        /** Freehand pen strokes; points are normalized [x,y] pairs. */
        type: "drawing";
        strokes: { color: string; width: number; points: number[] }[];
      }
    | {
        /** "Add Yours" chain prompt; rootId = the chain's first story. */
        type: "add_yours";
        prompt: string;
        rootId?: string;
      }
  );

export type AddYoursSummary = {
  rootId: string;
  count: number;
  participants: ChatUser[];
  joined: boolean;
};

export type AddYoursChain = {
  rootId: string;
  prompt: string;
  startedBy: ChatUser | null;
  total: number;
  joined: boolean;
  items: StoryItem[];
};

export type StoryItem = {
  id: string;
  imageUrl: string;
  mediaType?: MediaKind;
  caption: string | null;
  closeFriendsOnly: boolean;
  stickers?: StorySticker[];
  ttlHours?: number;
  expiresAt: string;
  createdAt: string;
  user: ChatUser;
  seen: boolean;
  isOwn: boolean;
  viewsCount?: number;
  likesCount?: number;
  likedByViewer?: boolean;
  addYours?: AddYoursSummary | null;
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

export type NotificationType =
  | "LIKE"
  | "COMMENT"
  | "FOLLOW"
  | "FOLLOW_REQUEST"
  | "FOLLOW_ACCEPT"
  | "MESSAGE"
  | "COLLAB_INVITE"
  | "CHANNEL_POST"
  | "COMMUNITY_POST"
  | "BLEND_INVITE";

export type NotificationActor = {
  id: string;
  username: string;
  fullName: string | null;
  avatarUrl: string | null;
};

export type NotificationLikeAggregation = {
  target: "post" | "story" | "note";
  count: number;
  actors: NotificationActor[];
  othersCount: number;
};

export type NotificationItem = {
  id: string;
  type: NotificationType;
  postId: string | null;
  commentId: string | null;
  conversationId: string | null;
  messageId: string | null;
  preview: string | null;
  /** In-app path for newer types (collab / channel / community). */
  link?: string | null;
  readAt: string | null;
  createdAt: string;
  actor: NotificationActor;
  /** Coalesced likes: "A, B and N others liked your story/post". */
  aggregation?: NotificationLikeAggregation | null;
};

export type NotificationsPage = {
  items: NotificationItem[];
  nextCursor: string | null;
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
  /** ~30s preview (Deezer links are signed and expire — import before saving) */
  previewUrl: string | null;
  durationSec: number | null;
  url: string | null;
  /** @deprecated alias of id */
  videoId: string;
  /** @deprecated alias of artworkUrl */
  thumbnailUrl: string | null;
};
