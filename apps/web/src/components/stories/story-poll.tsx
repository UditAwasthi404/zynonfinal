"use client";

import { useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { StoryPollResult } from "@/lib/types";
import { toast } from "@/components/ui/toaster";
import { CheckIcon } from "@/components/ui/icons";

/**
 * Interactive poll sticker: tap an option to vote, then everyone's split
 * animates in. The author sees live results without voting.
 */
export function StoryPoll({
  storyId,
  stickerIndex,
  question,
  options,
  isOwn,
}: {
  storyId: string;
  stickerIndex: number;
  question: string;
  options: string[];
  isOwn: boolean;
}) {
  const [result, setResult] = useState<StoryPollResult | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void api
      .storyPoll(storyId, stickerIndex)
      .then((r) => !cancelled && setResult(r))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [storyId, stickerIndex]);

  const showResults = isOwn || result?.myVote != null;

  async function vote(option: number) {
    if (busy || showResults) return;
    setBusy(true);
    // Optimistic: count our vote immediately.
    setResult((prev) => {
      const counts = prev?.counts.slice() ?? options.map(() => 0);
      counts[option] = (counts[option] ?? 0) + 1;
      return {
        stickerIndex,
        counts,
        total: counts.reduce((a, b) => a + b, 0),
        myVote: option,
      };
    });
    try {
      setResult(await api.voteStoryPoll(storyId, stickerIndex, option));
    } catch (err) {
      setResult((prev) => (prev ? { ...prev, myVote: null } : prev));
      toast.error(err instanceof ApiError ? err.message : "Couldn't vote");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="pointer-events-auto w-full max-w-[240px] rounded-2xl bg-white/95 p-3 text-black shadow-lg"
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <p className="mb-2.5 text-center text-sm font-bold">{question}</p>
      <div className="space-y-1.5">
        {options.map((o, i) => {
          const count = result?.counts[i] ?? 0;
          const pct = result?.total ? Math.round((count / result.total) * 100) : 0;
          const mine = result?.myVote === i;
          return (
            <button
              key={i}
              type="button"
              disabled={showResults || busy}
              onClick={() => void vote(i)}
              aria-label={showResults ? `${o}: ${pct}%` : `Vote ${o}`}
              className="relative flex w-full items-center justify-between overflow-hidden rounded-xl border border-black/10 px-3 py-2 text-left text-[13px] font-semibold transition-transform enabled:active:scale-[0.98] motion-reduce:transform-none"
            >
              {showResults ? (
                <span
                  aria-hidden
                  className={[
                    "absolute inset-y-0 left-0 transition-[width] duration-500 ease-out motion-reduce:transition-none",
                    mine ? "bg-[var(--z-accent)]/30" : "bg-black/10",
                  ].join(" ")}
                  style={{ width: `${pct}%` }}
                />
              ) : null}
              <span className="relative inline-flex min-w-0 items-center gap-1 truncate">
                {o}
                {mine ? <CheckIcon size={12} className="shrink-0 text-[var(--z-accent-text)]" aria-hidden /> : null}
              </span>
              {showResults ? (
                <span className="relative ml-2 tabular-nums">{pct}%</span>
              ) : null}
            </button>
          );
        })}
      </div>
      {isOwn ? (
        <p className="mt-2 text-center text-[11px] text-black/60">
          {result?.total ?? 0} vote{result?.total === 1 ? "" : "s"}
        </p>
      ) : null}
    </div>
  );
}
