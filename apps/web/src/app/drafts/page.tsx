"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/providers/auth-provider";
import { AppShell } from "@/components/layout/app-shell";
import { LazyNewPostModal } from "@/components/lazy-modals";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { PostSkeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { cld } from "@/lib/media-url";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/time-ago";
import { PencilIcon } from "@/components/ui/icons";
import type { PostDraft } from "@/lib/types";

function isVideoUrl(url: string) {
  return /\.(mp4|mov|webm|m3u8)(\?|$)/i.test(url) || url.includes("/video/upload/");
}

export default function DraftsPage() {
  const router = useRouter();
  const t = useT();
  const { user, loading } = useAuth();
  const [draft, setDraft] = useState<PostDraft | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace("/login?next=/drafts");
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    api
      .getDraft()
      .then((d) => {
        if (!alive) return;
        const has = d && ((d.caption ?? "").trim() || (d.altText ?? "").trim() || d.mediaUrls.length);
        setDraft(has ? d : null);
        setState("ready");
      })
      .catch(() => {
        if (alive) setState("error");
      });
    return () => {
      alive = false;
    };
  }, [user, reload]);

  if (loading || !user) {
    return (
      <div className="mx-auto max-w-lg space-y-4 px-4 py-8">
        <PostSkeleton />
      </div>
    );
  }

  const discard = async () => {
    setBusy(true);
    try {
      await api.clearDraft();
      setDraft(null);
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  };

  const media = draft?.mediaUrls ?? [];

  return (
    <AppShell>
      <main className="z-main z-enter">
        <header className="mb-6">
          <h1 className="z-page-title">{t("Drafts")}</h1>
          <p className="z-page-sub">
            {t("Your unfinished post is saved automatically while you write. Pick up where you left off on any device.")}
          </p>
        </header>

        {state === "loading" ? (
          <PostSkeleton />
        ) : state === "error" ? (
          <EmptyState
            title={t("Couldn’t load your drafts")}
            description={t("Check your connection and try again.")}
            action={<Button onClick={() => { setState("loading"); setReload((n) => n + 1); }}>{t("Retry")}</Button>}
          />
        ) : !draft ? (
          <EmptyState
            title={t("No drafts")}
            description={t("Start a post and leave before sharing — it will wait for you here.")}
            action={<Button onClick={() => setEditing(true)}>{t("Create a post")}</Button>}
          />
        ) : (
          <article
            data-testid="draft-card"
            className="overflow-hidden rounded-[18px] border border-[var(--z-border)] bg-[var(--z-surface)] shadow-[var(--z-shadow-soft)]"
          >
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="flex w-full gap-4 p-4 text-left transition-colors hover:bg-[var(--z-hover)]"
            >
              <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-[var(--z-surface-soft)]">
                {media[0] ? (
                  isVideoUrl(media[0]) ? (
                    <video src={media[0]} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={cld(media[0], { w: 240 })} alt="" className="h-full w-full object-cover" />
                  )
                ) : (
                  <span className="flex h-full w-full items-center justify-center text-[var(--z-muted)]" aria-hidden>
                    <PencilIcon size={32} />
                  </span>
                )}
                {media.length > 1 ? (
                  <span className="absolute right-1 top-1 rounded-full bg-black/60 px-1.5 text-[11px] font-semibold text-white">
                    +{media.length - 1}
                  </span>
                ) : null}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-[0.07em] text-[var(--z-muted)]">
                  {t("Post draft")} · {t("Edited {when}", { when: timeAgo(draft.updatedAt, t) })}
                </p>
                <p className="mt-1.5 line-clamp-3 whitespace-pre-wrap text-[15px] leading-snug text-[var(--z-text)]">
                  {(draft.caption ?? "").trim() || <span className="text-[var(--z-muted)]">{t("No caption yet")}</span>}
                </p>
                {draft.altText ? (
                  <p className="mt-1 line-clamp-1 text-xs text-[var(--z-muted)]">
                    {t("Alt text")}: {draft.altText}
                  </p>
                ) : null}
              </div>
            </button>
            <div className="flex gap-2 border-t border-[var(--z-border)] p-3">
              <Button className="flex-1" onClick={() => setEditing(true)}>
                {t("Continue editing")}
              </Button>
              <Button variant="secondary" onClick={() => setConfirm(true)}>
                {t("Discard")}
              </Button>
            </div>
          </article>
        )}
      </main>
      <LazyNewPostModal
        open={editing}
        autoResumeDraft={Boolean(draft)}
        onClose={() => {
          setEditing(false);
          setReload((n) => n + 1);
        }}
        onQueued={() => {
          setEditing(false);
          setDraft(null);
        }}
      />
      <ConfirmDialog
        open={confirm}
        title={t("Discard draft?")}
        description={t("Your caption and media selection will be deleted. This can’t be undone.")}
        confirmLabel={t("Discard")}
        tone="danger"
        busy={busy}
        onCancel={() => setConfirm(false)}
        onConfirm={() => void discard()}
      />
    </AppShell>
  );
}
