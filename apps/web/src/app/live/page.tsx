"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/providers/auth-provider";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { LoadingScreen } from "@/components/ui/loading-screen";

export default function LivePage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [lives, setLives] = useState<
    Awaited<ReturnType<typeof api.listLive>>
  >([]);
  const [title, setTitle] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace("/login?next=/live");
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return;
    void api
      .listLive()
      .then(setLives)
      .catch((err) =>
        setError(err instanceof ApiError ? err.message : "Failed"),
      );
  }, [user]);

  if (loading || !user) return <LoadingScreen label="Opening Live…" />;

  return (
    <AppShell>
      <main className="z-main z-enter">
        <header className="z-page-header">
          <div>
            <p className="z-glyph mb-1.5">Live</p>
            <h1 className="z-page-title">Go live</h1>
            <p className="z-page-sub">Broadcast to followers · host-owned recording</p>
          </div>
        </header>
        <div className="mb-6 flex flex-wrap gap-2">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title (optional)"
            className="h-10 flex-1 rounded-[var(--z-radius-sm)] border border-[var(--z-border)] px-3 text-sm"
          />
          <Button
            onClick={() =>
              void api
                .goLive({ title: title.trim() || undefined })
                .then((l) => {
                  setActiveId(l.id);
                  return api.listLive().then(setLives);
                })
                .catch((err) =>
                  setError(err instanceof ApiError ? err.message : "Failed"),
                )
            }
          >
            Start live
          </Button>
          {activeId ? (
            <Button
              variant="secondary"
              onClick={() =>
                void api.endLive(activeId).then(() => {
                  setActiveId(null);
                  return api.listLive().then(setLives);
                })
              }
            >
              End
            </Button>
          ) : null}
        </div>
        {error ? <p className="mb-3 text-sm text-[var(--z-danger)]">{error}</p> : null}
        <ul className="space-y-2">
          {lives.map((l) => (
            <li
              key={l.id}
              className="flex items-center justify-between rounded-[var(--z-radius)] border border-[var(--z-border)] px-4 py-3"
            >
              <div>
                <p className="text-sm font-semibold">@{l.host.username}</p>
                <p className="text-xs text-[var(--z-muted)]">
                  {l.title || "Live"} · {l.viewerCount} watching
                </p>
              </div>
              <Link
                href={`/live`}
                className="text-xs font-semibold text-[var(--z-accent)]"
                onClick={() => void api.goLive}
              >
                View
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-xs text-[var(--z-muted)]">
          WebRTC SFU media plane ships next; session + comments APIs are live.
        </p>
      </main>
    </AppShell>
  );
}
