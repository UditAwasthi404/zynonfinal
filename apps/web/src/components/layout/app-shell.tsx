"use client";

import { NavProgress } from "./nav-progress";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "@/lib/api";
import {
  MSG_UNREAD_EVENT,
  MsgKeys,
  setCachedUnread,
} from "@/lib/message-cache";
import { CacheTTL, cachePeek, cachedQuery } from "@/lib/query-cache";
import { getRealtimeSocket, onRealtime } from "@/lib/socket";
import { useAuth } from "@/providers/auth-provider";
import { useTheme } from "@/providers/theme-provider";
import { setLocale, useHtmlLang, useLocale, useT } from "@/lib/i18n";
import { Avatar } from "@/components/profile/avatar";
import { LazyNewPostModal as NewPostModal } from "@/components/lazy-modals";

type NavKey =
  | "home"
  | "search"
  | "explore"
  | "reels"
  | "messages"
  | "notifications"
  | "create"
  | "profile"
  | "more";

function NavIcon({ name, active }: { name: NavKey; active?: boolean }) {
  const common = {
    viewBox: "0 0 24 24",
    className: "h-[22px] w-[22px]",
    fill: "none" as const,
    stroke: "currentColor",
    strokeWidth: active ? 2.1 : 1.7,
  };

  switch (name) {
    case "home":
      return (
        <svg {...common}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-5.5H10V21H5a1 1 0 0 1-1-1v-9.5z"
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
            d="m9 15 5-1.5L15.5 8 10.5 9.5 9 15z"
            fill={active ? "currentColor" : "none"}
          />
        </svg>
      );
    case "reels":
      return (
        <svg {...common}>
          <rect x="3.5" y="3.5" width="17" height="17" rx="4" />
          <path strokeLinecap="round" d="M9.5 3.5v17M14.5 3.5v17M3.5 9h17M3.5 15h17" />
        </svg>
      );
    case "messages":
      return (
        <svg {...common}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M4 7.5A3.5 3.5 0 0 1 7.5 4h9A3.5 3.5 0 0 1 20 7.5v6a3.5 3.5 0 0 1-3.5 3.5H11l-4.5 3v-3H7.5A3.5 3.5 0 0 1 4 13.5v-6z"
            fill={active ? "currentColor" : "none"}
          />
        </svg>
      );
    case "notifications":
      return (
        <svg {...common}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 21s-6.8-4.4-9.5-8C.8 10.4 1.4 6.8 4.3 5.3A4.8 4.8 0 0 1 12 6.6a4.8 4.8 0 0 1 7.7-1.3c2.9 1.5 3.5 5.1 1.8 7.7C18.8 16.6 12 21 12 21z"
            fill={active ? "currentColor" : "none"}
          />
        </svg>
      );
    case "create":
      return (
        <svg {...common} strokeWidth={2.2}>
          <path strokeLinecap="round" d="M12 7v10M7 12h10" />
        </svg>
      );
    case "profile":
      return (
        <svg {...common}>
          <circle cx="12" cy="9" r="3.2" fill={active ? "currentColor" : "none"} />
          <path strokeLinecap="round" d="M6.2 18.5c1.4-2.4 3.4-3.5 5.8-3.5s4.4 1.1 5.8 3.5" />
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
}: {
  children: ReactNode;
  onCreate?: () => void;
  wide?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const { toggleTheme } = useTheme();
  const t = useT();
  const locale = useLocale();
  useHtmlLang();
  const [createOpen, setCreateOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [notifUnread, setNotifUnread] = useState(0);
  const [msgUnread, setMsgUnread] = useState(0);
  const moreRef = useRef<HTMLDivElement>(null);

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
      void cachedQuery(MsgKeys.unread, () => api.messagesUnreadCount(), {
        ttlMs: CacheTTL.msgUnread,
        staleWhileRevalidate: true,
      })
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

    const onLocalUnread = (e: Event) => {
      const n = (e as CustomEvent<number>).detail;
      if (!cancelled && typeof n === "number") setMsgUnread(n);
    };
    window.addEventListener(MSG_UNREAD_EVENT, onLocalUnread);

    getRealtimeSocket()?.connect();
    return () => {
      cancelled = true;
      offNotif();
      offInbox();
      window.removeEventListener(MSG_UNREAD_EVENT, onLocalUnread);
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
      }
      if (e.key === "/" && !typing) {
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

  const items: NavItem[] = [
    { key: "home", href: "/", label: t("Home"), exact: true },
    { key: "search", href: "/search", label: t("Search") },
    { key: "explore", href: "/explore", label: t("Explore") },
    { key: "reels", href: "/reels", label: t("Reels") },
    { key: "messages", href: "/messages", label: t("Messages"), badge: msgUnread },
    {
      key: "notifications",
      href: "/notifications",
      label: t("Notifications"),
      badge: notifUnread,
    },
  ];

  const mobileItems: NavItem[] = [
    { key: "home", href: "/", label: t("Home"), exact: true },
    { key: "search", href: "/search", label: t("Search") },
    { key: "create", label: t("Create"), action: openCreate },
    { key: "reels", href: "/reels", label: t("Reels") },
    { key: "profile", href: `/${user.username}`, label: t("You"), exact: true },
  ];

  function isActive(item: NavItem) {
    if (!item.href) return false;
    return item.exact
      ? pathname === item.href
      : pathname.startsWith(item.href);
  }

  function onActiveTap(item: NavItem) {
    if (item.href === "/") {
      window.scrollTo({ top: 0, behavior: "smooth" });
      router.refresh();
    }
  }

  return (
    <div className="min-h-dvh w-full text-[var(--z-text)]">
      <a href="#z-content" className="z-skip-link">
        {t("Skip to content")}
      </a>
      <aside className="z-rail" aria-label="Main">
        <div className="flex flex-col gap-6">
          <Link href="/" className="flex items-center gap-2.5 px-2 one-press">
            <span className="z-mark" aria-hidden>
              Z
            </span>
            <span className="z-logo text-[22px]">Zynon</span>
          </Link>

          <nav className="flex flex-col gap-1">
            {items.map((item) => {
              const active = isActive(item);
              return (
                <Link
                  key={item.key}
                  href={item.href!}
                  className="z-rail-item"
                  data-active={active || undefined}
                  aria-current={active ? "page" : undefined}
                  onClick={(e) => {
                    if (active) {
                      e.preventDefault();
                      onActiveTap(item);
                    }
                  }}
                >
                  <span className="relative">
                    <NavIcon name={item.key} active={active} />
                    {item.badge && item.badge > 0 ? (
                      <span className="absolute -right-2 -top-1.5 flex h-[16px] min-w-[16px] items-center justify-center rounded-full bg-[var(--z-like)] px-1 text-[9px] font-bold text-[var(--z-ink-fg)]">
                        {formatBadge(item.badge)}
                      </span>
                    ) : null}
                  </span>
                  <span>{item.label}</span>
                </Link>
              );
            })}

            <button
              type="button"
              onClick={openCreate}
              className="z-rail-create"
            >
              <NavIcon name="create" />
              <span>{t("Create")}</span>
            </button>

            <Link
              href={`/${user.username}`}
              className="z-rail-item"
              data-active={
                pathname === `/${user.username}` ? true : undefined
              }
            >
              <Avatar
                src={user.avatarUrl}
                name={user.username}
                size="sm"
                className="!h-8 !w-8 ring-2 ring-[var(--z-like)]"
              />
              <span>{t("Profile")}</span>
            </Link>
          </nav>
        </div>

        <div className="relative flex flex-col gap-1 pt-4" ref={moreRef}>
          <Link
            href="/settings"
            className="z-rail-item justify-between"
          >
            <div className="min-w-0 text-left">
              <p className="truncate text-[12px] font-semibold text-[var(--z-text)]">
                {user.fullName || user.username}
              </p>
              <p className="truncate text-[11px] text-[var(--z-muted)]">
                @{user.username}
              </p>
            </div>
            <NavIcon name="more" />
          </Link>
          <button
            type="button"
            className="z-rail-item"
            onClick={() => setMoreOpen((v) => !v)}
            aria-expanded={moreOpen}
          >
            <NavIcon name="more" active={moreOpen} />
            <span>{t("More")}</span>
          </button>
          {moreOpen ? (
            <div
              role="menu"
              className="absolute bottom-14 left-0 z-50 w-56 overflow-hidden rounded-xl border border-[var(--z-border)] bg-[var(--z-surface)] py-1.5 shadow-[var(--z-shadow)] z-scale-in"
            >
              {[
                { href: "/settings", label: t("Settings") },
                { href: "/settings/saved", label: t("Saved") },
                { href: "/channels", label: t("Channels") },
                { href: "/communities", label: t("Campus") },
                { href: "/real", label: t("Real (two-sided photo)") },
                { href: "/poll", label: t("Poll") },
                { href: "/blend", label: t("Blend") },
                { href: "/map", label: t("Friend map") },
                { href: "/notes", label: t("Notes") },
                { href: "/drafts", label: t("Drafts") },
              ].map((row) => (
                <Link
                  key={row.href}
                  href={row.href}
                  role="menuitem"
                  className="block px-4 py-2.5 text-[13px] font-medium hover:bg-[var(--z-hover)]"
                  onClick={() => setMoreOpen(false)}
                >
                  {row.label}
                </Link>
              ))}
              <button
                type="button"
                role="menuitem"
                className="block w-full px-4 py-2.5 text-left text-[13px] font-medium hover:bg-[var(--z-hover)]"
                onClick={() => {
                  toggleTheme();
                  setMoreOpen(false);
                }}
              >
                {t("Appearance")}
              </button>
              <button
                type="button"
                role="menuitem"
                className="flex w-full items-center justify-between px-4 py-2.5 text-left text-[13px] font-medium hover:bg-[var(--z-hover)]"
                onClick={() => {
                  setLocale(locale === "hi" ? "en" : "hi");
                  setMoreOpen(false);
                }}
              >
                <span>{t("Language")}</span>
                <span className="z-lang-toggle text-[12px] text-[var(--z-muted)]">
                  {locale === "hi" ? "हिन्दी → English" : "English → हिन्दी"}
                </span>
              </button>
              <div className="my-1 border-t border-[var(--z-border)]" />
              <button
                type="button"
                role="menuitem"
                className="block w-full px-4 py-2.5 text-left text-[13px] font-semibold text-[var(--z-danger)] hover:bg-[var(--z-danger-soft)]"
                onClick={() => {
                  setMoreOpen(false);
                  void logout().then(() => {
                    window.location.href = "/login";
                  });
                }}
              >
                {t("Log out")}
              </button>
            </div>
          ) : null}
        </div>
      </aside>

      <div
        className={[
          "min-h-dvh pb-[calc(72px+env(safe-area-inset-bottom,0px))] md:pl-[var(--z-sidebar)] md:pb-0",
          wide ? "overflow-hidden" : "",
        ].join(" ")}
      >
        {pathname === "/" ? (
          <header className="sticky top-0 z-30 flex h-12 items-center justify-between border-b border-[var(--z-border)] bg-[color-mix(in_srgb,var(--z-bg)_88%,transparent)] px-4 backdrop-blur-md md:hidden">
            <Link href="/" className="z-logo text-[22px]" aria-label="Zynon home">
              Zynon
            </Link>
            <div className="flex items-center gap-1">
              {(
                [
                  { key: "notifications", href: "/notifications", label: t("Notifications"), badge: notifUnread },
                  { key: "messages", href: "/messages", label: t("Messages"), badge: msgUnread },
                ] as const
              ).map((it) => (
                <Link
                  key={it.key}
                  href={it.href}
                  aria-label={
                    it.badge ? `${it.label} (${it.badge} unread)` : it.label
                  }
                  className="relative flex h-10 w-10 items-center justify-center text-[var(--z-text)]"
                >
                  <NavIcon name={it.key} />
                  {it.badge ? (
                    <span className="absolute right-1 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--z-like)] px-1 text-[10px] font-bold leading-none text-[var(--z-ink-fg)]">
                      {it.badge > 99 ? "99+" : it.badge}
                    </span>
                  ) : null}
                </Link>
              ))}
            </div>
          </header>
        ) : null}
        <div id="z-content" tabIndex={-1} className="z-route-in outline-none">
          {children}
        </div>
        <NavProgress />
      </div>

      <nav className="z-mobile-nav" aria-label="Primary">
        {mobileItems.map((item) => {
          const active = isActive(item);
          if (item.action) {
            return (
              <button
                key={item.key}
                type="button"
                aria-label={item.label}
                onClick={item.action}
                className="flex flex-1 items-center justify-center"
              >
                <span
                  className="flex h-9 w-11 items-center justify-center rounded-[12px] text-[var(--z-bg)] shadow-md transition-transform active:scale-90"
                  style={{ background: "var(--z-create-grad)" }}
                >
                  <NavIcon name="create" />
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
              className={[
                "flex flex-1 items-center justify-center",
                active ? "text-[var(--z-text)]" : "text-[var(--z-muted)]",
              ].join(" ")}
              onClick={(e) => {
                if (active) {
                  e.preventDefault();
                  onActiveTap(item);
                }
              }}
            >
              {item.key === "profile" ? (
                <Avatar
                  src={user.avatarUrl}
                  name={user.username}
                  size="sm"
                  className={[
                    "!h-6 !w-6",
                    active ? "ring-2 ring-[var(--z-like)]" : "",
                  ].join(" ")}
                />
              ) : (
                <NavIcon name={item.key} active={active} />
              )}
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
