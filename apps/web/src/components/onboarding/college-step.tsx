"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { Community } from "@/lib/types";
import { GradCapIcon } from "@/components/ui/icons";

/** Find and join your college's campus community. */
export function CollegeStep({
  joined,
  onJoined,
}: {
  joined: Community | null;
  onJoined: (c: Community | null) => void;
}) {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Community[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const h = window.setTimeout(() => {
      api
        .searchCommunities(q)
        .then((r) => alive && setRows(r.slice(0, 8)))
        .catch(() => alive && setRows([]));
    }, q ? 250 : 0);
    return () => {
      alive = false;
      window.clearTimeout(h);
    };
  }, [q]);

  async function join(c: Community) {
    setBusy(c.slug);
    setErr(null);
    try {
      const next = c.joined ? c : await api.joinCommunity(c.slug);
      onJoined({ ...c, ...next, joined: true });
    } catch {
      setErr("Couldn’t join right now — you can do it later from Communities.");
    } finally {
      setBusy(null);
    }
  }

  async function create() {
    const name = q.trim();
    if (name.length < 3) return;
    setBusy("__new");
    setErr(null);
    try {
      const c = await api.createCommunity({ name });
      onJoined({ ...c, joined: true });
    } catch {
      setErr("Couldn’t add that college. Try a different name.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-3">
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search your college…"
        aria-label="Search your college"
        className="h-12 w-full rounded-[16px] bg-[var(--z-surface-soft)] px-4 text-[15px] outline-none ring-[var(--z-accent)] focus:ring-2"
      />
      <ul className="space-y-1.5" aria-label="Colleges">
        {rows.map((c) => {
          const on = joined?.slug === c.slug || c.joined;
          return (
            <li key={c.id}>
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={() => void join(c)}
                aria-pressed={on}
                className={[
                  "flex w-full items-center gap-3 rounded-[18px] px-3.5 py-3 text-left transition-colors",
                  on ? "bg-[var(--z-accent-soft)]" : "hover:bg-[var(--z-hover)]",
                ].join(" ")}
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--z-surface-soft)] text-[var(--z-accent-text)]">
                  <GradCapIcon size={20} aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold">{c.name}</span>
                  <span className="block text-[12px] text-[var(--z-muted)]">
                    {[c.city, `${c.membersCount} ${c.membersCount === 1 ? "member" : "members"}`].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span className="shrink-0 text-[13px] font-semibold text-[var(--z-accent-text)]">
                  {busy === c.slug ? "Joining…" : on ? "Joined ✓" : "Join"}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {!rows.length && q.trim().length < 3 ? (
        <p className="px-1 text-[13px] text-[var(--z-muted)]">
          Type at least 3 letters — e.g. “IIT Delhi” or “Christ University”. If yours isn’t here you can add it.
        </p>
      ) : null}
      {q.trim().length >= 3 && !rows.some((r) => r.name.toLowerCase() === q.trim().toLowerCase()) ? (
        <button
          type="button"
          disabled={Boolean(busy)}
          onClick={() => void create()}
          className="w-full rounded-[18px] border border-dashed border-[var(--z-border-strong)] px-4 py-3 text-[14px] font-semibold hover:bg-[var(--z-hover)]"
        >
          {busy === "__new" ? "Adding…" : `Add “${q.trim()}” as a new college`}
        </button>
      ) : null}
      {err ? <p className="text-[13px] text-[var(--z-danger)]">{err}</p> : null}
    </div>
  );
}
