"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Portal } from "@/components/ui/portal";
import { Avatar } from "@/components/profile/avatar";
import { api } from "@/lib/api";
import { useEscapeLayer } from "@/lib/escape-stack";
import type { InboxThread, ProfileListUser } from "@/lib/types";

type Item = {
  id: string;
  group: "Actions" | "People" | "Chats" | "Go to" | "Settings";
  label: string;
  hint?: string;
  avatar?: { src: string | null; name: string };
  keywords?: string;
  run: () => void;
};

const SETTINGS: [string, string][] = [
  ["Account privacy", "account-privacy"],
  ["Close Friends", "close-friends"],
  ["Notifications", "notifications"],
  ["Blocked accounts", "blocked"],
  ["Muted accounts", "muted-accounts"],
  ["Hidden words", "hidden-words"],
  ["Time management", "time-management"],
  ["Insights", "insights"],
  ["Language", "language"],
  ["Accessibility", "accessibility"],
  ["Story settings", "story"],
  ["Messages and story replies", "messages-and-story-replies"],
  ["Follow and invite friends", "follow-and-invite"],
  ["Saved", "saved"],
  ["Your activity", "your-activity"],
  ["Linked devices", "linked-devices"],
  ["Help", "help"],
];

function score(q: string, text: string) {
  if (!q) return 1;
  const t = text.toLowerCase();
  if (t.startsWith(q)) return 3;
  if (t.includes(` ${q}`)) return 2;
  if (t.includes(q)) return 1;
  // loose subsequence match
  let i = 0;
  for (const c of t) if (c === q[i]) i++;
  return i === q.length ? 0.5 : 0;
}

/**
 * Cmd/Ctrl+K command palette: jump to people, chats, pages and settings or
 * run quick actions. Fully keyboard driven (↑/↓, Enter, Esc) with an
 * accessible combobox/listbox pattern.
 */
export function CommandPalette({
  open,
  onClose,
  actions,
}: {
  open: boolean;
  onClose: () => void;
  actions: { label: string; hint?: string; run: () => void; keywords?: string }[];
}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [people, setPeople] = useState<ProfileListUser[]>([]);
  const [chats, setChats] = useState<InboxThread[]>([]);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  useEscapeLayer(open, onClose);

  useEffect(() => {
    if (!open) return;
    setQ("");
    setActive(0);
    const t = window.setTimeout(() => inputRef.current?.focus(), 20);
    void api.listInbox().then(setChats).catch(() => undefined);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => {
    const term = q.trim().replace(/^@/, "");
    if (!open || term.length < 2) {
      setPeople([]);
      return;
    }
    const t = window.setTimeout(() => {
      void api.searchProfiles(term).then((r) => setPeople(r.slice(0, 5))).catch(() => setPeople([]));
    }, 160);
    return () => window.clearTimeout(t);
  }, [q, open]);

  const items = useMemo<Item[]>(() => {
    const go = (href: string) => () => {
      onClose();
      router.push(href);
    };
    const term = q.trim().toLowerCase();
    const all: Item[] = [
      ...actions.map((a, i) => ({ id: `a${i}`, group: "Actions" as const, label: a.label, hint: a.hint, keywords: a.keywords, run: () => { onClose(); a.run(); } })),
      ...people.map((p) => ({
        id: `p${p.id}`,
        group: "People" as const,
        label: p.username,
        hint: p.fullName ?? undefined,
        avatar: { src: p.avatarUrl, name: p.fullName ?? p.username },
        keywords: p.fullName ?? "",
        run: go(`/${p.username}`),
      })),
      ...chats.slice(0, 30).map((c) => {
        const name = c.title || c.otherUser?.username || "Chat";
        return {
          id: `c${c.id}`,
          group: "Chats" as const,
          label: name,
          hint: c.lastMessage?.text?.slice(0, 40),
          avatar: { src: c.otherUser?.avatarUrl ?? null, name },
          keywords: c.otherUser?.fullName ?? "",
          run: go(`/messages/${c.id}`),
        };
      }),
      ...(
        [
          ["Home", "/"],
          ["Explore", "/explore"],
          ["Reels", "/reels"],
          ["Messages", "/messages"],
          ["Notifications", "/notifications"],
          ["Search", "/search"],
          ["Communities", "/communities"],
          ["Channels", "/channels"],
          ["Drafts", "/drafts"],
          ["Map", "/map"],
          ["Daily prompt", "/prompt"],
        ] as [string, string][]
      ).map(([label, href]) => ({ id: `g${href}`, group: "Go to" as const, label, run: go(href) })),
      ...SETTINGS.map(([label, slug]) => ({ id: `s${slug}`, group: "Settings" as const, label, run: go(`/settings/${slug}`) })),
    ];
    return all
      .map((it) => ({ it, s: Math.max(score(term, it.label), score(term, it.keywords ?? "") * 0.8, it.group === "People" ? 1 : 0) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => (term ? b.s - a.s : 0))
      .slice(0, term ? 40 : 60)
      .map((x) => x.it)
      .filter((it) => term || it.group !== "Settings");
  }, [q, people, chats, actions, router, onClose]);

  useEffect(() => setActive(0), [q]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-idx="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  if (!open) return null;

  let lastGroup = "";
  return (
    <Portal>
      <div className="fixed inset-0 z-[280] flex items-start justify-center px-4 pt-[12vh]">
        <button type="button" aria-label="Close" className="absolute inset-0 bg-black/40 backdrop-blur-[3px] z-fade-in" onClick={onClose} />
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Command palette"
          className="relative w-full max-w-[600px] overflow-hidden rounded-[var(--z-radius-lg)] border border-[var(--z-border)] bg-[var(--z-surface)] shadow-[var(--z-shadow)] z-scale-in"
        >
          <div className="flex items-center gap-3 border-b border-[var(--z-border)] px-5">
            <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-[var(--z-muted)]" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" strokeLinecap="round" /></svg>
            <input
              ref={inputRef}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(items.length - 1, a + 1)); }
                else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
                else if (e.key === "Enter") { e.preventDefault(); items[active]?.run(); }
              }}
              placeholder="Search people, chats, settings or actions…"
              className="h-16 w-full bg-transparent text-[16px] text-[var(--z-text)] outline-none placeholder:text-[var(--z-muted)]"
              role="combobox"
              aria-expanded="true"
              aria-controls="z-cmdk-list"
              aria-activedescendant={items[active] ? `cmdk-${items[active].id}` : undefined}
            />
            <kbd className="rounded-[8px] border border-[var(--z-border)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--z-muted)]">Esc</kbd>
          </div>
          <ul id="z-cmdk-list" ref={listRef} role="listbox" className="max-h-[min(60vh,460px)] overflow-y-auto p-2">
            {items.length === 0 ? (
              <li className="px-4 py-10 text-center text-[13px] text-[var(--z-muted)]">No results for “{q}”</li>
            ) : null}
            {items.map((it, i) => {
              const header = it.group !== lastGroup ? it.group : null;
              lastGroup = it.group;
              return (
                <li key={it.id} role="presentation">
                  {header ? <p className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--z-muted)]">{header}</p> : null}
                  <div
                    id={`cmdk-${it.id}`}
                    data-idx={i}
                    role="option"
                    aria-selected={i === active}
                    onMouseMove={() => setActive(i)}
                    onClick={it.run}
                    className={["flex cursor-pointer items-center gap-3 rounded-[14px] px-3 py-2.5 transition-colors", i === active ? "bg-[var(--z-hover)]" : ""].join(" ")}
                  >
                    {it.avatar ? <Avatar src={it.avatar.src} name={it.avatar.name} size="sm" /> : (
                      <span aria-hidden className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--z-surface-soft)] text-[13px] text-[var(--z-muted)]">
                        {it.group === "Settings" ? "⚙" : it.group === "Actions" ? "↵" : "→"}
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-medium">{it.label}</span>
                      {it.hint ? <span className="block truncate text-[12px] text-[var(--z-muted)]">{it.hint}</span> : null}
                    </span>
                    {i === active ? <span className="text-[11px] text-[var(--z-muted)]">↵</span> : null}
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="flex items-center gap-4 border-t border-[var(--z-border)] px-5 py-2.5 text-[11px] text-[var(--z-muted)]">
            <span>↑↓ to move</span><span>↵ to open</span><span>? for shortcuts</span>
          </div>
        </div>
      </div>
    </Portal>
  );
}
