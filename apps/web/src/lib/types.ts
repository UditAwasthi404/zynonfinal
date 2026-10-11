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
