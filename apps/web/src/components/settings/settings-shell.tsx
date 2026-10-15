"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { RequireAuth } from "@/components/accounts/require-auth";
import { AppShell } from "@/components/layout/app-shell";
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
      {
        href: "/settings/archiving-and-downloading",
        label: "Archiving and downloading",
      },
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

function navClass(active: boolean) {
  return [
    "rounded-full px-3 py-2 text-sm transition-colors",
    active
      ? "bg-[var(--z-accent-soft)] font-medium text-[var(--z-accent)]"
      : "text-[var(--z-muted)] hover:bg-[var(--z-hover)] hover:text-[var(--z-text)]",
  ].join(" ");
}

export function SettingsShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { logout } = useAuth();

  return (
    <RequireAuth>
      <AppShell>
        <div className="mx-auto grid min-h-0 w-full max-w-6xl flex-1 lg:grid-cols-[250px_minmax(0,1fr)]">
          <aside className="hidden border-r border-[var(--z-border)] lg:block">
            <div className="sticky top-0 max-h-dvh overflow-y-auto px-3 py-6">
              <Link
                href="/settings"
                className={["mb-1 block", navClass(pathname === "/settings")].join(
                  " ",
                )}
              >
                Settings
              </Link>
              <Link
                href="/settings#appearance"
                className={navClass(false) + " mb-1 block"}
              >
                Theme
              </Link>
              <Link
                href="/settings/follow-requests"
                className={[
                  "mb-5 block",
                  navClass(pathname === "/settings/follow-requests"),
                ].join(" ")}
              >
                Follow requests
              </Link>
              {navGroups.map((group) => (
                <div key={group.title} className="mb-5">
                  <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--z-muted)]">
                    {group.title}
                  </p>
                  <nav className="flex flex-col gap-0.5">
                    {group.items.map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={navClass(pathname === item.href)}
                      >
                        {item.label}
                      </Link>
                    ))}
                  </nav>
                </div>
              ))}
              <div className="border-t border-[var(--z-border)] pt-3">
                <Link href="/accounts" className={["block", navClass(false)].join(" ")}>
                  Accounts Center
                </Link>
                <button
                  type="button"
                  className="mt-0.5 w-full rounded-full px-3 py-2 text-left text-sm text-[var(--z-danger)] hover:bg-[var(--z-danger-soft)]"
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
          <main className="min-w-0 px-4 py-6 pb-20 sm:px-6 md:px-8 md:py-8 md:pb-8">
            {children}
          </main>
        </div>
      </AppShell>
    </RequireAuth>
  );
}
