"use client";

import { useState } from "react";
import type { MessageReaction } from "@/lib/types";

/**
 * In-chat quick polls and Rock-Paper-Scissors, built on plain TEXT messages
 * + message reactions so they need no schema change and still read fine on
 * clients that don't render them (e.g. the mobile app):
 *
 *   📊 Poll: Where should we eat?
 *   1️⃣ Canteen
 *   2️⃣ Dominos
 *   React with a number to vote
 *
 * A vote is the reaction with that number emoji (one reaction per person,
 * so changing your reaction changes your vote).
 */
export const NUM_EMOJI = ["1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣", "6️⃣"];
const POLL_HEAD = "📊 Poll: ";
const POLL_FOOT = "React with a number to vote";

export function pollText(question: string, options: string[]) {
  return [
    `${POLL_HEAD}${question.trim()}`,
    ...options.map((o, i) => `${NUM_EMOJI[i]} ${o.trim()}`),
    POLL_FOOT,
  ].join("\n");
}

export function parsePoll(text: string | null | undefined) {
  if (!text || !text.startsWith(POLL_HEAD)) return null;
  const lines = text.split("\n");
  const question = lines[0].slice(POLL_HEAD.length).trim();
  const options: string[] = [];
  for (const l of lines.slice(1)) {
    const i = NUM_EMOJI.findIndex((e) => l.startsWith(`${e} `));
    if (i === options.length) options.push(l.slice(NUM_EMOJI[i].length + 1));
  }
  return question && options.length >= 2 ? { question, options } : null;
}

export function PollCard({
  question,
  options,
  reactions,
  own,
  onVote,
}: {
  question: string;
  options: string[];
  reactions: MessageReaction[];
  own: boolean;
  onVote: (emoji: string) => void;
}) {
  const votes = options.map((_, i) => reactions.filter((r) => r.emoji === NUM_EMOJI[i]));
  const total = votes.reduce((n, v) => n + v.length, 0);
  const mine = votes.findIndex((v) => v.some((r) => r.isOwn));
  return (
    <div className={["w-[min(280px,70vw)] rounded-[20px] p-3.5", own ? "bg-white/10" : ""].join(" ")}>
      <p className="text-[11px] font-semibold opacity-70">Poll · {total} {total === 1 ? "vote" : "votes"}</p>
      <p className="mt-0.5 text-[15px] font-semibold leading-snug">{question}</p>
      <ul className="mt-3 space-y-1.5">
        {options.map((o, i) => {
          const pct = total ? Math.round((votes[i].length / total) * 100) : 0;
          const picked = mine === i;
          return (
            <li key={i}>
              <button
                type="button"
                aria-pressed={picked}
                title={
                  (mine >= 0 || own) && votes[i].length
                    ? votes[i].map((r) => (r.isOwn ? "You" : `@${r.username}`)).join(", ")
                    : undefined
                }
                onClick={() => onVote(NUM_EMOJI[i])}
                className={[
                  "z-press relative flex w-full items-center justify-between gap-2 overflow-hidden rounded-[14px] border px-3 py-2.5 text-left text-[13px] font-medium transition",
                  picked
                    ? "border-current"
                    : own
                      ? "border-white/25 hover:border-white/50"
                      : "border-[var(--z-border-strong)] hover:border-[var(--z-text)]",
                ].join(" ")}
              >
                <span
                  aria-hidden
                  className={["absolute inset-y-0 left-0 transition-[width] duration-500", own ? "bg-white/15" : "bg-[var(--z-accent-soft)]"].join(" ")}
                  style={{ width: mine >= 0 || own ? `${pct}%` : 0 }}
                />
                <span className="relative min-w-0 truncate">{o}</span>
                {mine >= 0 || own ? <span className="relative shrink-0 tabular-nums opacity-80">{pct}%</span> : null}
              </button>
            </li>
          );
        })}
      </ul>
      {mine < 0 && !own ? (
        <p className="mt-2 text-[11px] opacity-60">Tap to vote · results show after you vote</p>
      ) : total ? (
        <p className="mt-2 truncate text-[11px] opacity-60">
          {reactions
            .filter((r) => NUM_EMOJI.includes(r.emoji))
            .slice(0, 3)
            .map((r) => (r.isOwn ? "You" : `@${r.username}`))
            .join(", ")}
          {total > 3 ? ` +${total - 3}` : ""} voted
        </p>
      ) : null}
    </div>
  );
}

/* ---------- Rock · Paper · Scissors ---------- */

const RPS_HEAD = "🎮 Rock Paper Scissors!";
export const RPS = [
  { emoji: "✊", name: "Rock", beats: "✌️" },
  { emoji: "✋", name: "Paper", beats: "✊" },
  { emoji: "✌️", name: "Scissors", beats: "✋" },
];

export function rpsText() {
  return `${RPS_HEAD}\nReact with ✊ ✋ or ✌️ — first two players count`;
}

export function isRps(text: string | null | undefined) {
  return Boolean(text?.startsWith(RPS_HEAD));
}

export function RpsCard({
  reactions,
  own,
  onPick,
  onRematch,
}: {
  reactions: MessageReaction[];
  own: boolean;
  onPick: (emoji: string) => void;
  onRematch?: () => void;
}) {
  const plays = reactions.filter((r) => RPS.some((x) => x.emoji === r.emoji)).slice(0, 2);
  const mine = plays.find((p) => p.isOwn);
  const done = plays.length === 2;
  let result: string | null = null;
  if (done) {
    const [a, b] = plays;
    if (a.emoji === b.emoji) result = "It’s a draw!";
    else {
      const winner = RPS.find((x) => x.emoji === a.emoji)!.beats === b.emoji ? a : b;
      result = winner.isOwn ? "You win 🎉" : `@${winner.username} wins`;
    }
  }
  const [hover, setHover] = useState<string | null>(null);
  return (
    <div className={["w-[min(260px,68vw)] rounded-[20px] p-3.5 text-center", own ? "bg-white/10" : ""].join(" ")}>
      <p className="text-[15px] font-semibold">Rock · Paper · Scissors</p>
      {done ? (
        <>
          <p className="mt-3 text-[34px] leading-none" aria-label={`${plays[0].username} played ${plays[0].emoji}, ${plays[1].username} played ${plays[1].emoji}`}>
            {plays[0].emoji} <span className="text-[14px] align-middle opacity-60">vs</span> {plays[1].emoji}
          </p>
          <p className="mt-2 text-[13px] font-semibold">{result}</p>
          {onRematch && plays.some((p) => p.isOwn) ? (
            <button
              type="button"
              onClick={onRematch}
              className={[
                "z-press mt-3 h-8 rounded-full px-4 text-[12px] font-semibold",
                own ? "bg-white/20 hover:bg-white/30" : "bg-[var(--z-surface-soft)] hover:bg-[var(--z-hover)]",
              ].join(" ")}
            >
              Rematch
            </button>
          ) : null}
        </>
      ) : (
        <>
          <p className="mt-1 text-[12px] opacity-70">
            {plays.length === 0 ? "Pick your move" : mine ? "Waiting for an opponent…" : `@${plays[0].username} has played — your turn`}
          </p>
          <div className="mt-3 flex justify-center gap-2">
            {RPS.map((x) => (
              <button
                key={x.emoji}
                type="button"
                disabled={Boolean(mine)}
                aria-label={x.name}
                onMouseEnter={() => setHover(x.emoji)}
                onMouseLeave={() => setHover(null)}
                onClick={() => onPick(x.emoji)}
                className={[
                  "z-press flex h-12 w-12 items-center justify-center rounded-full text-[24px] transition disabled:opacity-40",
                  own ? "bg-white/15 hover:bg-white/25" : "bg-[var(--z-surface-soft)] hover:bg-[var(--z-surface-high)]",
                  mine?.emoji === x.emoji ? "ring-2 ring-current" : "",
                  hover === x.emoji ? "scale-110" : "",
                ].join(" ")}
              >
                {mine ? (mine.emoji === x.emoji ? x.emoji : "") : x.emoji}
              </button>
            ))}
          </div>
          {mine ? <p className="mt-2 text-[11px] opacity-60">Your move is hidden until someone else plays</p> : null}
        </>
      )}
    </div>
  );
}

/* ---------- composer sheet ---------- */

export function QuickPollForm({ onSubmit, onCancel }: { onSubmit: (q: string, opts: string[]) => void; onCancel: () => void }) {
  const [q, setQ] = useState("");
  const [opts, setOpts] = useState(["", ""]);
  const valid = q.trim() && opts.filter((o) => o.trim()).length >= 2;
  const field = "h-11 w-full rounded-[14px] border border-[var(--z-border)] bg-[var(--z-surface-soft)] px-3.5 text-[14px] outline-none focus:border-[var(--z-accent)] focus:bg-[var(--z-surface)]";
  return (
    <form
      className="space-y-2.5 p-1"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onSubmit(q.trim().slice(0, 120), opts.map((o) => o.trim()).filter(Boolean).slice(0, 6).map((o) => o.slice(0, 40)));
      }}
    >
      <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask the group…" aria-label="Poll question" className={field} />
      {opts.map((o, i) => (
        <input
          key={i}
          value={o}
          onChange={(e) => setOpts((l) => l.map((x, k) => (k === i ? e.target.value : x)))}
          placeholder={`Option ${i + 1}`}
          aria-label={`Option ${i + 1}`}
          className={field}
        />
      ))}
      <div className="flex items-center justify-between pt-1">
        {opts.length < 6 ? (
          <button type="button" onClick={() => setOpts((l) => [...l, ""])} className="rounded-full px-3 py-1.5 text-[13px] font-semibold text-[var(--z-accent-text)] hover:bg-[var(--z-accent-soft)]">
            + Add option
          </button>
        ) : <span />}
        <div className="flex gap-2">
          <button type="button" onClick={onCancel} className="h-9 rounded-full px-4 text-[13px] font-semibold hover:bg-[var(--z-hover)]">Cancel</button>
          <button type="submit" disabled={!valid} className="h-9 rounded-full bg-[var(--z-accent)] px-4 text-[13px] font-semibold text-white disabled:opacity-40">Send poll</button>
        </div>
      </div>
    </form>
  );
}
