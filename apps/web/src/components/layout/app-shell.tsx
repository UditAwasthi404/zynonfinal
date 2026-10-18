"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { api } from "@/lib/api";
import { MsgKeys, setCachedUnread } from "@/lib/message-cache";
import { CacheTTL, cachePeek, cachedQuery } from "@/lib/query-cache";
import { getRealtimeSocket, onRealtime } from "@/lib/socket";
import { useAuth } from "@/providers/auth-provider";
import { Avatar } from "@/components/profile/avatar";
import { NewPostModal } from "@/components/profile/new-post-modal";

type NavKey =
  | "home"
  | "search"
  | "explore"
  | "reels"
  | "notifications"
  | "messages"
  | "create"
  | "profile"
  | "settings";

function NavIcon({ name, active }: { name: NavKey; active?: boolean }) {
  const common = {
    viewBox: "0 0 24 24",
    className: "h-5 w-5",
    fill: "none" as const,
    stroke: "currentColor",
    strokeWidth: active ? 1.9 : 1.6,
  };

  switch (name) {
    case "home":
      return (
        <svg {...common}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-9.5z"
            fill={active ? "currentColor" : "none"}
          />
        </svg>
      );
    case "search":
      return (
        <svg {...common}>
          <circle cx="11" cy="11" r="6.5" />
          <path strokeLinecap="round" d="m16 16 4 4" />
        </svg>
      );
    case "explore":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="m9.2 14.8 5.2-1.6 1.6-5.2-5.2 1.6L9.2 14.8z"
            fill={active ? "currentColor" : "none"}
          />
        </svg>
      );
    case "reels":
      return (
        <svg {...common}>
          <rect x="4" y="3.5" width="16" height="17" rx="3" />
          <path strokeLinecap="round" d="M8 3.5v17M16 3.5v17M4 9h16M4 15h16" />
        </svg>
      );
    case "notifications":
      return (
        <svg {...common}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 1 0-12 0v3.2c0 .5-.2 1-.6 1.4L4 17h5m6 0v1a3 3 0 1 1-6 0v-1m6 0H9"
          />
        </svg>
      );
    case "messages":
      return (
        <svg {...common}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H10l-4 3v-3H6.5A2.5 2.5 0 0 1 4 13.5v-7z"
            fill={active ? "currentColor" : "none"}
          />
        </svg>
      );
    case "create":
      return (
        <svg {...common}>
          <rect x="3.5" y="3.5" width="17" height="17" rx="3" />
          <path strokeLinecap="round" d="M12 8.5v7M8.5 12h7" />
        </svg>
      );
    case "profile":
      return (
        <svg {...common}>
          <circle cx="12" cy="9" r="3.2" fill={active ? "currentColor" : "none"} />
          <path
            strokeLinecap="round"
            d="M6.2 18.8c1.5-2.5 3.5-3.6 5.8-3.6s4.3 1.1 5.8 3.6"
          />
        </svg>
      );
    case "settings":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3" />
          <path
            strokeLinecap="round"
            d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6.2 6.2l1.4 1.4M16.4 16.4l1.4 1.4M17.8 6.2l-1.4 1.4M7.6 16.4l-1.4 1.4"
          />
        </svg>
      );
  }
}

export function AppShell({
  children,
  onCreate,
  wide = false,
}: {
  children: ReactNode;
  onCreate?: () => void;
  wide?: boolean;
}) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const [createOpen, setCreateOpen] = useState(false);
  const [notifUnread, setNotifUnread] = useState(0);
  const [msgUnread, setMsgUnread] = useState(0);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;

    const refreshNotifs = () => {
      void api
        .notificationsUnreadCount()
        .then((r) => {
          if (!cancelled) setNotifUnread(r.count);
        })
        .catch(() => undefined);
    };
    const refreshMessages = () => {
      void cachedQuery(
        MsgKeys.unread,
        () => api.messagesUnreadCount(),
        { ttlMs: CacheTTL.msgUnread, staleWhileRevalidate: true },
      )
        .then((r) => {
          if (!cancelled) {
            setMsgUnread(r.count);
            setCachedUnread(r.count);
          }
        })
        .catch(() => undefined);
    };

    const warmUnread = cachePeek<{ count: number }>(MsgKeys.unread);
    if (warmUnread) setMsgUnread(warmUnread.count);

    refreshNotifs();
    refreshMessages();

    const offNotif = onRealtime("notification:new", () => {
      if (cancelled) return;
      if (pathname.startsWith("/notifications")) {
        refreshNotifs();
        return;
      }
      setNotifUnread((n) => n + 1);
    });

    const offInbox = onRealtime("inbox:updated", (...args: unknown[]) => {
      if (cancelled) return;
      const payload = args[0] as { unreadConversationCount?: number };
      if (typeof payload?.unreadConversationCount === "number") {
        setMsgUnread(payload.unreadConversationCount);
        setCachedUnread(payload.unreadConversationCount);
      } else {
        refreshMessages();
      }
    });

    getRealtimeSocket()?.connect();

    return () => {
      cancelled = true;
      offNotif();
      offInbox();
    };
  }, [user?.id, pathname]);

  if (!user) return <>{children}</>;

  const openCreate = () => {
    if (onCreate) onCreate();
    else setCreateOpen(true);
  };

  const items: {
    key: NavKey;
    href?: string;
    label: string;
    exact?: boolean;
    action?: () => void;
    badge?: number;
  }[] = [
    { key: "home", href: "/", label: "Home", exact: true },
    { key: "search", href: "/search", label: "Search" },
    { key: "explore", href: "/explore", label: "Explore" },
    { key: "reels", href: "/reels", label: "Reels" },
    {
      key: "notifications",
      href: "/notifications",
      label: "Notifications",
      badge: notifUnread,
    },
    {
      key: "messages",
      href: "/messages",
      label: "Messages",
      badge: msgUnread,
    },
    { key: "create", label: "Create", action: openCreate },
    {
      key: "profile",
      href: `/${user.username}`,
      label: "Profile",
      exact: true,
    },
    { key: "settings", href: "/settings", label: "Settings" },
  ];

  function isActive(item: (typeof items)[number]) {
    if (!item.href) return false;
    return item.exact
      ? pathname === item.href
      : pathname.startsWith(item.href);
  }

  return (
    <div className="flex min-h-dvh w-full text-[var(--z-text)]">
      <aside className="sticky top-0 z-20 hidden h-dvh w-[var(--z-sidebar-collapsed)] shrink-0 border-r border-[var(--z-border)] bg-[var(--z-surface)]/90 backdrop-blur-md md:flex xl:w-[var(--z-sidebar)]">
        <nav
          className="flex h-full w-full flex-col px-2 py-5 xl:px-3"
          aria-label="Main"
        >
          <Link
            href="/"
            className="mb-6 flex h-12 items-center justify-center gap-2.5 xl:justify-start xl:px-3"
          >
            <span className="z-mark" aria-hidden>
              Z
            </span>
            <span className="hidden font-display text-[1.35rem] font-bold tracking-[-0.035em] text-[var(--z-text)] xl:inline">
              Zynon
            </span>
          </Link>

          <Link
            href={`/${user.username}`}
            className="mb-5 hidden items-center gap-3 rounded-[var(--z-radius)] px-3 py-2.5 transition-colors hover:bg-[var(--z-hover)] xl:flex"
          >
            <Avatar
              src={user.avatarUrl}
              name={user.fullName || user.username}
              size="sm"
              className="!h-9 !w-9"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">
                {user.fullName || user.username}
              </p>
              <p className="truncate text-xs text-[var(--z-muted)]">
                @{user.username}
              </p>
            </div>
          </Link>

          <ul className="flex flex-1 flex-col gap-0.5">
            {items.map((item) => {
              const active = isActive(item);
              const className = [
                "relative flex h-11 w-full items-center justify-center gap-3 rounded-full px-0 text-sm font-semibold transition-colors xl:justify-start xl:px-3.5",
                active
                  ? "bg-[var(--z-accent-soft)] text-[var(--z-accent)]"
                  : "text-[var(--z-muted)] hover:bg-[var(--z-hover)] hover:text-[var(--z-text)]",
              ].join(" ");

              const content = (
                <>
                  <span className="relative inline-flex h-5 w-5 shrink-0 items-center justify-center">
                    <NavIcon name={item.key} active={active} />
                    {item.badge && item.badge > 0 ? (
                      <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--z-accent)] px-1 text-[10px] font-semibold text-white xl:hidden">
                        {item.badge > 99 ? "99+" : item.badge}
                      </span>
                    ) : null}
                  </span>
                  <span className="hidden truncate xl:inline">{item.label}</span>
                  {item.badge && item.badge > 0 ? (
                    <span className="ml-auto hidden rounded-full bg-[var(--z-accent)] px-1.5 py-0.5 text-[11px] font-semibold text-white xl:inline">
                      {item.badge > 99 ? "99+" : item.badge}
                    </span>
                  ) : null}
                </>
              );

              return (
                <li key={item.key}>
                  {item.action ? (
                    <button
                      type="button"
                      onClick={item.action}
                      className={className}
                      aria-label={item.label}
                    >
                      {content}
                    </button>
                  ) : (
                    <Link
                      href={item.href!}
                      className={className}
                      aria-current={active ? "page" : undefined}
                    >
                      {content}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>

          <button
            type="button"
            className="mt-auto flex h-11 w-full items-center justify-center gap-3 rounded-full text-sm font-medium text-[var(--z-muted)] transition-colors hover:bg-[var(--z-hover)] hover:text-[var(--z-text)] xl:justify-start xl:px-3.5"
            onClick={() => {
              void logout().then(() => {
                window.location.href = "/login";
              });
            }}
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              aria-hidden
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15 12H4m0 0 3-3m-3 3 3 3m7-9h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-3"
              />
            </svg>
            <span className="hidden xl:inline">Log out</span>
          </button>
        </nav>
      </aside>

      <div
        className={[
          "flex min-h-dvh min-w-0 flex-1 flex-col pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] md:pb-0",
          wide ? "overflow-hidden md:h-dvh" : "",
        ].join(" ")}
      >
        {children}
      </div>

      <nav
        className="fixed inset-x-0 bottom-0 z-30 flex h-[calc(3.75rem+env(safe-area-inset-bottom,0px))] items-start justify-around border-t border-[var(--z-border)] bg-[var(--z-surface)]/95 pb-[env(safe-area-inset-bottom,0px)] pt-1.5 backdrop-blur-md md:hidden"
        aria-label="Mobile"
      >
        {items
          .filter((i) => i.key !== "settings")
          .map((item) => {
            const active = isActive(item);
            const isCreate = item.key === "create";
            const className = [
              "relative flex h-11 w-11 items-center justify-center rounded-full transition-colors",
              isCreate
                ? "bg-[var(--z-accent)] text-[var(--z-ink-fg)] shadow-[var(--z-shadow-soft)]"
                : active
                  ? "bg-[var(--z-accent-soft)] text-[var(--z-accent)]"
                  : "text-[var(--z-muted)]",
            ].join(" ");
            if (item.action) {
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-label={item.label}
                  onClick={item.action}
                  className={className}
                >
                  <NavIcon name={item.key} active={active || isCreate} />
                </button>
              );
            }
            return (
              <Link
                key={item.key}
                href={item.href!}
                aria-label={item.label}
                aria-current={active ? "page" : undefined}
                className={className}
              >
                <NavIcon name={item.key} active={active} />
                {item.badge && item.badge > 0 ? (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[var(--z-accent)] ring-2 ring-[var(--z-surface)]" />
                ) : null}
              </Link>
            );
          })}
      </nav>

      {!onCreate ? (
        <NewPostModal
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          onQueued={() => setCreateOpen(false)}
        />
      ) : null}
    </div>
  );
}

export { AppShell as AppHeader };
