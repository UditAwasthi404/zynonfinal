"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, api } from "@/lib/api";
import type { Community } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { LoadingScreen } from "@/components/ui/loading-screen";
import { NotificationRowSkeleton } from "@/components/ui/skeleton";
import { GradCapIcon } from "@/components/ui/icons";

function CommunityRow({ c }: { c: Community }) {
  return (
    <li>
      <Link
        href={`/communities/${c.slug}`}
        className="z-community-row flex items-center gap-3.5 rounded-[16px] px-3 py-3 transition-colors hover:bg-[var(--z-hover)]"
      >
        <span
          aria-hidden
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[var(--z-accent-soft)] text-[20px]"
        >
          <GradCapIcon size={22} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-semibold">{c.name}</span>
          <span className="block truncate text-[12px] text-[var(--z-muted)]">
            {c.city ? `${c.city} · ` : ""}
            {c.membersCount} {c.membersCount === 1 ? "member" : "members"} · {c.postsCount}{" "}
            {c.postsCount === 1 ? "post" : "posts"}
          </span>
        </span>
        {c.joined ? (
          <span className="shrink-0 rounded-full bg-[var(--z-surface-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--z-muted)]">
            Joined
          </span>
        ) : null}
      </Link>
    </li>
  );
}

/** Campus communities: find your college, join, or start it. */
export default function CommunitiesPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [mine, setMine] = useState<Community[] | null>(null);
  const [results, setResults] = useState<Community[] | null>(null);
  const [q, setQ] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login?next=/communities");
      return;
    }
    let alive = true;
    api
      .myCommunities()
      .then((rows) => {
        if (alive) setMine(rows);
      })
      .catch(() => {
        if (alive) setMine([]);
      });
    return () => {
      alive = false;
    };
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    const t = window.setTimeout(() => {
      api
        .searchCommunities(q)
        .then((rows) => {
          if (alive) setResults(rows);
        })
        .catch(() => undefined);
    }, q ? 250 : 0);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [q, user]);

  if (loading || !user) return <LoadingScreen label="Opening Campus…" />;

  async function create() {
    if (name.trim().length < 3 || creating) return;
    setCreating(true);
    setError(null);
    try {
      const c = await api.createCommunity({ name: name.trim(), city: city.trim() || undefined });
      router.push(`/communities/${c.slug}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create");
      setCreating(false);
    }
  }

  const others = (results ?? []).filter((c) => !c.joined);

  return (
    <AppShell>
      <main className="z-main z-enter">
        <header className="z-page-header">
          <div>
            <h1 className="z-page-title">Campus</h1>
            <p className="z-page-sub">Communities for your college — a feed just for your campus</p>
          </div>
        </header>

        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search colleges or cities…"
          aria-label="Search communities"
          className="mb-7 h-12 w-full rounded-full bg-[var(--z-surface-soft)] px-5 text-[15px] outline-none focus:bg-[var(--z-surface)] focus:ring-2 focus:ring-[var(--z-accent)]"
        />

        {mine && mine.length > 0 && !q ? (
          <section className="mb-8" aria-label="Your communities">
            <h2 className="mb-3 px-1 text-[17px] font-semibold tracking-[-0.01em]">Your campus</h2>
            <ul className="overflow-hidden rounded-[22px] bg-[var(--z-surface)] p-1.5 shadow-[var(--z-shadow-soft)]">
              {mine.map((c) => (
                <CommunityRow key={c.id} c={c} />
              ))}
            </ul>
          </section>
        ) : null}

        <section aria-label={q ? "Search results" : "Discover"}>
          <h2 className="mb-3 px-1 text-[17px] font-semibold tracking-[-0.01em]">{q ? "Results" : "Popular campuses"}</h2>
          {results === null ? (
            <NotificationRowSkeleton />
          ) : (q ? results : others).length === 0 ? (
            <p className="rounded-[22px] border border-dashed border-[var(--z-border)] px-4 py-8 text-center text-[13px] text-[var(--z-muted)]">
              {q ? `No campus called “${q}” yet.` : "No other campuses yet."}
            </p>
          ) : (
            <ul className="overflow-hidden rounded-[22px] bg-[var(--z-surface)] p-1.5 shadow-[var(--z-shadow-soft)]">
              {(q ? results : others).map((c) => (
                <CommunityRow key={c.id} c={c} />
              ))}
            </ul>
          )}
        </section>

        <section className="mt-8 rounded-[22px] border border-[var(--z-border)] bg-[var(--z-surface)] p-5 shadow-[var(--z-shadow-soft)]">
          {showCreate ? (
            <form
              className="space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                void create();
              }}
            >
              <p className="text-[17px] font-semibold tracking-[-0.01em] text-[var(--z-text)]">
                Start your college’s community
              </p>
              <input
                value={name}
                onChange={(e) => setName(e.target.value.slice(0, 80))}
                placeholder="Full college name, e.g. Delhi Technological University"
                aria-label="College name"
                className="h-12 w-full rounded-[16px] bg-[var(--z-surface-soft)] px-4 text-[15px] outline-none focus:bg-[var(--z-surface)] focus:ring-2 focus:ring-[var(--z-accent)]"
              />
              <input
                value={city}
                onChange={(e) => setCity(e.target.value.slice(0, 60))}
                placeholder="City (optional)"
                aria-label="City"
                className="h-12 w-full rounded-[16px] bg-[var(--z-surface-soft)] px-4 text-[15px] outline-none focus:bg-[var(--z-surface)] focus:ring-2 focus:ring-[var(--z-accent)]"
              />
              {error ? <p className="text-[12px] text-[var(--z-danger)]">{error}</p> : null}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setShowCreate(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={name.trim().length < 3 || creating}>
                  {creating ? "Creating…" : "Create community"}
                </Button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => {
                setShowCreate(true);
                if (q) setName(q);
              }}
              className="w-full text-left text-[13px]"
            >
              <span className="font-semibold">Can’t find your college?</span>{" "}
              <span className="text-[var(--z-muted)]">Start its community →</span>
            </button>
          )}
        </section>
      </main>
    </AppShell>
  );
}
