"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { MapFriend, MapPresenceView } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { Avatar } from "@/components/profile/avatar";
import { PinIcon } from "@/components/ui/icons";

/**
 * Compact Friend Map strip for the DM inbox — avatars of people sharing
 * a city, plus a CTA to open / update your own share (Instagram Notes-adjacent).
 */
export function InboxMapWidget() {
  const { user } = useAuth();
  const [me, setMe] = useState<MapPresenceView | null>(null);
  const [friends, setFriends] = useState<MapFriend[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    Promise.all([api.mapMe(), api.mapFriends()])
      .then(([m, f]) => {
        if (!alive) return;
        setMe(m);
        setFriends(f.friends.slice(0, 12));
      })
      .catch(() => {
        if (alive) {
          setMe(null);
          setFriends([]);
        }
      })
      .finally(() => {
        if (alive) setReady(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  if (!user || !ready) return null;

  const sharing = me && !me.ghost && me.city;

  return (
    <section
      className="shrink-0 border-b border-[var(--z-border)] px-3 py-3"
      aria-label="Friend map"
    >
      <div className="mb-2 flex items-center justify-between">
        <p className="text-[12px] font-semibold text-[var(--z-text)]">Friend map</p>
        <Link
          href="/map"
          className="text-[12px] font-semibold text-[var(--z-accent-text)]"
        >
          See map
        </Link>
      </div>

      <div className="flex gap-3 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <Link
          href="/map"
          className="flex w-[64px] shrink-0 flex-col items-center gap-1"
        >
          <span className="relative">
            <Avatar
              src={user.avatarUrl}
              name={user.username}
              size="md"
              className="!h-12 !w-12 !rounded-full ring-2 ring-[var(--z-accent)]"
            />
            <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--z-accent)] text-[var(--z-accent-ink)] ring-2 ring-[var(--z-surface)]">
              <PinIcon size={10} />
            </span>
          </span>
          <span className="w-full truncate text-center text-[11px] leading-tight text-[var(--z-muted)]">
            {sharing ? me.city!.name : "Add you"}
          </span>
        </Link>

        {friends.map((f) => (
          <Link
            key={f.user.id}
            href={`/${f.user.username}`}
            className="flex w-[64px] shrink-0 flex-col items-center gap-1"
            title={`${f.user.username} · ${f.city.name}`}
          >
            <Avatar
              src={f.user.avatarUrl}
              name={f.user.username}
              size="md"
              className="!h-12 !w-12 !rounded-full ring-2 ring-[var(--z-border)]"
            />
            <span className="w-full truncate text-center text-[11px] leading-tight text-[var(--z-muted)]">
              {f.city.name}
            </span>
          </Link>
        ))}

        {friends.length === 0 && !sharing ? (
          <p className="flex min-h-[64px] items-center text-[12px] text-[var(--z-muted)]">
            Friends who share a city show up here.
          </p>
        ) : null}
      </div>
    </section>
  );
}
