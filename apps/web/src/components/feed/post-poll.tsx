"use client";

import { useEffect, useRef, useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { PostPoll } from "@/lib/types";
import { useT } from "@/lib/i18n";
import { toast } from "@/components/ui/toaster";
import { ChartIcon, CheckIcon } from "@/components/ui/icons";

function timeLeft(endsAt: string, t: ReturnType<typeof useT>) {
  const ms = new Date(endsAt).getTime() - Date.now();
  if (ms <= 0) return t("Final results");
  const h = Math.floor(ms / 3600_000);
  if (h >= 24) return t("{n}d left", { n: Math.floor(h / 24) });
  if (h >= 1) return t("{n}h left", { n: h });
  return t("{n}m left", { n: Math.max(1, Math.floor(ms / 60_000)) });
}

/**
 * Feed poll: tap to vote, then the split animates in. Results refresh live
 * (every 15s while the poll is on screen and still open).
 */
export function PostPollCard({
  postId,
  initial,
  isOwn,
}: {
  postId: string;
  initial: PostPoll;
  isOwn: boolean;
}) {
  const t = useT();
  const [poll, setPoll] = useState<PostPoll>(initial);
  const [busy, setBusy] = useState<number | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || poll.closed) return;
    let alive = true;
    const tick = () =>
      api
        .postPoll(postId)
        .then((p) => alive && setPoll(p))
        .catch(() => undefined);
    const id = window.setInterval(tick, 15_000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [visible, poll.closed, postId]);

  const showResults = poll.closed || poll.myVote != null || isOwn;

  const vote = async (i: number) => {
    if (busy != null || poll.myVote != null || poll.closed) return;
    setBusy(i);
    const prev = poll;
    setPoll({
      ...poll,
      myVote: i,
      total: poll.total + 1,
      options: poll.options.map((o, j) => (j === i ? { ...o, votes: o.votes + 1 } : o)),
    });
    try {
      setPoll(await api.votePostPoll(postId, i));
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        void api.postPoll(postId).then(setPoll).catch(() => undefined);
      } else {
        setPoll(prev);
        toast.error(e instanceof ApiError ? e.message : t("Couldn’t record your vote"));
      }
    } finally {
      setBusy(null);
    }
  };

  const max = Math.max(...poll.options.map((o) => o.votes), 0);

  return (
    <div
      ref={boxRef}
      data-testid="post-poll"
      className="mb-3 rounded-[14px] border border-[var(--z-border)] bg-[var(--z-surface-soft)] p-3"
      onClick={(e) => e.stopPropagation()}
    >
      <p className="mb-2.5 text-[15px] font-semibold leading-snug text-[var(--z-text)]">
        <ChartIcon size={16} className="mr-1.5 inline-block align-[-2px]" aria-hidden />
        {poll.question}
      </p>
      <div className="space-y-2" role="group" aria-label={poll.question}>
        {poll.options.map((o, i) => {
          const pct = poll.total ? Math.round((o.votes / poll.total) * 100) : 0;
          const mine = poll.myVote === i;
          const lead = showResults && o.votes === max && max > 0;
          return showResults ? (
            <div
              key={i}
              className="relative overflow-hidden rounded-[10px] border border-[var(--z-border)] bg-[var(--z-surface)]"
              aria-label={`${o.text}: ${pct}%`}
            >
              <div
                className={[
                  "absolute inset-y-0 left-0 transition-[width] duration-700 ease-out",
                  lead ? "bg-[var(--z-accent)]/25" : "bg-[var(--z-text)]/[0.07]",
                ].join(" ")}
                style={{ width: `${pct}%` }}
              />
              <div className="relative flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
                <span className={`min-w-0 truncate ${lead ? "font-semibold" : ""} text-[var(--z-text)]`}>
                  {o.text}
                  {mine ? <CheckIcon size={14} className="ml-1.5 inline-block align-[-2px] text-[var(--z-accent-text)]" aria-hidden /> : null}
                </span>
                <span className="shrink-0 font-semibold tabular-nums text-[var(--z-text)]">{pct}%</span>
              </div>
            </div>
          ) : (
            <button
              key={i}
              type="button"
              disabled={busy != null}
              onClick={() => void vote(i)}
              className="block w-full rounded-[10px] border border-[var(--z-accent)]/60 bg-[var(--z-surface)] px-3 py-2.5 text-center text-sm font-semibold text-[var(--z-accent-text)] transition-colors hover:bg-[var(--z-accent)]/10 disabled:opacity-60"
            >
              {o.text}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-[var(--z-muted)]">
        {t("{n} votes", { n: poll.total.toLocaleString() })} · {timeLeft(poll.endsAt, t)}
        {!poll.closed && !showResults ? ` · ${t("Results show after you vote")}` : ""}
      </p>
    </div>
  );
}
