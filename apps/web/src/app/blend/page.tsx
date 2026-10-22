"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { BlendAvatars } from "@/components/blend/blend-avatars";
import { Avatar } from "@/components/profile/avatar";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PostSkeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toaster";
import { ApiError, api, type BlendList, type BlendUser } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useAuth } from "@/providers/auth-provider";
import { BlendIcon } from "@/components/ui/icons";

export default function BlendHubPage() {
  const t = useT();
  const router = useRouter();
  const { user, loading } = useAuth();
  const [list, setList] = useState<BlendList | null>(null);
  const [candidates, setCandidates] = useState<BlendUser[] | null>(null);
  const [picking, setPicking] = useState(false);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!loading && !user) router.replace("/login?next=/blend");
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    Promise.all([api.listBlends(), api.blendCandidates()])
      .then(([l, c]) => {
        if (!alive) return;
        setList(l);
        setCandidates(c);
      })
      .catch(() => alive && setList({ active: [], incoming: [], outgoing: [] }));
    return () => {
      alive = false;
    };
  }, [user, reload]);

  if (loading || !user) return null;

  const act = async (key: string, fn: () => Promise<unknown>, ok?: string) => {
    setBusy(key);
    try {
      await fn();
      if (ok) toast.success(ok);
      setReload((n) => n + 1);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : t("Something went wrong"));
    } finally {
      setBusy(null);
    }
  };

  const shown = (candidates ?? []).filter((c) =>
    `${c.username} ${c.fullName ?? ""}`.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const empty = list && !list.active.length && !list.incoming.length && !list.outgoing.length;

  return (
    <AppShell>
      <main className="z-main z-enter mx-auto max-w-xl">
        <header className="mb-5 flex items-start justify-between gap-3">
          <div>
            <h1 className="z-page-title inline-flex items-center gap-2">
              <BlendIcon size={22} aria-hidden />
              {t("Blend")}
            </h1>
            <p className="z-page-sub">
              {t("A feed you share with one friend — built from what you both like, the people you both follow and the tags you both love.")}
            </p>
          </div>
          <Button className="shrink-0 whitespace-nowrap" onClick={() => setPicking((v) => !v)} data-testid="blend-new">
            {picking ? t("Close") : t("New Blend")}
          </Button>
        </header>

        {picking ? (
          <section className="mb-6 rounded-[18px] border border-[var(--z-border)] bg-[var(--z-surface)] p-4">
            <p className="mb-2 text-sm font-semibold text-[var(--z-text)]">{t("Invite a friend")}</p>
            <p className="mb-3 text-xs text-[var(--z-muted)]">
              {t("You can Blend with people you follow who follow you back. They’ll get an invite to accept.")}
            </p>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("Search friends")}
              className="mb-2 h-10 w-full rounded-[var(--z-radius-sm)] border border-[var(--z-border)] bg-[var(--z-surface)] px-3 text-sm text-[var(--z-text)] outline-none focus:border-[var(--z-accent)]"
            />
            {candidates === null ? (
              <p className="py-3 text-sm text-[var(--z-muted)]">{t("Loading…")}</p>
            ) : shown.length === 0 ? (
              <p className="py-3 text-sm text-[var(--z-muted)]">
                {candidates.length
                  ? t("No matches")
                  : t("No friends to invite yet. Follow people who follow you back to Blend with them.")}
              </p>
            ) : (
              <ul className="max-h-72 overflow-y-auto" data-testid="blend-candidates">
                {shown.map((c) => (
                  <li key={c.id} className="flex items-center gap-3 py-2">
                    <Avatar src={c.avatarUrl} name={c.username} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[var(--z-text)]">{c.username}</p>
                      {c.fullName ? <p className="truncate text-xs text-[var(--z-muted)]">{c.fullName}</p> : null}
                    </div>
                    <Button
                      size="sm"
                      disabled={busy === c.id}
                      onClick={() =>
                        void act(c.id, () => api.inviteBlend(c.username), t("Invite sent to @{u}", { u: c.username }))
                      }
                    >
                      {t("Invite")}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : null}

        {!list ? (
          <PostSkeleton />
        ) : empty && !picking ? (
          <EmptyState
            title={t("No Blends yet")}
            description={t("Invite a friend to mix your feeds. You’ll see reels and posts you’d both enjoy, and why each one is there.")}
            action={<Button onClick={() => setPicking(true)}>{t("Invite a friend")}</Button>}
          />
        ) : (
          <div className="space-y-6">
            {list.incoming.length ? (
              <section>
                <h2 className="mb-2 text-[13px] font-semibold uppercase tracking-[0.07em] text-[var(--z-muted)]">{t("Invites")}</h2>
                <ul className="space-y-2">
                  {list.incoming.map((b) => (
                    <li key={b.id} data-testid="blend-invite" className="flex items-center gap-3 rounded-[14px] border border-[var(--z-border)] bg-[var(--z-surface)] p-3">
                      <BlendAvatars a={user} b={b.partner} size="sm" />
                      <p className="min-w-0 flex-1 text-sm text-[var(--z-text)]">
                        {t("@{u} wants to Blend with you", { u: b.partner.username })}
                      </p>
                      <Button size="sm" disabled={busy === b.id} onClick={() => void act(b.id, async () => { await api.acceptBlend(b.id); router.push(`/blend/${b.id}`); })}>
                        {t("Accept")}
                      </Button>
                      <Button size="sm" variant="secondary" disabled={busy === b.id} onClick={() => void act(b.id, () => api.declineBlend(b.id))}>
                        {t("Decline")}
                      </Button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {list.active.length ? (
              <section>
                <h2 className="mb-2 text-[13px] font-semibold uppercase tracking-[0.07em] text-[var(--z-muted)]">{t("Your Blends")}</h2>
                <ul className="grid gap-3 sm:grid-cols-2">
                  {list.active.map((b) => (
                    <li key={b.id}>
                      <Link
                        href={`/blend/${b.id}`}
                        data-testid="blend-card"
                        className="block overflow-hidden rounded-[18px] bg-gradient-to-br from-violet-600 via-fuchsia-600 to-orange-500 p-4 text-white shadow-[var(--z-shadow-soft)] transition-transform active:scale-[0.98]"
                      >
                        <BlendAvatars a={user} b={b.partner} />
                        <p className="mt-3 text-lg font-bold leading-tight">
                          {user.username} + {b.partner.username}
                        </p>
                        <p className="mt-1 text-sm text-white/85">
                          {t("{n}% taste match", { n: b.match ?? 0 })}
                        </p>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {list.outgoing.length ? (
              <section>
                <h2 className="mb-2 text-[13px] font-semibold uppercase tracking-[0.07em] text-[var(--z-muted)]">{t("Waiting for a reply")}</h2>
                <ul className="space-y-2">
                  {list.outgoing.map((b) => (
                    <li key={b.id} className="flex items-center gap-3 rounded-[14px] border border-dashed border-[var(--z-border)] p-3">
                      <Avatar src={b.partner.avatarUrl} name={b.partner.username} size="sm" />
                      <p className="min-w-0 flex-1 text-sm text-[var(--z-muted)]">
                        {t("Invited @{u}", { u: b.partner.username })}
                      </p>
                      <Button size="sm" variant="ghost" disabled={busy === b.id} onClick={() => void act(b.id, () => api.leaveBlend(b.id))}>
                        {t("Cancel")}
                      </Button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
        )}
      </main>
    </AppShell>
  );
}
