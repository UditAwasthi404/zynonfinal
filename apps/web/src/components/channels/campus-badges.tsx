"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { GradCapIcon } from "@/components/ui/icons";

/** College chips under a profile's bio for their campus communities. */
export function CampusBadges({ username }: { username: string }) {
  const [rows, setRows] = useState<{ slug: string; name: string }[]>([]);
  useEffect(() => {
    let alive = true;
    api
      .communitiesOfUser(username)
      .then((r) => {
        if (alive) setRows(r);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [username]);
  if (!rows.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Campus communities">
      {rows.map((c) => (
        <Link
          key={c.slug}
          href={`/communities/${c.slug}`}
          className="z-campus-badge inline-flex items-center gap-1 rounded-full bg-[var(--z-surface-soft)] px-2.5 py-1 text-[12px] font-semibold hover:bg-[var(--z-hover)]"
        >
          <GradCapIcon size={14} aria-hidden />
          {c.name}
        </Link>
      ))}
    </div>
  );
}
