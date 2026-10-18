"use client";

import Link from "next/link";
import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/providers/auth-provider";

type Phase = {
  id: string;
  title: string;
  status: "done" | "now" | "next" | "later";
  summary: string;
  above: string;
};

const PHASES: Phase[] = [
  {
    id: "Z0",
    title: "Truth & foundation",
    status: "done",
    summary: "Honest docs, privacy tests, feature flags, Redis ADR.",
    above: "Public roadmap — Instagram doesn’t publish one like this.",
  },
  {
    id: "Z1",
    title: "Content core+",
    status: "now",
    summary: "Carousel shipping; next: tags, edit, Favorites, Restrict.",
    above: "Drafts, alt-text prompts, visible Favorites boost.",
  },
  {
    id: "Z2",
    title: "Stories+",
    status: "later",
    summary: "Highlights, stickers, richer CF.",
    above: "Multi Close Friends lists, custom story TTL.",
  },
  {
    id: "Z3",
    title: "Mobile & push",
    status: "later",
    summary: "Full Expo parity + push notifications.",
    above: "Web never lags mobile; offline compose.",
  },
  {
    id: "Z4",
    title: "Honest discovery",
    status: "later",
    summary: "Transparent ranking + better Explore.",
    above: "Following default; Why this?; caught-up endcard.",
  },
  {
    id: "Z5",
    title: "Reels+",
    status: "later",
    summary: "Short-video surface with ABR.",
    above: "Following Reels + Focus mode + remix credit.",
  },
  {
    id: "Z6",
    title: "Messaging supremacy",
    status: "later",
    summary: "E2E default, polished calls, Notes.",
    above: "Chat without a phone number — already a wedge.",
  },
  {
    id: "Z7–Z10",
    title: "Safety, creators, live, scale",
    status: "later",
    summary: "Moderation OS, creator dial, Live, Redis scale.",
    above: "Panic mute, fair creator tools, host-owned live.",
  },
];

const STATUS_LABEL: Record<Phase["status"], string> = {
  done: "Shipped",
  now: "In progress",
  next: "Up next",
  later: "Planned",
};

export default function RoadmapPage() {
  const { user } = useAuth();

  const body = (
    <main className="mx-auto w-full max-w-2xl px-4 py-8">
      <p className="text-xs font-medium uppercase tracking-[0.14em] text-[var(--z-muted)]">
        Zynon
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[var(--z-text)]">
        Roadmap
      </h1>
      <p className="mt-3 text-[15px] leading-relaxed text-[var(--z-muted)]">
        How we match Instagram — then beat it on control, privacy, and messaging.
        Full plan lives in the repo docs; this page stays honest about status.
      </p>

      <ol className="mt-10 space-y-6">
        {PHASES.map((phase) => (
          <li
            key={phase.id}
            className="border-t border-[var(--z-border)] pt-6 first:border-t-0 first:pt-0"
          >
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="text-sm font-semibold text-[var(--z-text)]">
                {phase.id}
              </span>
              <span className="text-lg font-medium text-[var(--z-text)]">
                {phase.title}
              </span>
              <span
                className={
                  phase.status === "now"
                    ? "text-xs font-medium text-[var(--z-accent)]"
                    : "text-xs text-[var(--z-muted)]"
                }
              >
                {STATUS_LABEL[phase.status]}
              </span>
            </div>
            <p className="mt-2 text-[14px] leading-relaxed text-[var(--z-text)]">
              {phase.summary}
            </p>
            <p className="mt-1 text-[13px] leading-relaxed text-[var(--z-muted)]">
              Above IG: {phase.above}
            </p>
          </li>
        ))}
      </ol>

      <p className="mt-12 text-[13px] text-[var(--z-muted)]">
        Detail:{" "}
        <code className="text-[12px]">docs/zynon-above-instagram-plan.md</code>
        {!user ? (
          <>
            {" · "}
            <Link href="/login" className="underline underline-offset-2">
              Sign in
            </Link>
          </>
        ) : null}
      </p>
    </main>
  );

  if (user) {
    return <AppShell>{body}</AppShell>;
  }

  return (
    <div className="min-h-dvh bg-[var(--z-bg)] text-[var(--z-text)]">{body}</div>
  );
}
