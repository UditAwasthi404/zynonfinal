"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { ChannelCard } from "@/lib/types";
import { toast } from "@/components/ui/toaster";
import { MegaphoneIcon } from "@/components/ui/icons";

/** Broadcast channels a creator runs, shown on their profile with Join. */
export function ProfileChannels({
  username,
  isOwnProfile,
}: {
  username: string;
  isOwnProfile: boolean;
}) {
  const [channels, setChannels] = useState<ChannelCard[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api
      .channelsByUser(username)
      .then((rows) => {
        if (alive) setChannels(rows);
      })
      .catch(() => {
        if (alive) setChannels([]);
      });
    return () => {
      alive = false;
    };
  }, [username]);

  async function join(c: ChannelCard) {
    setBusy(c.id);
    try {
      await api.joinChannel(c.id);
      setChannels((prev) =>
        (prev ?? []).map((x) =>
          x.id === c.id ? { ...x, joined: true, membersCount: x.membersCount + 1 } : x,
        ),
      );
      toast.success(`Joined ${c.name}`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not join");
    } finally {
      setBusy(null);
    }
  }

  if (!channels?.length) return null;

  return (
    <div className="mt-4 space-y-2" aria-label="Broadcast channels">
      {channels.map((c) => (
        <div
          key={c.id}
          className="z-channel-card flex items-center gap-3 rounded-xl border border-[var(--z-border)] bg-[var(--z-surface)] px-3.5 py-2.5"
        >
          <span
            aria-hidden
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--z-surface-soft)] text-[16px]"
          >
            <MegaphoneIcon size={18} aria-hidden />
          </span>
          <Link href={`/channels/${c.id}`} className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold">{c.name}</p>
            <p className="truncate text-[11px] text-[var(--z-muted)]">
              Broadcast channel · {c.membersCount}{" "}
              {c.membersCount === 1 ? "member" : "members"}
            </p>
          </Link>
          {isOwnProfile || c.joined ? (
            <Link
              href={`/channels/${c.id}`}
              className="shrink-0 rounded-lg border border-[var(--z-border)] px-3 py-1.5 text-[12px] font-semibold hover:bg-[var(--z-hover)]"
            >
              Open
            </Link>
          ) : c.canJoin ? (
            <button
              type="button"
              disabled={busy === c.id}
              onClick={() => void join(c)}
              className="shrink-0 rounded-lg bg-[var(--z-accent)] px-3 py-1.5 text-[12px] font-semibold text-[var(--z-ink-fg)] disabled:opacity-50"
            >
              Join
            </button>
          ) : (
            <span className="shrink-0 text-[11px] text-[var(--z-muted)]">
              Followers can join
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
