"use client";

import { useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { CommunityNoteShown, CommunityNotesList } from "@/lib/types";
import { useT } from "@/lib/i18n";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { InlineConfirmButton } from "@/components/ui/confirm-dialog";
import { toast } from "@/components/ui/toaster";
import { ThumbsDownIcon, ThumbsUpIcon } from "@/components/ui/icons";

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function PeopleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3 19c.6-3.2 3-5 6-5s5.4 1.8 6 5" />
      <circle cx="17" cy="9" r="2.4" />
      <path d="M16 14.2c2.6.2 4.4 1.8 5 4.8" />
    </svg>
  );
}

/** "Readers added context" box shown on a post once a note is rated helpful. */
export function CommunityNoteBox({ postId, note }: { postId: string; note: CommunityNoteShown }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <div className="mb-3 rounded-xl border border-[var(--z-border)] bg-[var(--z-bg)] p-3">
      <p className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--z-text)]">
        <PeopleIcon /> {t("Readers added context")}
      </p>
      <p className="mt-1.5 whitespace-pre-line text-[13px] leading-snug text-[var(--z-text)]">{note.text}</p>
      {note.sourceUrl ? (
        <a
          href={note.sourceUrl}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="mt-1 inline-block max-w-full truncate text-[12px] font-medium text-[var(--z-accent-text)] hover:underline"
        >
          {hostOf(note.sourceUrl)} ↗
        </a>
      ) : null}
      <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-[var(--z-muted)]">
        <span>{t("Rated helpful by {count} people", { count: note.helpfulCount })}</span>
        <button type="button" onClick={() => setOpen(true)} className="font-semibold text-[var(--z-text)] hover:underline">
          {t("Rate it")}
        </button>
      </div>
      <CommunityNotesSheet postId={postId} open={open} onClose={() => setOpen(false)} />
    </div>
  );
}

/** Read, rate and write community notes for one post. */
export function CommunityNotesSheet({
  postId,
  open,
  onClose,
}: {
  postId: string;
  open: boolean;
  onClose: () => void;
}) {
  const t = useT();
  const [data, setData] = useState<CommunityNotesList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  const [text, setText] = useState("");
  const [source, setSource] = useState("");
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    api
      .communityNotes(postId)
      .then((d) => {
        if (alive) {
          setData(d);
          setError(null);
        }
      })
      .catch((e: unknown) => {
        if (alive) setError(e instanceof ApiError ? e.message : "Could not load notes");
      });
    return () => {
      alive = false;
    };
  }, [open, postId, reload]);

  async function rate(noteId: string, helpful: boolean | null) {
    if (busy) return;
    setBusy(true);
    try {
      const r = await api.rateCommunityNote(noteId, helpful);
      setData((d) =>
        d
          ? {
              ...d,
              notes: d.notes.map((n) =>
                n.id === noteId
                  ? { ...n, myRating: helpful, status: r.status, helpfulCount: r.helpfulCount, notHelpfulCount: r.notHelpfulCount }
                  : n,
              ),
            }
          : d,
      );
      if (r.status === "SHOWN" && helpful) toast.message(t("This note is now shown on the post"));
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : t("Could not save rating"));
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (busy) return;
    const body = text.trim();
    if (body.length < 10) {
      setError(t("Notes must be at least 10 characters"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.addCommunityNote(postId, { text: body, ...(source.trim() ? { sourceUrl: source.trim() } : {}) });
      setText("");
      setSource("");
      setWriting(false);
      setReload((n) => n + 1);
      toast.success(t("Note submitted. It shows once people rate it helpful."));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t("Could not add note"));
    } finally {
      setBusy(false);
    }
  }

  async function remove(noteId: string) {
    if (busy) return;
    setBusy(true);
    try {
      await api.deleteCommunityNote(noteId);
      setReload((n) => n + 1);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : t("Could not delete"));
    } finally {
      setBusy(false);
    }
  }

  const statusLabel = (s: string) =>
    s === "SHOWN" ? t("Shown on post") : s === "NOT_HELPFUL" ? t("Rated not helpful") : t("Needs more ratings");

  return (
    <BottomSheet open={open} onClose={onClose} label={t("Community notes")}>
      <div className="px-4 pb-4 pt-3">
        <div className="flex items-center gap-2">
          <PeopleIcon />
          <h2 className="text-[15px] font-semibold">{t("Community notes")}</h2>
        </div>
        <p className="mt-1 text-[12px] text-[var(--z-muted)]">
          {t("Notes add helpful context. A note appears on the post after at least 3 people, including someone outside the writer's circle, rate it helpful.")}
        </p>

        {error ? <p className="mt-3 text-[13px] text-[var(--z-danger)]">{error}</p> : null}

        {!data ? (
          <div className="mt-4 space-y-2">
            <div className="h-16 animate-pulse rounded-xl bg-[var(--z-border)]/60" />
            <div className="h-16 animate-pulse rounded-xl bg-[var(--z-border)]/60" />
          </div>
        ) : (
          <>
            {data.notes.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-[var(--z-border)] px-3 py-5 text-center text-[13px] text-[var(--z-muted)]">
                {t("No notes on this post yet.")}
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {data.notes.map((n) => (
                  <li key={n.id} className="rounded-xl border border-[var(--z-border)] p-3">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span
                        className={[
                          "rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
                          n.status === "SHOWN"
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : n.status === "NOT_HELPFUL"
                              ? "bg-rose-500/15 text-rose-700 dark:text-[var(--z-danger)]"
                              : "bg-amber-500/15 text-amber-700 dark:text-amber-300",
                        ].join(" ")}
                      >
                        {statusLabel(n.status)}
                      </span>
                      {n.isMine ? (
                        <InlineConfirmButton
                          label={t("Delete")}
                          confirmLabel={t("Confirm")}
                          disabled={busy}
                          onConfirm={() => void remove(n.id)}
                          className="text-[11px] font-semibold text-[var(--z-danger)] hover:underline"
                        />
                      ) : null}
                    </div>
                    <p className="whitespace-pre-line text-[13px] leading-snug">{n.text}</p>
                    {n.sourceUrl ? (
                      <a href={n.sourceUrl} target="_blank" rel="noopener noreferrer nofollow" className="mt-1 inline-block max-w-full truncate text-[12px] text-[var(--z-accent-text)] hover:underline">
                        {hostOf(n.sourceUrl)} ↗
                      </a>
                    ) : null}
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-[var(--z-muted)]">
                      <span>
                        {t("{h} helpful · {n} not helpful", { h: n.helpfulCount, n: n.notHelpfulCount })}
                      </span>
                      {n.canRate ? (
                        <span className="ml-auto flex gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            aria-pressed={n.myRating === true}
                            onClick={() => void rate(n.id, n.myRating === true ? null : true)}
                            className={`rounded-full border px-2.5 py-1 font-semibold transition-colors ${n.myRating === true ? "border-emerald-500 bg-emerald-500 text-white" : "border-[var(--z-border)] text-[var(--z-text)] hover:bg-[var(--z-hover)]"}`}
                          >
                            <span className="inline-flex items-center gap-1">
                              <ThumbsUpIcon size={14} aria-hidden />
                              {t("Helpful")}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            aria-pressed={n.myRating === false}
                            onClick={() => void rate(n.id, n.myRating === false ? null : false)}
                            className={`rounded-full border px-2.5 py-1 font-semibold transition-colors ${n.myRating === false ? "border-[var(--z-danger)] bg-[var(--z-danger)] text-white" : "border-[var(--z-border)] text-[var(--z-text)] hover:bg-[var(--z-hover)]"}`}
                          >
                            <span className="inline-flex items-center gap-1">
                              <ThumbsDownIcon size={14} aria-hidden />
                              {t("Not helpful")}
                            </span>
                          </button>
                        </span>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {data.canWrite ? (
              writing ? (
                <div className="mt-4 space-y-2">
                  <textarea
                    value={text}
                    onChange={(e) => setText(e.target.value.slice(0, 500))}
                    rows={4}
                    placeholder={t("Add context that would help others understand this post. Stick to facts.")}
                    className="w-full resize-none rounded-xl border border-[var(--z-border)] bg-[var(--z-bg)] px-3 py-2 text-[13px] outline-none focus:border-[var(--z-text)]"
                  />
                  <input
                    value={source}
                    onChange={(e) => setSource(e.target.value)}
                    inputMode="url"
                    placeholder={t("Source link (optional)")}
                    className="w-full rounded-xl border border-[var(--z-border)] bg-[var(--z-bg)] px-3 py-2 text-[13px] outline-none focus:border-[var(--z-text)]"
                  />
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-[var(--z-muted)]">{text.length}/500</span>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => setWriting(false)} className="rounded-full px-3 py-1.5 text-[13px] font-semibold text-[var(--z-muted)] hover:bg-[var(--z-hover)]">
                        {t("Cancel")}
                      </button>
                      <button
                        type="button"
                        disabled={busy || text.trim().length < 10}
                        onClick={() => void submit()}
                        className="rounded-full bg-[var(--z-text)] px-4 py-1.5 text-[13px] font-semibold text-[var(--z-bg)] disabled:opacity-40"
                      >
                        {t("Submit note")}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setWriting(true)}
                  className="mt-4 w-full rounded-full border border-[var(--z-border)] py-2.5 text-[13px] font-semibold hover:bg-[var(--z-hover)]"
                >
                  {t("Write a note")}
                </button>
              )
            ) : data.isPostAuthor ? (
              <p className="mt-4 text-center text-[11px] text-[var(--z-muted)]">
                {t("You can't write or rate notes on your own post.")}
              </p>
            ) : null}
          </>
        )}
      </div>
    </BottomSheet>
  );
}
