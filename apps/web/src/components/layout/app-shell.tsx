"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "@/lib/api";
import { MsgKeys, setCachedUnread } from "@/lib/message-cache";
import { CacheTTL, cachePeek, cachedQuery } from "@/lib/query-cache";
import { getRealtimeSocket, onRealtime } from "@/lib/socket";
import { useAuth } from "@/providers/auth-provider";
import { useTheme } from "@/providers/theme-provider";
import { Avatar } from "@/components/profile/avatar";
import { NewPostModal } from "@/components/profile/new-post-modal";

type NavKey =
  | "home"
  | "explore"
  | "reels"
  | "notifications"
  | "messages"
  | "create"
  | "profile"
  | "more";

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
    case "more":
      return (
        <svg {...common}>
          <circle cx="5" cy="12" r="1.5" fill="currentColor" stroke="none" />
          <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
          <circle cx="19" cy="12" r="1.5" fill="currentColor" stroke="none" />
        </svg>
      );
  }
}

function formatBadge(n: number) {
  return n > 99 ? "99+" : String(n);
}

export function AppShell({
  children,
  onCreate,
  wide = false,
  hideMobileNav = false,
}: {
  children: ReactNode;
  onCreate?: () => void;
  wide?: boolean;
  /** Full-bleed surfaces (Reels) keep a translucent bar but may opt out. */
  hideMobileNav?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const { resolved, toggleTheme } = useTheme();
  const [createOpen, setCreateOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [notifUnread, setNotifUnread] = useState(0);
  const [msgUnread, setMsgUnread] = useState(0);
  const moreRef = useRef<HTMLLIElement>(null);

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

  useEffect(() => {
    if (!moreOpen) return;
    function onDoc(e: MouseEvent) {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMoreOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [moreOpen]);

  // ⌘K / Ctrl+K or "/" opens search (when not typing in a field)
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        router.push("/search");
        return;
      }
      if (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        router.push("/search");
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  if (!user) return <>{children}</>;

  const openCreate = () => {
    if (onCreate) onCreate();
    else setCreateOpen(true);
  };

  type NavItem = {
    key: NavKey;
    href?: string;
    label: string;
    exact?: boolean;
    action?: () => void;
    badge?: number;
  };

  const desktopItems: NavItem[] = [
    { key: "home", href: "/", label: "Home", exact: true },
    { key: "explore", href: "/explore", label: "Explore" },
    { key: "reels", href: "/reels", label: "Reels" },
    {
      key: "messages",
      href: "/messages",
      label: "Messages",
      badge: msgUnread,
    },
    {
      key: "notifications",
      href: "/notifications",
      label: "Notifications",
      badge: notifUnread,
    },
    { key: "create", label: "Create", action: openCreate },
    {
      key: "profile",
      href: `/${user.username}`,
      label: "Profile",
      exact: true,
    },
  ];

  /** Five labeled destinations on phones. */
  const mobileItems: NavItem[] = [
    { key: "home", href: "/", label: "Home", exact: true },
    { key: "reels", href: "/reels", label: "Reels" },
    { key: "create", label: "Create", action: openCreate },
    {
      key: "messages",
      href: "/messages",
      label: "Chats",
      badge: msgUnread,
    },
    {
      key: "profile",
      href: `/${user.username}`,
      label: "Me",
      exact: true,
    },
  ];

  function isActive(item: NavItem) {
    if (!item.href) return false;
    return item.exact
      ? pathname === item.href
      : pathname.startsWith(item.href);
  }

  function onNavActivate(item: NavItem) {
    if (item.action) {
      item.action();
      return;
    }
    if (!item.href) return;
    if (isActive(item)) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      if (item.href === "/") router.refresh();
      return;
    }
    router.push(item.href);
  }

  function renderDesktopItem(item: NavItem) {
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
            <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--z-accent)] px-1 text-[10px] font-semibold text-[var(--z-ink-fg)] xl:hidden">
              {formatBadge(item.badge)}
            </span>
          ) : null}
        </span>
        <span className="hidden truncate xl:inline">{item.label}</span>
        {item.badge && item.badge > 0 ? (
          <span className="ml-auto hidden rounded-full bg-[var(--z-accent)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--z-ink-fg)] xl:inline">
            {formatBadge(item.badge)}
          </span>
        ) : null}
      </>
    );

    if (item.action) {
      return (
        <button
          type="button"
          onClick={item.action}
          className={className}
          aria-label={item.label}
        >
          {content}
        </button>
      );
    }

    return (
      <Link
        href={item.href!}
        className={className}
        aria-current={active ? "page" : undefined}
        onClick={(e) => {
          if (isActive(item)) {
            e.preventDefault();
            onNavActivate(item);
          }
        }}
      >
        {content}
      </Link>
    );
  }

  return (
    <div className="flex min-h-dvh w-full min-w-0 overflow-x-hidden text-[var(--z-text)]">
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

          <ul className="flex flex-1 flex-col gap-0.5">
            {desktopItems.map((item) => (
              <li key={item.key}>{renderDesktopItem(item)}</li>
            ))}

            <li className="relative" ref={moreRef}>
              <button
                type="button"
                onClick={() => setMoreOpen((v) => !v)}
                className={[
                  "relative flex h-11 w-full items-center justify-center gap-3 rounded-full px-0 text-sm font-semibold transition-colors xl:justify-start xl:px-3.5",
                  moreOpen
                    ? "bg-[var(--z-accent-soft)] text-[var(--z-accent)]"
                    : "text-[var(--z-muted)] hover:bg-[var(--z-hover)] hover:text-[var(--z-text)]",
                ].join(" ")}
                aria-expanded={moreOpen}
                aria-haspopup="menu"
                aria-label="More"
              >
                <NavIcon name="more" active={moreOpen} />
                <span className="hidden truncate xl:inline">More</span>
              </button>
              {moreOpen ? (
                <div
                  role="menu"
                  className="absolute bottom-12 left-0 z-40 w-56 overflow-hidden rounded-[var(--z-radius)] border border-[var(--z-border)] bg-[var(--z-surface)] py-1 shadow-[var(--z-shadow)] xl:left-2"
                >
                  {[
                    { href: "/settings/saved", label: "Saved" },
                    { href: "/settings/insights", label: "Insights" },
                    { href: "/settings/archive", label: "Archive" },
                    { href: "/settings", label: "Settings" },
                    { href: "/channels", label: "Channels" },
                    { href: "/notes", label: "Notes" },
                    { href: "/drafts", label: "Drafts" },
                  ].map((row) => (
                    <Link
                      key={row.href}
                      href={row.href}
                      role="menuitem"
                      className="block px-4 py-2.5 text-sm font-medium hover:bg-[var(--z-hover)]"
                      onClick={() => setMoreOpen(false)}
                    >
                      {row.label}
                    </Link>
                  ))}
                  <button
                    type="button"
                    role="menuitem"
                    className="block w-full px-4 py-2.5 text-left text-sm font-medium hover:bg-[var(--z-hover)]"
                    onClick={() => {
                      toggleTheme();
                      setMoreOpen(false);
                    }}
                  >
                    {resolved === "dark" ? "Switch to light" : "Switch to dark"}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="block w-full border-t border-[var(--z-border)] px-4 py-2.5 text-left text-sm font-semibold text-[var(--z-danger)] hover:bg-[var(--z-danger-soft)]"
                    onClick={() => {
                      setMoreOpen(false);
                      if (!window.confirm("Log out of Zynon?")) return;
                      void logout().then(() => {
                        window.location.href = "/login";
                      });
                    }}
                  >
                    Log out
                  </button>
                </div>
              ) : null}
            </li>
          </ul>
        </nav>
      </aside>

      <div
        className={[
          "flex min-h-dvh min-w-0 flex-1 flex-col",
          hideMobileNav
            ? ""
            : "pb-[calc(4.25rem+env(safe-area-inset-bottom,0px))] md:pb-0",
          wide ? "overflow-hidden md:h-dvh" : "",
        ].join(" ")}
      >
        {children}
      </div>

      {!hideMobileNav ? (
        <nav
          className="fixed inset-x-0 bottom-0 z-30 flex h-[calc(4.25rem+env(safe-area-inset-bottom,0px))] items-stretch justify-around border-t border-[var(--z-border)] bg-[var(--z-surface)]/95 pb-[env(safe-area-inset-bottom,0px)] backdrop-blur-md md:hidden"
          aria-label="Mobile"
        >
          {mobileItems.map((item) => {
            const active = isActive(item);
            const isCreate = item.key === "create";
            const className = [
              "relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 pt-1.5 transition-colors",
              isCreate
                ? "text-[var(--z-accent)]"
                : active
                  ? "text-[var(--z-accent)]"
                  : "text-[var(--z-muted)]",
            ].join(" ");

            const iconWrap = isCreate ? (
              <span className="mb-0.5 flex h-10 w-10 items-center justify-center rounded-full bg-[var(--z-accent)] text-[var(--z-ink-fg)] shadow-[var(--z-shadow-soft)]">
                <NavIcon name={item.key} active />
              </span>
            ) : (
              <span className="relative inline-flex h-6 w-6 items-center justify-center">
                <NavIcon name={item.key} active={active} />
                {item.badge && item.badge > 0 ? (
                  <span className="absolute -right-1.5 -top-1 h-2 w-2 rounded-full bg-[var(--z-accent)] ring-2 ring-[var(--z-surface)]" />
                ) : null}
              </span>
            );

            if (item.action) {
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-label={item.label}
                  onClick={item.action}
                  className={className}
                >
                  {iconWrap}
                  <span
                    className={[
                      "max-w-full truncate text-[11px] leading-none",
                      active || isCreate ? "font-bold" : "font-medium",
                    ].join(" ")}
                  >
                    {item.label}
                  </span>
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
                onClick={(e) => {
                  if (isActive(item)) {
                    e.preventDefault();
                    onNavActivate(item);
                  }
                }}
              >
                {iconWrap}
                <span
                  className={[
                    "max-w-full truncate text-[11px] leading-none",
                    active ? "font-bold" : "font-medium",
                  ].join(" ")}
                >
                  {item.label}
                </span>
              </Link>
            );
          })}
        </nav>
      ) : null}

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
