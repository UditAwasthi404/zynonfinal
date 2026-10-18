"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/providers/auth-provider";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { LoadingScreen } from "@/components/ui/loading-screen";

export default function ChannelsPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [channels, setChannels] = useState<
    Awaited<ReturnType<typeof api.listChannels>>
  >([]);
  const [name, setName] = useState("");
  const [broadcast, setBroadcast] = useState("");
  const [active, setActive] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace("/login?next=/channels");
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return;
    void api
      .listChannels()
      .then(setChannels)
      .catch((err) =>
        setError(err instanceof ApiError ? err.message : "Failed"),
      );
  }, [user]);

  if (loading || !user) return <LoadingScreen label="Opening Channels…" />;

  return (
    <AppShell>
      <main className="z-main z-enter">
        <header className="mb-6">
          <h1 className="z-page-title">Channels</h1>
          <p className="z-page-sub">One-to-many broadcasts you control</p>
        </header>
        <form
          className="mb-4 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void api
              .createChannel(name.trim())
              .then(() => {
                setName("");
                return api.listChannels().then(setChannels);
              })
              .catch((err) =>
                setError(err instanceof ApiError ? err.message : "Failed"),
              );
          }}
        >
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="New channel name"
            className="h-10 flex-1 rounded-[var(--z-radius-sm)] border border-[var(--z-border)] px-3 text-sm"
          />
          <Button type="submit" disabled={!name.trim()}>
            Create
          </Button>
        </form>
        {error ? <p className="mb-3 text-sm text-[var(--z-danger)]">{error}</p> : null}
        <ul className="space-y-2">
          {channels.map((c) => (
            <li
              key={c.id}
              className="rounded-[var(--z-radius)] border border-[var(--z-border)] p-4"
            >
              <button
                type="button"
                className="w-full text-left"
                onClick={() => setActive(c.id)}
              >
                <p className="font-semibold">{c.name}</p>
                <p className="text-xs text-[var(--z-muted)]">
                  {c.membersCount} members
                  {c.description ? ` · ${c.description}` : ""}
                </p>
              </button>
              {active === c.id ? (
                <div className="mt-3 flex gap-2">
                  <input
                    value={broadcast}
                    onChange={(e) => setBroadcast(e.target.value)}
                    placeholder="Broadcast message"
                    className="h-9 flex-1 rounded-[var(--z-radius-sm)] border border-[var(--z-border)] px-3 text-sm"
                  />
                  <Button
                    onClick={() =>
                      void api
                        .broadcastChannel(c.id, broadcast)
                        .then(() => setBroadcast(""))
                        .catch((err) =>
                          setError(
                            err instanceof ApiError ? err.message : "Failed",
                          ),
                        )
                    }
                  >
                    Send
                  </Button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      </main>
    </AppShell>
  );
}
