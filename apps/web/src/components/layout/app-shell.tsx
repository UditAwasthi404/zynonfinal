"use client";

import { NavProgress } from "./nav-progress";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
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
import { CreateFlow } from "@/components/create/create-flow";
import { ZynonMark } from "@/components/ui/zynon-mark";
import { Link002 } from "@/components/ui/skiper-ui/skiper40";
import { CommandPalette } from "@/components/command/command-palette";
import { ShortcutsHelp, useGlobalShortcuts } from "@/components/command/use-shortcuts";
import { inviteUrl } from "@/lib/invite";
import { toast } from "@/components/ui/toaster";
import { MagneticWrap } from "@/components/ui/animmaster/animmaster-effects";

type NavKey =
  | "home"
  | "search"
  | "explore"
  | "reels"
  | "messages"
  | "notifications"
  | "create"
  | "profile"
  | "more"
  | "saved"
  | "notes"
  | "map"
  | "channels"
  | "campus"
  | "blend"
  | "drafts"
  | "insights"
  | "archive"
  | "favorites"
  | "poll"
  | "real"
  | "help"
  | "activity"
  | "closeFriends";

function NavIcon({ name, active }: { name: NavKey; active?: boolean }) {
  const common = {
    viewBox: "0 0 24 24",
    className: "h-[22px] w-[22px]",
    fill: "none" as const,
    stroke: "currentColor",
    strokeWidth: active ? 2.1 : 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };

  switch (name) {
    case "home":
      return (
        <svg {...common}>
          <path
            d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-5.5H10V21H5a1 1 0 0 1-1-1v-9.5z"
            fill={active ? "currentColor" : "none"}
          />
        </svg>
      );
    case "search":
      return (
        <svg {...common}>
          <circle cx="11" cy="11" r="6.5" />
          <path d="m16 16 4 4" />
        </svg>
      );
    case "explore":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path
            d="m9 15 5-1.5L15.5 8 10.5 9.5 9 15z"
            fill={active ? "currentColor" : "none"}
          />
        </svg>
      );
    case "reels":
      return (
        <svg {...common}>
          <rect x="3.5" y="3.5" width="17" height="17" rx="4" />
          <path d="M9.5 3.5v17M14.5 3.5v17M3.5 9h17M3.5 15h17" />
        </svg>
      );
    case "messages":
      return (
        <svg {...common}>
          <path
            d="M4 7.5A3.5 3.5 0 0 1 7.5 4h9A3.5 3.5 0 0 1 20 7.5v6a3.5 3.5 0 0 1-3.5 3.5H11l-4.5 3v-3H7.5A3.5 3.5 0 0 1 4 13.5v-6z"
            fill={active ? "currentColor" : "none"}
          />
        </svg>
      );
    case "notifications":
      return (
        <svg {...common}>
          <path
            d="M12 21s-6.8-4.4-9.5-8C.8 10.4 1.4 6.8 4.3 5.3A4.8 4.8 0 0 1 12 6.6a4.8 4.8 0 0 1 7.7-1.3c2.9 1.5 3.5 5.1 1.8 7.7C18.8 16.6 12 21 12 21z"
            fill={active ? "currentColor" : "none"}
          />
        </svg>
      );
    case "create":
      return (
        <svg {...common} strokeWidth={2.2}>
          <path d="M12 7v10M7 12h10" />
        </svg>
      );
    case "profile":
      return (
        <svg {...common}>
          <circle cx="12" cy="9" r="3.2" fill={active ? "currentColor" : "none"} />
          <path d="M6.2 18.5c1.4-2.4 3.4-3.5 5.8-3.5s4.4 1.1 5.8 3.5" />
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
    case "saved":
      return (
        <svg {...common}>
          <path
            d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z"
            fill={active ? "currentColor" : "none"}
          />
        </svg>
      );
    case "notes":
      return (
        <svg {...common}>
          <path d="M7 4h7l4 4v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z" />
          <path d="M14 4v4h4M9 12h6M9 16h4" />
        </svg>
      );
    case "map":
      return (
        <svg {...common}>
          <path d="M12 21s7-5.2 7-11a7 7 0 1 0-14 0c0 5.8 7 11 7 11z" />
          <circle cx="12" cy="10" r="2.2" />
        </svg>
      );
    case "channels":
      return (
        <svg {...common}>
          <path d="M3 11v2a2 2 0 0 0 2 2h1l6 4V5L6 9H5a2 2 0 0 0-2 2z" />
          <path d="M15 9.5a4 4 0 0 1 0 5M17.5 7a7 7 0 0 1 0 10" />
        </svg>
      );
    case "campus":
      return (
        <svg {...common}>
          <path d="M2 9l10-5 10 5-10 5L2 9z" />
          <path d="M6 11.5v4.5c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5M22 9v6" />
        </svg>
      );
    case "blend":
      return (
        <svg {...common}>
          <circle cx="9" cy="12" r="5" />
          <circle cx="15" cy="12" r="5" />
        </svg>
      );
    case "drafts":
      return (
        <svg {...common}>
          <path d="M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4" />
        </svg>
      );
    case "insights":
      return (
        <svg {...common}>
          <path d="M4 19V9M12 19V5M20 19v-7M3 19h18" />
        </svg>
      );
    case "archive":
      return (
        <svg {...common}>
          <path d="M4 7h16v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7zM3 4h18v3H3zM10 12h4" />
        </svg>
      );
    case "favorites":
      return (
        <svg {...common}>
          <path
            d="m12 3 2.6 5.7 6.2.7-4.6 4.2 1.3 6.1L12 16.9 6.5 19.7l1.3-6.1L3.2 9.4l6.2-.7L12 3z"
            fill={active ? "currentColor" : "none"}
          />
        </svg>
      );
    case "poll":
      return (
        <svg {...common}>
          <path d="M4 19V9M12 19V5M20 19v-7M3 19h18" />
        </svg>
      );
    case "real":
      return (
        <svg {...common}>
          <path d="M13 2 4 14h7l-1 8 10-14h-7z" fill={active ? "currentColor" : "none"} />
        </svg>
      );
    case "help":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M9.5 9.5a2.5 2.5 0 1 1 3.7 2.2c-.8.5-1.2 1-1.2 2M12 17h.01" />
        </svg>
      );
    case "activity":
      return (
        <svg {...common}>
          <path d="M4 14h3l2-6 3 10 2-6h4" />
        </svg>
      );
    case "closeFriends":
      return (
        <svg {...common}>
          <circle cx="9" cy="8" r="3" />
          <circle cx="17" cy="9" r="2.5" />
          <path d="M3 19c0-3 2.5-5 6-5s6 2 6 5M15 14.5c2.2.3 4 1.8 4 4.5" />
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
  const [paletteOpen, setPaletteOpen] = useState(false);
  const openPalette = useCallback(() => setPaletteOpen((v) => !v), []);
  const navigate = useCallback((href: string) => router.push(href), [router]);
  const { helpOpen, setHelpOpen } = useGlobalShortcuts({
    onPalette: openPalette,
    onNavigate: navigate,
  });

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
      // Cmd/Ctrl+K is owned by the command palette (useGlobalShortcuts).
      if (e.key === "/" && !typing) {
        e.preventDefault();
        router.push("/search");
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  if (!user) return <>{children}</>;

  const launchCreate = () => {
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
    { key: "reels", href: "/reels", label: t("Reels") },
    { key: "messages", href: "/messages", label: t("Messages"), badge: msgUnread },
    {
      key: "notifications",
      href: "/notifications",
      label: t("Notifications"),
      badge: notifUnread,
    },
    { key: "saved", href: "/settings/saved", label: t("Saved") },
  ];

  const messagesHubPaths = [
    "/messages",
    "/notes",
    "/channels",
    "/map",
    "/communities",
    "/blend",
  ];

  type MoreLink = { href: string; label: string; key: NavKey };
  const moreSections: { title: string; links: MoreLink[] }[] = [
    {
      title: t("Create"),
      links: [
        { href: "/real", label: t("Real"), key: "real" },
        { href: "/poll", label: t("Poll"), key: "poll" },
        { href: "/drafts", label: t("Drafts"), key: "drafts" },
      ],
    },
    {
      title: t("Social"),
      links: [
        { href: "/settings/close-friends", label: t("Close friends"), key: "closeFriends" },
        { href: "/settings/favorites", label: t("Favorites"), key: "favorites" },
      ],
    },
    {
      title: t("Your stuff"),
      links: [
        { href: "/settings/saved", label: t("Saved"), key: "saved" },
        { href: "/settings/archive", label: t("Archive"), key: "archive" },
        { href: "/settings/insights", label: t("Insights"), key: "insights" },
        { href: "/settings/your-activity", label: t("Your activity"), key: "activity" },
        { href: "/settings/time-management", label: t("Time management"), key: "activity" },
      ],
    },
    {
      title: t("Account"),
      links: [
        { href: "/settings", label: t("Settings"), key: "more" },
        { href: "/settings/help", label: t("Help"), key: "help" },
        { href: "/settings/about", label: t("About"), key: "explore" },
        { href: "/roadmap", label: t("Roadmap"), key: "insights" },
      ],
    },
  ];

  const mobileItems: NavItem[] = [
    { key: "home", href: "/", label: t("Home"), exact: true },
    { key: "search", href: "/search", label: t("Search") },
    { key: "create", label: t("Create"), action: launchCreate },
    { key: "reels", href: "/reels", label: t("Reels") },
    { key: "profile", href: `/${user.username}`, label: t("You"), exact: true },
  ];

  function isActive(item: NavItem) {
    if (!item.href) return false;
    if (item.key === "messages") {
      return messagesHubPaths.some((p) =>
        p === "/messages" ? pathname.startsWith(p) : pathname === p || pathname.startsWith(`${p}/`),
      );
    }
    if (item.key === "search") {
      return pathname.startsWith("/search") || pathname.startsWith("/explore");
    }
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
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        actions={[
          { label: "Create post", hint: "Photo, video, poll", keywords: "new upload", run: () => launchCreate() },
          { label: "Toggle dark mode", keywords: "theme light", run: toggleTheme },
          { label: "Answer today’s prompt", keywords: "daily question challenge", run: () => router.push("/prompt") },
          { label: "Schedule a post", hint: "Pick a time in the composer", keywords: "later queue publish", run: () => launchCreate() },
          {
            label: "Copy my invite link",
            keywords: "invite friends referral share",
            run: () => {
              if (!user) return;
              void navigator.clipboard
                ?.writeText(inviteUrl(user.username))
                .then(() => toast.message("Invite link copied", 1800))
                .catch(() => router.push("/settings/follow-and-invite"));
            },
          },
          { label: "Edit interests & onboarding", keywords: "setup college interests", run: () => router.push("/setup") },
          { label: "Find my college", keywords: "campus community classmates", run: () => router.push("/communities") },
          { label: "Keyboard shortcuts", keywords: "help keys", run: () => setHelpOpen(true) },
          { label: "Log out", keywords: "sign out", run: () => void logout() },
        ]}
      />
      <ShortcutsHelp open={helpOpen} onClose={() => setHelpOpen(false)} />
      <a href="#z-content" className="z-skip-link">
        {t("Skip to content")}
      </a>
      <aside
        className="z-rail"
        aria-label="Main"
        data-expanded={moreOpen || undefined}
        data-compact={wide || undefined}
      >
        <Link href="/" className="z-rail-brand one-press" aria-label="Zynon home">
          <ZynonMark className="z-rail-brand-mark" />
          <span className="z-rail-brand-full z-logo text-[21px] tracking-[-0.02em] normal-case">
            <ZynonMark className="h-6 w-6 shrink-0" />
            <span>Zynon</span>
          </span>
        </Link>

        <nav className="z-rail-nav">
          {items.map((item) => {
            const active = isActive(item);
            return (
              <Link
                key={item.key}
                href={item.href!}
                className="z-rail-item"
                title={item.label}
                data-active={active || undefined}
                aria-current={active ? "page" : undefined}
                aria-label={item.label}
                onClick={(e) => {
                  if (active) {
                    e.preventDefault();
                    onActiveTap(item);
                  }
                }}
              >
                <span className="z-rail-icon">
                  <NavIcon name={item.key} active={active} />
                  {item.badge && item.badge > 0 ? (
                    <span className="absolute -right-2 -top-1.5 flex h-[16px] min-w-[16px] items-center justify-center rounded-full bg-[var(--z-like)] px-1 text-[9px] font-bold text-[var(--z-ink-fg)]">
                      {formatBadge(item.badge)}
                    </span>
                  ) : null}
                </span>
                <span className="z-rail-label">{item.label}</span>
              </Link>
            );
          })}

          <MagneticWrap strength={0.22} className="w-full">
            <button
              type="button"
              onClick={launchCreate}
              className="z-rail-create w-full"
              title={t("Create")}
              aria-label={t("Create")}
            >
              <span className="z-rail-icon">
                <NavIcon name="create" />
              </span>
              <span className="z-rail-label">{t("Create")}</span>
            </button>
          </MagneticWrap>

          <Link
            href={`/${user.username}`}
            className="z-rail-item"
            title={t("Profile")}
            aria-label={t("Profile")}
            data-active={
              pathname === `/${user.username}` ? true : undefined
            }
          >
            <span className="z-rail-icon">
              <Avatar
                src={user.avatarUrl}
                name={user.username}
                size="sm"
                className="!h-6 !w-6 !rounded-full ring-2 ring-[var(--z-accent)]"
              />
            </span>
            <span className="z-rail-label">{t("Profile")}</span>
          </Link>
        </nav>

        <div className="z-rail-foot" ref={moreRef}>
          <button
            type="button"
            className="z-rail-item"
            title={t("More")}
            aria-label={t("More")}
            onClick={() => setMoreOpen((v) => !v)}
            aria-expanded={moreOpen}
          >
            <span className="z-rail-icon">
              <NavIcon name="more" active={moreOpen} />
            </span>
            <span className="z-rail-label">{t("More")}</span>
          </button>
          {moreOpen ? (
            <div
              role="menu"
              className="absolute bottom-14 left-2 z-50 flex max-h-[min(70vh,560px)] w-64 flex-col overflow-hidden rounded-xl border border-[var(--z-border)] bg-[var(--z-surface)] shadow-[var(--z-shadow)] z-scale-in"
            >
              <div className="min-h-0 flex-1 overflow-y-auto py-1.5">
                <div className="mb-1 border-b border-[var(--z-border)] px-4 py-3">
                  <p className="truncate text-[13px] font-semibold text-[var(--z-text)]">
                    {user.fullName || user.username}
                  </p>
                  <p className="truncate text-[12px] text-[var(--z-muted)]">
                    @{user.username}
                  </p>
                </div>
                {moreSections.map((section) => (
                  <div key={section.title} className="mb-1">
                    <p className="px-4 pb-1 pt-2 text-[12px] font-semibold tracking-[0.01em] text-[var(--z-muted)]">
                      {section.title}
                    </p>
                    {section.links.map((row) => (
                      <Link
                        key={row.href}
                        href={row.href}
                        role="menuitem"
                        className="group/item flex items-center gap-3 px-4 py-2 text-[13px] font-medium hover:bg-[var(--z-hover)]"
                        onClick={() => setMoreOpen(false)}
                      >
                        <span className="z-rail-icon text-[var(--z-accent-text)]">
                          <NavIcon name={row.key} />
                        </span>
                        <span className="relative before:pointer-events-none before:absolute before:bottom-0 before:left-0 before:h-[1.5px] before:w-full before:origin-right before:scale-x-0 before:bg-[image:var(--z-grad-primary)] before:transition-transform before:duration-300 group-hover/item:before:origin-left group-hover/item:before:scale-x-100">
                          {row.label}
                        </span>
                      </Link>
                    ))}
                  </div>
                ))}
                <div className="my-1 border-t border-[var(--z-border)]" />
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
            </div>
          ) : null}
        </div>
      </aside>

      <div
        className={[
          "min-h-dvh pb-[calc(72px+env(safe-area-inset-bottom,0px))] md:pl-[var(--z-sidebar-collapsed)] md:pb-0",
          wide ? "overflow-hidden" : "",
        ].join(" ")}
      >
        {pathname === "/" ? (
          <header className="sticky top-0 z-30 flex h-12 items-center justify-between border-b border-[var(--z-border)] bg-[color-mix(in_srgb,var(--z-bg)_88%,transparent)] px-4 backdrop-blur-md md:hidden">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-[var(--z-text)]"
              aria-label="Zynon home"
            >
              <ZynonMark className="h-7 w-7 shrink-0" />
              <span className="z-logo text-[22px]">Zynon</span>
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
                  className="flex h-9 w-11 items-center justify-center rounded-[12px] border border-[var(--z-border-strong)] text-[var(--z-bg)] transition-transform active:scale-90"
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
        <CreateFlow open={createOpen} onClose={() => setCreateOpen(false)} />
      ) : null}
    </div>
  );
}

export { AppShell as AppHeader };
