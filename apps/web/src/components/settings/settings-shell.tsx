"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { RequireAuth } from "@/components/accounts/require-auth";
import { useAuth } from "@/providers/auth-provider";

type NavItem = { href: string; label: string; exact?: boolean };

const navGroups: { title: string; items: NavItem[] }[] = [
  {
    title: "How you use Zynon",
    items: [
      { href: "/settings/saved", label: "Saved" },
      { href: "/settings/archive", label: "Archive" },
      { href: "/settings/your-activity", label: "Your activity" },
      { href: "/settings/notifications", label: "Notifications" },
      { href: "/settings/time-management", label: "Time management" },
    ],
  },
  {
    title: "Who can see your content",
    items: [
      { href: "/settings/account-privacy", label: "Account privacy" },
      { href: "/settings/close-friends", label: "Close Friends" },
      { href: "/settings/blocked", label: "Blocked" },
      { href: "/settings/story", label: "Story" },
      { href: "/settings/comments", label: "Comments" },
      { href: "/settings/sharing-and-remixes", label: "Sharing and remixes" },
    ],
  },
  {
    title: "How others can interact with you",
    items: [
      {
        href: "/settings/messages-and-story-replies",
        label: "Messages and story replies",
      },
      { href: "/settings/tags-and-mentions", label: "Tags and mentions" },
      { href: "/settings/restricted", label: "Restricted" },
      { href: "/settings/limit-interactions", label: "Limit interactions" },
      { href: "/settings/hidden-words", label: "Hidden Words" },
      { href: "/settings/follow-and-invite", label: "Follow and invite friends" },
    ],
  },
  {
    title: "What you see",
    items: [
      { href: "/settings/favorites", label: "Favorites" },
      { href: "/settings/muted-accounts", label: "Muted accounts" },
      { href: "/settings/content-preferences", label: "Content preferences" },
      { href: "/settings/like-and-share-counts", label: "Like and share counts" },
    ],
  },
  {
    title: "Your app and media",
    items: [
      { href: "/settings/device-permissions", label: "Device permissions" },
      { href: "/settings/archiving-and-downloading", label: "Archiving and downloading" },
      { href: "/settings/accessibility", label: "Accessibility" },
      { href: "/settings/language", label: "Language" },
      { href: "/settings/data-usage", label: "Data usage and media quality" },
      { href: "/settings/website-permissions", label: "Website permissions" },
    ],
  },
  {
    title: "More info and support",
    items: [
      { href: "/settings/help", label: "Help" },
      { href: "/settings/privacy-center", label: "Privacy Center" },
      { href: "/settings/account-status", label: "Account Status" },
      { href: "/settings/about", label: "About" },
    ],
  },
];

export function SettingsShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();

  return (
    <RequireAuth>
      <div className="min-h-dvh bg-white">
        <header className="sticky top-0 z-20 border-b border-[var(--ig-border)] bg-white">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
            <div className="flex items-center gap-4">
              <Link
                href={user ? `/${user.username}` : "/"}
                className="font-[family-name:var(--font-display)] text-2xl tracking-tight"
              >
                Zynon
              </Link>
              <span className="hidden text-sm text-[var(--ig-muted)] sm:inline">
                Settings and activity
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href={user ? `/${user.username}` : "/"}
                className="rounded-lg px-2.5 py-1.5 text-sm text-[var(--ig-muted)] hover:bg-[var(--ig-row-hover)] hover:text-[var(--ig-text)]"
              >
                Profile
              </Link>
              <Link
                href="/accounts"
                className="rounded-lg px-2.5 py-1.5 text-sm text-[var(--ig-muted)] hover:bg-[var(--ig-row-hover)] hover:text-[var(--ig-text)]"
              >
                Accounts Center
              </Link>
              <button
                type="button"
                className="rounded-lg px-2.5 py-1.5 text-sm font-semibold text-[#ed4956] hover:bg-[var(--ig-row-hover)]"
                onClick={() => {
                  void logout().then(() => {
                    window.location.href = "/login";
                  });
                }}
              >
                Log out
              </button>
            </div>
          </div>
        </header>

        <div className="mx-auto grid max-w-6xl gap-0 lg:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="border-r border-[var(--ig-border)] lg:min-h-[calc(100dvh-56px)]">
            <div className="sticky top-14 max-h-[calc(100dvh-56px)] overflow-y-auto px-3 py-4">
              <Link
                href="/settings"
                className={[
                  "mb-3 block rounded-lg px-3 py-2.5 text-[15px] font-semibold",
                  pathname === "/settings"
                    ? "bg-[var(--ig-row-hover)]"
                    : "hover:bg-[var(--ig-row-hover)]",
                ].join(" ")}
              >
                Settings and activity
              </Link>
              <Link
                href="/settings/follow-requests"
                className={[
                  "mb-4 block rounded-lg px-3 py-2 text-sm",
                  pathname === "/settings/follow-requests"
                    ? "bg-[var(--ig-row-hover)] font-semibold"
                    : "text-[var(--ig-muted)] hover:bg-[var(--ig-row-hover)] hover:text-[var(--ig-text)]",
                ].join(" ")}
              >
                Follow requests
              </Link>
              {navGroups.map((group) => (
                <div key={group.title} className="mb-5">
                  <p className="px-3 pb-1.5 text-xs font-semibold uppercase tracking-[0.06em] text-[var(--ig-muted)]">
                    {group.title}
                  </p>
                  <nav className="flex flex-col gap-0.5">
                    {group.items.map((item) => {
                      const active = pathname === item.href;
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          className={[
                            "rounded-lg px-3 py-2 text-sm transition-colors",
                            active
                              ? "bg-[var(--ig-row-hover)] font-semibold text-[var(--ig-text)]"
                              : "text-[var(--ig-text)] hover:bg-[var(--ig-row-hover)]",
                          ].join(" ")}
                        >
                          {item.label}
                        </Link>
                      );
                    })}
                  </nav>
                </div>
              ))}
              <div className="border-t border-[var(--ig-border)] pt-3">
                <p className="px-3 pb-1.5 text-xs font-semibold uppercase tracking-[0.06em] text-[var(--ig-muted)]">
                  Login
                </p>
                <Link
                  href="/accounts"
                  className="block rounded-lg px-3 py-2 text-sm hover:bg-[var(--ig-row-hover)]"
                >
                  Accounts Center
                </Link>
                <button
                  type="button"
                  className="w-full rounded-lg px-3 py-2 text-left text-sm font-semibold text-[#ed4956] hover:bg-[var(--ig-row-hover)]"
                  onClick={() => {
                    void logout().then(() => {
                      window.location.href = "/login";
                    });
                  }}
                >
                  Log out
                </button>
              </div>
            </div>
          </aside>
          <main className="min-w-0 px-4 py-6 md:px-8 md:py-8">{children}</main>
        </div>
      </div>
    </RequireAuth>
  );
}
