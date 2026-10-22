"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { ProfileListUser } from "@/lib/types";
import { Avatar } from "@/components/profile/avatar";

type Person = ProfileListUser & { community?: { name: string; slug: string } | null };

/** Same-college people first, then general suggestions; one-tap follow. */
export function PeopleStep({ refreshKey }: { refreshKey?: string | null }) {
  const [people, setPeople] = useState<Person[] | null>(null);
  const [following, setFollowing] = useState<Set<string>>(new Set());

  useEffect(() => {
    let alive = true;
    Promise.all([api.classmates(16).catch(() => []), api.suggestions().catch(() => [])]).then(
      ([mates, sugg]) => {
        if (!alive) return;
        const seen = new Set<string>();
        const merged: Person[] = [];
        for (const p of [...mates, ...sugg]) {
          if (seen.has(p.id) || p.isOwnProfile || p.isFollowing) continue;
          seen.add(p.id);
          merged.push(p);
        }
        setPeople(merged.slice(0, 20));
      },
    );
    return () => {
      alive = false;
    };
  }, [refreshKey]);

  function toggle(p: Person) {
    const on = following.has(p.username);
    setFollowing((s) => {
      const n = new Set(s);
      if (on) n.delete(p.username);
      else n.add(p.username);
      return n;
    });
    (on ? api.unfollow(p.username) : api.follow(p.username)).catch(() =>
      setFollowing((s) => {
        const n = new Set(s);
        if (on) n.add(p.username);
        else n.delete(p.username);
        return n;
      }),
    );
  }

  if (people === null) {
    return (
      <div className="space-y-2" aria-busy>
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-16 animate-pulse rounded-[18px] bg-[var(--z-surface-soft)]" />
        ))}
      </div>
    );
  }
  if (!people.length) {
    return (
      <p className="rounded-[18px] bg-[var(--z-surface-soft)] px-4 py-6 text-center text-[14px] text-[var(--z-muted)]">
        No suggestions yet — invite your friends on the next step.
      </p>
    );
  }
  const mates = people.filter((p) => p.community);
  return (
    <div className="space-y-1.5">
      {mates.length ? (
        <p className="px-1 pb-1 text-[13px] font-semibold text-[var(--z-muted)]">
          From {mates[0].community!.name}
        </p>
      ) : null}
      {people.map((p, i) => {
        const on = following.has(p.username);
        return (
          <div key={p.id}>
            {mates.length && i === mates.length ? (
              <p className="px-1 pb-1 pt-3 text-[13px] font-semibold text-[var(--z-muted)]">More people</p>
            ) : null}
            <div className="flex items-center gap-3 rounded-[18px] px-2 py-2 hover:bg-[var(--z-hover)]">
              <Avatar src={p.avatarUrl} name={p.fullName || p.username} size="md" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-semibold">{p.fullName || p.username}</p>
                <p className="truncate text-[12px] text-[var(--z-muted)]">@{p.username}</p>
              </div>
              <button
                type="button"
                onClick={() => toggle(p)}
                aria-pressed={on}
                className={[
                  "z-press h-9 shrink-0 rounded-full px-4 text-[13px] font-semibold transition-colors",
                  on ? "bg-[var(--z-surface-soft)] text-[var(--z-text)]" : "bg-[var(--z-accent)] text-white",
                ].join(" ")}
              >
                {on ? "Following" : "Follow"}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
