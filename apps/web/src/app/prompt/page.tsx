"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { Avatar } from "@/components/profile/avatar";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { InlineAlert } from "@/components/ui/inline-alert";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toaster";
import { ApiError, api } from "@/lib/api";
import { msUntilNextPrompt, todaysPrompt } from "@/lib/daily-prompt";
import { cld } from "@/lib/media-url";
import { postPath } from "@/lib/post-url";
import type { PostItem } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { LoadingScreen } from "@/components/ui/loading-screen";

function countdown(ms: number) {
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return `${h}h ${m}m`;
}

/**
 * Daily prompt: one shared question/photo challenge per day. Friends'
 * answers stay blurred until you post yours — a gentle nudge to share,
 * not a streak or a timer you can lose.
 */
export default function DailyPromptPage() {
  const { user, loading } = useAuth();
  const prompt = todaysPrompt();
  const [answers, setAnswers] = useState<PostItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(msUntilNextPrompt());
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(() => {
    setError(null);
    void api
      .postsByTag(prompt.tag, { limit: 60 })
      .then((r) => setAnswers(r.items))
      .catch((e) => {
        if (e instanceof ApiError && e.status === 404) setAnswers([]);
        else setError("Couldn’t load answers.");
      });
  }, [prompt.tag]);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  useEffect(() => {
    const t = window.setInterval(() => setLeft(msUntilNextPrompt()), 30000);
    return () => window.clearInterval(t);
  }, []);

  if (loading || !user) return <LoadingScreen label="Opening today’s prompt…" />;

  const mine = answers?.find((p) => p.author?.username === user.username);
  const others = (answers ?? []).filter((p) => p !== mine);
  const unlocked = Boolean(mine);

  async function submit() {
    if (!file || busy) return;
    setBusy(true);
    try {
      const up = await api.uploadPostImage(file);
      await api.createPost({
        imageUrl: up.imageUrl,
        mediaType: up.mediaType,
        caption: `${note.trim() ? `${note.trim()}\n\n` : ""}${prompt.text} #${prompt.tag}`,
      });
      toast.success("Posted! Friends’ answers are unlocked.");
      setFile(null);
      if (preview) URL.revokeObjectURL(preview);
      setPreview(null);
      setNote("");
      load();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Couldn’t post your answer");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell>
      <main className="z-main z-enter">
        <section className="relative overflow-hidden rounded-[var(--z-radius-xl)] p-7 text-white shadow-[var(--z-shadow)]" style={{ background: "var(--z-create-grad)" }}>
          <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-white/80">Today’s prompt · new in {countdown(left)}</p>
          <h1 className="mt-3 font-[family-name:var(--font-display)] text-[28px] font-bold leading-tight tracking-[-0.02em]">{prompt.text}</h1>
          <p className="mt-2 text-[14px] text-white/85">
            {answers == null ? "…" : `${answers.length} ${answers.length === 1 ? "answer" : "answers"} so far`}
          </p>
        </section>

        {!unlocked ? (
          <section className="mt-6 rounded-[var(--z-radius-lg)] border border-[var(--z-border)] bg-[var(--z-surface)] p-5 shadow-[var(--z-shadow-soft)]">
            <h2 className="text-[16px] font-semibold">Your answer</h2>
            <p className="mt-1 text-[13px] text-[var(--z-muted)]">Post a photo to see everyone else’s.</p>
            <input ref={inputRef} type="file" accept="image/*" className="sr-only" onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              if (preview) URL.revokeObjectURL(preview);
              setFile(f);
              setPreview(f ? URL.createObjectURL(f) : null);
            }} />
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="Your answer preview" className="mt-4 max-h-[360px] w-full rounded-[var(--z-radius-md)] object-cover" />
            ) : (
              <button type="button" onClick={() => inputRef.current?.click()} className="z-press mt-4 flex h-40 w-full flex-col items-center justify-center gap-2 rounded-[var(--z-radius-md)] border border-dashed border-[var(--z-border-strong)] bg-[var(--z-surface-soft)] text-[14px] font-medium text-[var(--z-muted)] transition hover:text-[var(--z-text)]">
                <span aria-hidden className="text-[26px]">📷</span>
                Choose a photo
              </button>
            )}
            <input value={note} onChange={(e) => setNote(e.target.value.slice(0, 200))} placeholder="Add a line (optional)" aria-label="Caption" className="mt-3 h-12 w-full rounded-[var(--z-radius-sm)] border border-[var(--z-border)] bg-[var(--z-bg)] px-4 text-[14px] outline-none focus:border-[var(--z-accent)] focus:shadow-[0_0_0_3px_var(--z-ring)]" />
            <div className="mt-4 flex justify-end gap-2">
              {preview ? <Button variant="secondary" onClick={() => inputRef.current?.click()}>Change</Button> : null}
              <Button disabled={!file || busy} onClick={() => void submit()}>{busy ? "Posting…" : "Post answer"}</Button>
            </div>
          </section>
        ) : null}

        {error ? <div className="mt-6"><InlineAlert tone="error" title="Something went wrong" onDismiss={load}>{error}</InlineAlert></div> : null}

        <section className="mt-8">
          <h2 className="mb-3 text-[15px] font-semibold">{unlocked ? "Everyone’s answers" : "Answers are hidden until you post"}</h2>
          {answers == null ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="aspect-[4/5] rounded-[var(--z-radius-md)]" />)}</div>
          ) : others.length === 0 && (unlocked || answers.length === 0) ? (
            <EmptyState title="No one else yet" description="Be the first — your friends’ answers will show up here." />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {(unlocked ? [mine!, ...others] : others).map((p) => (
                <Link key={p.id} href={unlocked ? postPath(p.id) : "#"} aria-disabled={!unlocked} tabIndex={unlocked ? 0 : -1} onClick={(e) => { if (!unlocked) e.preventDefault(); }} className="z-press group relative block overflow-hidden rounded-[var(--z-radius-md)] bg-[var(--z-surface-soft)]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={cld(p.imageUrl, { w: 480 }) ?? p.imageUrl} alt="" className={["aspect-[4/5] w-full object-cover transition", unlocked ? "group-hover:scale-[1.02]" : "scale-110 blur-xl"].join(" ")} loading="lazy" />
                  {p.author ? (
                    <span className="absolute inset-x-2 bottom-2 flex items-center gap-2 rounded-full bg-black/45 px-2 py-1 text-[12px] font-medium text-white backdrop-blur">
                      <Avatar src={unlocked ? p.author.avatarUrl : null} name={p.author.username} size="sm" />
                      <span className="truncate">{unlocked ? p.author.username : "Post to see"}</span>
                    </span>
                  ) : null}
                </Link>
              ))}
            </div>
          )}
        </section>
      </main>
    </AppShell>
  );
}
