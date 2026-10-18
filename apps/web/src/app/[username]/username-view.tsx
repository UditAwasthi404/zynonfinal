"use client";

import { ProfileView } from "@/components/profile/profile-view";

const RESERVED = new Set([
  "login",
  "signup",
  "accounts",
  "api",
  "settings",
  "explore",
  "reels",
  "live",
  "channels",
  "messages",
  "notifications",
  "search",
  "stories",
  "p",
  "posts",
  "insights",
  "notes",
]);

export function UsernameView({ username }: { username: string }) {
  const decoded = decodeURIComponent(username).toLowerCase();

  if (RESERVED.has(decoded)) {
    return (
      <div className="flex min-h-dvh items-center justify-center px-4 text-center">
        <div>
          <h1 className="text-2xl font-bold">Page not found</h1>
          <p className="mt-2 text-sm text-[var(--z-muted)]">
            This path is reserved.
          </p>
        </div>
      </div>
    );
  }

  return <ProfileView username={decoded} />;
}
