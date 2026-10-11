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
  updatedAt: string;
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
  isBlockedByViewer: boolean;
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

export type PostItem = {
  id: string;
  imageUrl: string;
  caption: string | null;
  createdAt: string;
};
