"use client";

import { use } from "react";
import { ProfileView } from "@/components/profile/profile-view";

const RESERVED = new Set([
  "login",
  "signup",
  "accounts",
  "api",
  "settings",
  "explore",
  "reels",
  "messages",
  "notifications",
]);

export default function UsernameProfilePage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = use(params);
  const decoded = decodeURIComponent(username).toLowerCase();

  if (RESERVED.has(decoded)) {
    return (
      <div className="flex min-h-dvh items-center justify-center px-4 text-center">
        <div>
          <h1 className="text-2xl font-bold">Page not found</h1>
          <p className="mt-2 text-sm text-[var(--ig-muted)]">
            This path is reserved.
          </p>
        </div>
      </div>
    );
  }

  return <ProfileView username={decoded} />;
}
