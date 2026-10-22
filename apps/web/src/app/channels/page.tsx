"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, api } from "@/lib/api";
import type { ChannelSummary } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { EmptyIcon } from "@/components/ui/empty-icon";
import { LoadingScreen } from "@/components/ui/loading-screen";
import { NotificationRowSkeleton } from "@/components/ui/skeleton";
import { formatPostTime } from "@/components/feed/comment-tree";
import { MegaphoneIcon } from "@/components/ui/icons";

/** Broadcast channels: the ones you run and the ones you've joined. */
export default function ChannelsPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [channels, setChannels] = useState<ChannelSummary[] | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login?next=/channels");
      return;
    }
    let alive = true;
    api
      .listChannels()
      .then((rows) => {
        if (alive) setChannels(rows);
      })
      .catch((err) => {
        if (alive) setError(err instanceof ApiError ? err.message : "Failed to load");
      });
    return () => {
      alive = false;
    };
  }, [loading, user, router]);

  if (loading || !user) return <LoadingScreen label="Opening Channels…" />;

  const owned = (channels ?? []).filter((c) => c.isOwner);
  const joined = (channels ?? []).filter((c) => !c.isOwner);

  async function create() {
    if (!name.trim() || creating) return;
    setCreating(true);
    setError(null);
    try {
      const c = await api.createChannel(name.trim(), description.trim() || undefined);
      router.push(`/channels/${c.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create channel");
      setCreating(false);
    }
  }

  const row = (c: ChannelSummary) => (
    <li key={c.id}>
      <Link
        href={`/channels/${c.id}`}
        className="z-channel-row flex items-center gap-3 px-4 py-3 transition-colors hover:bg-[var(--z-hover)]"
      >
        <span
          aria-hidden
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--z-surface-soft)] text-[18px]"
        >
          <MegaphoneIcon size={20} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className={["truncate text-[14px]", c.unreadCount ? "font-bold" : "font-semibold"].join(" ")}>
              {c.name}
            </span>
            {c.lastMessage ? (
              <span className="shrink-0 text-[11px] text-[var(--z-muted)]">
                {formatPostTime(c.lastMessage.createdAt)}
              </span>
            ) : null}
          </span>
          <span className="mt-0.5 flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-[12px] text-[var(--z-muted)]">
              {c.lastMessage?.text ??
                (c.isOwner ? "Send your first broadcast" : "No broadcasts yet")}
            </span>
            {c.unreadCount ? (
              <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[var(--z-accent)] px-1.5 text-[11px] font-semibold text-[var(--z-ink-fg)]">
                {c.unreadCount > 99 ? "99+" : c.unreadCount}
              </span>
            ) : null}
          </span>
          <span className="mt-0.5 block text-[11px] text-[var(--z-muted)]">
            {c.isOwner ? "You" : `@${c.owner?.username ?? ""}`} · {c.membersCount}{" "}
            {c.membersCount === 1 ? "member" : "members"}
            {c.muted ? " · muted" : ""}
          </span>
        </span>
      </Link>
    </li>
  );

  return (
    <AppShell>
      <main className="z-main z-enter">
        <header className="z-page-header">
          <div>
            <h1 className="z-page-title">Channels</h1>
            <p className="z-page-sub">One-to-many broadcasts · followers join and react</p>
          </div>
        </header>

        <form
          className="mb-8 space-y-3 rounded-[22px] border border-[var(--z-border)] bg-[var(--z-surface)] p-5 shadow-[var(--z-shadow-soft)]"
          onSubmit={(e) => {
            e.preventDefault();
            void create();
          }}
        >
          <p className="text-[17px] font-semibold tracking-[-0.01em] text-[var(--z-text)]">
            Start a broadcast channel
          </p>
          <input
            value={name}
            onChange={(e) => setName(e.target.value.slice(0, 60))}
            placeholder="Channel name"
            aria-label="Channel name"
            className="h-12 w-full rounded-[16px] bg-[var(--z-surface-soft)] px-4 text-[15px] outline-none focus:bg-[var(--z-surface)] focus:ring-2 focus:ring-[var(--z-accent)]"
          />
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value.slice(0, 280))}
            placeholder="What will you share? (optional)"
            aria-label="Channel description"
            className="h-12 w-full rounded-[16px] bg-[var(--z-surface-soft)] px-4 text-[15px] outline-none focus:bg-[var(--z-surface)] focus:ring-2 focus:ring-[var(--z-accent)]"
          />
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] text-[var(--z-muted)]">
              Your followers can join from your profile. Only you post; members react.
            </p>
            <Button type="submit" disabled={!name.trim() || creating}>
              {creating ? "Creating…" : "Create"}
            </Button>
          </div>
        </form>

        {error ? <p className="mb-3 text-sm text-[var(--z-danger)]">{error}</p> : null}

        {channels === null ? (
          <NotificationRowSkeleton />
        ) : channels.length === 0 ? (
          <EmptyState
            icon={<EmptyIcon name="bell" />}
            title="No channels yet"
            description="Create one above, or join a creator's channel from their profile."
          />
        ) : (
          <div className="space-y-5">
            {owned.length ? (
              <section aria-label="Your channels">
                <h2 className="mb-2 px-1 text-[15px] font-bold">Your channels</h2>
                <ul className="overflow-hidden rounded-[22px] bg-[var(--z-surface)] p-1.5 shadow-[var(--z-shadow-soft)]">
                  {owned.map(row)}
                </ul>
              </section>
            ) : null}
            {joined.length ? (
              <section aria-label="Joined channels">
                <h2 className="mb-2 px-1 text-[15px] font-bold">Joined</h2>
                <ul className="overflow-hidden rounded-[22px] bg-[var(--z-surface)] p-1.5 shadow-[var(--z-shadow-soft)]">
                  {joined.map(row)}
                </ul>
              </section>
            ) : null}
          </div>
        )}
      </main>
    </AppShell>
  );
}
