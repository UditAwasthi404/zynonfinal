"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, api } from "@/lib/api";
import type { MapCity, MapFriend, MapPresenceView } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { AppShell } from "@/components/layout/app-shell";
import { Avatar } from "@/components/profile/avatar";
import { LoadingScreen } from "@/components/ui/loading-screen";
import { toast } from "@/components/ui/toaster";
import { GhostIcon, LockIcon, PinIcon } from "@/components/ui/icons";

type Audience = "MUTUALS" | "CLOSE_FRIENDS";

// India bounding box for a simple equirectangular projection.
const LNG0 = 67.5;
const LNG1 = 97.5;
const LAT0 = 6;
const LAT1 = 36.5;
const W = 300;
const H = 330;
const px = (lng: number) => ((lng - LNG0) / (LNG1 - LNG0)) * W;
const py = (lat: number) => ((LAT1 - lat) / (LAT1 - LAT0)) * H;

const DURATIONS: [string, number][] = [
  ["1 hour", 1],
  ["8 hours", 8],
  ["24 hours", 24],
  ["3 days", 72],
  ["7 days", 168],
];

function timeLeft(iso: string) {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return "expired";
  const h = Math.floor(ms / 3600_000);
  if (h >= 24) return `${Math.round(h / 24)}d left`;
  if (h >= 1) return `${h}h left`;
  return `${Math.max(1, Math.round(ms / 60_000))}m left`;
}

/** Friend map — opt-in, city-level only, ghost by default. */
export default function FriendMapPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [me, setMe] = useState<MapPresenceView | null>(null);
  const [cities, setCities] = useState<MapCity[]>([]);
  const [friends, setFriends] = useState<MapFriend[] | null>(null);
  const [editing, setEditing] = useState(false);
  const [cityKey, setCityKey] = useState("");
  const [cityQ, setCityQ] = useState("");
  const [audience, setAudience] = useState<Audience>("MUTUALS");
  const [hours, setHours] = useState(24);
  const [busy, setBusy] = useState(false);
  const [focus, setFocus] = useState<string | null>(null);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login?next=/map");
      return;
    }
    let alive = true;
    Promise.all([api.mapMe(), api.mapCities(), api.mapFriends()])
      .then(([m, c, f]) => {
        if (!alive) return;
        setMe(m);
        setCities(c);
        setFriends(f.friends);
        if (m.city) setCityKey(m.city.key);
        if (m.audience) setAudience(m.audience);
      })
      .catch((err) => {
        if (alive) toast.error(err instanceof ApiError ? err.message : "Could not load the map");
      });
    return () => {
      alive = false;
    };
  }, [loading, user, router]);

  const byCity = useMemo(() => {
    const m = new Map<string, { city: MapCity; people: MapFriend["user"][]; you?: boolean }>();
    for (const f of friends ?? []) {
      const e = m.get(f.city.key) ?? { city: f.city, people: [] };
      e.people.push(f.user);
      m.set(f.city.key, e);
    }
    if (me && !me.ghost && me.city && user) {
      const e = m.get(me.city.key) ?? { city: me.city, people: [] };
      e.you = true;
      m.set(me.city.key, e);
    }
    return [...m.values()].sort((a, b) => b.people.length - a.people.length);
  }, [friends, me, user]);

  const filteredCities = useMemo(() => {
    const q = cityQ.trim().toLowerCase();
    return q ? cities.filter((c) => c.name.toLowerCase().includes(q) || c.state.toLowerCase().includes(q)) : cities;
  }, [cities, cityQ]);

  async function share() {
    if (!cityKey) {
      toast.error("Pick your city first");
      return;
    }
    setBusy(true);
    try {
      const next = await api.mapShare({ cityKey, audience, hours });
      setMe(next);
      setEditing(false);
      toast.success(`Sharing ${next.city?.name ?? "your city"} for ${DURATIONS.find((d) => d[1] === hours)?.[0] ?? `${hours}h`}`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not share");
    } finally {
      setBusy(false);
    }
  }

  async function ghost() {
    setBusy(true);
    try {
      setMe(await api.mapGhost());
      setEditing(false);
      toast.success("Ghost mode on — you're off the map");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not update");
    } finally {
      setBusy(false);
    }
  }

  if (loading || !user) return <LoadingScreen label="Opening map…" />;

  const focused = focus ? byCity.find((c) => c.city.key === focus) : null;

  return (
    <AppShell>
      <main className="z-main z-enter mx-auto w-full max-w-3xl">
        <header className="z-page-header">
          <div>
            <h1 className="z-page-title">Friend map</h1>
            <p className="z-page-sub">See which city your friends are in. City-level only — never your exact location.</p>
          </div>
        </header>

        {/* Your status */}
        <section className="z-map-status mb-5 rounded-2xl border border-[var(--z-border)] bg-[var(--z-surface)] p-4">
          {!me ? (
            <p className="text-sm text-[var(--z-muted)]">Loading…</p>
          ) : me.ghost && !editing ? (
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--z-surface-soft)] text-[var(--z-muted)]" aria-hidden>
                <GhostIcon size={22} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold">You&apos;re in ghost mode</p>
                <p className="text-[13px] text-[var(--z-muted)]">Nobody can see where you are. That&apos;s the default.</p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="rounded-full bg-[var(--z-accent)] px-4 py-2 text-[13px] font-semibold text-[var(--z-ink-fg)]"
              >
                Share my city
              </button>
            </div>
          ) : !editing && me.city ? (
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--z-accent)] text-[var(--z-ink-fg)]" aria-hidden>
                <PinIcon size={22} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold">
                  Sharing {me.city.name}
                  <span className="font-normal text-[var(--z-muted)]"> · {me.city.state}</span>
                </p>
                <p className="text-[13px] text-[var(--z-muted)]">
                  Visible to {me.audience === "CLOSE_FRIENDS" ? "close friends" : "mutual followers"}
                  {me.expiresAt ? ` · ${timeLeft(me.expiresAt)}` : ""}
                </p>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => setEditing(true)} className="rounded-full bg-[var(--z-surface-soft)] px-3.5 py-2 text-[13px] font-semibold">
                  Change
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void ghost()}
                  className="rounded-full bg-[var(--z-text)] px-3.5 py-2 text-[13px] font-semibold text-[var(--z-bg)]"
                >
                  Go ghost
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <p className="mb-1.5 text-[13px] font-semibold">Your city</p>
                <input
                  value={cityQ}
                  onChange={(e) => setCityQ(e.target.value)}
                  placeholder="Search cities…"
                  aria-label="Search cities"
                  className="mb-2 h-12 w-full rounded-[16px] bg-[var(--z-surface-soft)] px-4 text-[15px] outline-none focus:bg-[var(--z-surface)] focus:ring-2 focus:ring-[var(--z-accent)]"
                />
                <div className="z-city-list flex max-h-36 flex-wrap gap-1.5 overflow-y-auto">
                  {filteredCities.map((c) => (
                    <button
                      key={c.key}
                      type="button"
                      aria-pressed={cityKey === c.key}
                      onClick={() => setCityKey(c.key)}
                      className={[
                        "rounded-full px-3 py-1 text-[12px] font-semibold transition",
                        cityKey === c.key ? "bg-[var(--z-text)] text-[var(--z-bg)]" : "border border-[var(--z-border)] text-[var(--z-muted)] hover:text-[var(--z-text)]",
                      ].join(" ")}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-1.5 text-[13px] font-semibold">Who can see it</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(
                    [
                      ["MUTUALS", "Mutual followers", "People you follow who follow you back"],
                      ["CLOSE_FRIENDS", "Close friends only", "Just your close friends list"],
                    ] as const
                  ).map(([id, label, hint]) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={audience === id}
                      onClick={() => setAudience(id)}
                      className={[
                        "rounded-xl border p-3 text-left transition",
                        audience === id ? "border-[var(--z-text)] bg-[var(--z-surface-soft)]" : "border-[var(--z-border)]",
                      ].join(" ")}
                    >
                      <span className="block text-[13px] font-semibold">{label}</span>
                      <span className="block text-[12px] text-[var(--z-muted)]">{hint}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-1.5 text-[13px] font-semibold">For how long</p>
                <div className="flex flex-wrap gap-1.5">
                  {DURATIONS.map(([label, h]) => (
                    <button
                      key={h}
                      type="button"
                      aria-pressed={hours === h}
                      onClick={() => setHours(h)}
                      className={[
                        "rounded-full px-3 py-1.5 text-[12px] font-semibold",
                        hours === h ? "bg-[var(--z-text)] text-[var(--z-bg)]" : "border border-[var(--z-border)] text-[var(--z-muted)]",
                      ].join(" ")}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-[12px] text-[var(--z-muted)]">After that you go back to ghost mode automatically.</p>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditing(false)} className="rounded-full bg-[var(--z-surface-soft)] px-4 py-2 text-[13px] font-semibold">
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy || !cityKey}
                  onClick={() => void share()}
                  className="rounded-full bg-[var(--z-accent)] px-4 py-2 text-[13px] font-semibold text-[var(--z-ink-fg)] disabled:opacity-50"
                >
                  Share city
                </button>
              </div>
            </div>
          )}
        </section>

        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_260px]">
          {/* Map */}
          <section className="z-friend-map relative overflow-hidden rounded-2xl border border-[var(--z-border)] bg-[var(--z-surface-soft)]">
            <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label="Map of friends by city">
              {cities.map((c) => (
                <circle key={c.key} cx={px(c.lng)} cy={py(c.lat)} r={1.6} fill="currentColor" className="text-[var(--z-muted)]" opacity={0.35} />
              ))}
              {byCity.map(({ city, people, you }) => {
                const x = px(city.lng);
                const y = py(city.lat);
                const n = people.length + (you ? 1 : 0);
                const r = 6 + Math.min(8, n * 1.5);
                return (
                  <g key={city.key} className="cursor-pointer" onClick={() => setFocus(city.key === focus ? null : city.key)}>
                    <circle cx={x} cy={y} r={r + 3} fill="currentColor" className="text-[var(--z-accent-text)]" opacity={0.15} />
                    <circle cx={x} cy={y} r={r} fill="currentColor" className={you && !people.length ? "text-[var(--z-text)]" : "text-[var(--z-accent-text)]"} />
                    <text x={x} y={y + 3.2} textAnchor="middle" fontSize="9" fontWeight="700" fill="var(--z-ink-fg)">
                      {n}
                    </text>
                    <text x={x} y={y - r - 3} textAnchor="middle" fontSize="8" fontWeight="600" fill="currentColor" className="text-[var(--z-text)]">
                      {city.name}
                    </text>
                  </g>
                );
              })}
            </svg>
            {friends && byCity.length === 0 ? (
              <div className="absolute inset-x-4 bottom-4 rounded-xl bg-[var(--z-surface)]/90 p-3 text-center text-[13px] text-[var(--z-muted)] backdrop-blur">
                No friends on the map right now. When mutual followers share their city, they&apos;ll show up here.
              </div>
            ) : null}
          </section>

          {/* List */}
          <section aria-label="Friends by city">
            <h2 className="mb-3 text-[17px] font-semibold tracking-[-0.01em] text-[var(--z-text)]">
              {focused ? focused.city.name : "Friends by city"}
            </h2>
            <ul className="space-y-3">
              {(focused ? [focused] : byCity).map(({ city, people, you }) => (
                <li key={city.key} className="rounded-xl border border-[var(--z-border)] bg-[var(--z-surface)] p-3">
                  <button type="button" onClick={() => setFocus(city.key)} className="mb-2 block w-full text-left">
                    <span className="text-[14px] font-semibold">{city.name}</span>
                    <span className="text-[12px] text-[var(--z-muted)]"> · {city.state}</span>
                  </button>
                  <ul className="space-y-2">
                    {you ? (
                      <li className="flex items-center gap-2 text-[13px] text-[var(--z-muted)]">
                        <Avatar src={user.avatarUrl} name={user.username} size="sm" className="!h-7 !w-7" />
                        You
                      </li>
                    ) : null}
                    {people.map((p) => (
                      <li key={p.id}>
                        <Link href={`/${p.username}`} className="flex items-center gap-2 text-[13px] hover:underline">
                          <Avatar src={p.avatarUrl} name={p.username} size="sm" className="!h-7 !w-7" />
                          <span className="min-w-0 flex-1 truncate">
                            <span className="font-semibold">{p.username}</span>
                            {p.fullName ? <span className="text-[var(--z-muted)]"> · {p.fullName}</span> : null}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
            {focused ? (
              <button type="button" onClick={() => setFocus(null)} className="mt-2 text-[12px] font-semibold text-[var(--z-muted)] hover:text-[var(--z-text)]">
                Show all cities
              </button>
            ) : null}
            <p className="mt-4 inline-flex gap-1.5 text-[12px] leading-relaxed text-[var(--z-muted)]">
              <LockIcon size={14} className="mt-0.5 shrink-0" aria-hidden />
              <span>Only people who also share appear here. We store a city, never GPS. Sharing expires on its own, and blocked accounts never see you.</span>
            </p>
          </section>
        </div>
      </main>
    </AppShell>
  );
}
