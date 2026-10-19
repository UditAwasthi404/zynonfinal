"use client";

import { useT } from "@/lib/i18n";
import Link from "next/link";
import { Avatar } from "@/components/profile/avatar";
import { BoltIcon, ChartIcon } from "@/components/ui/icons";

export function HomeComposer({
  username,
  avatarUrl,
  onOpen,
}: {
  username: string;
  avatarUrl: string | null;
  onOpen: () => void;
}) {
  const t = useT();
  return (
    <section className="z-scale-in flex items-stretch gap-2">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-[var(--z-border)] bg-[var(--z-surface)] px-4 py-3 text-left transition-transform active:scale-[0.99]"
      >
        <Avatar
          src={avatarUrl}
          name={username}
          size="sm"
          className="!h-10 !w-10 ring-2 ring-[var(--z-like)]/40"
        />
        <span className="min-w-0 flex-1 truncate text-[13px] text-[var(--z-muted)]">
          {t("Share something, @{username}…", { username })}
        </span>
        <span className="rounded-full bg-[var(--z-accent)] px-3.5 py-1.5 text-[12px] font-bold text-[var(--z-ink-fg)]">
          {t("Create")}
        </span>
      </button>
      <Link
        href="/real"
        aria-label={t("Post a Real")}
        title={t("Post a Real")}
        className="flex shrink-0 flex-col items-center justify-center rounded-xl border border-[var(--z-border)] bg-[var(--z-surface)] px-3 text-[11px] font-bold transition-transform active:scale-[0.97]"
      >
        <BoltIcon size={18} className="text-[var(--z-text)]" />
        <span className="mt-0.5">{t("Real")}</span>
      </Link>
      <Link
        href="/poll"
        aria-label={t("Start a poll")}
        title={t("Start a poll")}
        className="flex shrink-0 flex-col items-center justify-center rounded-xl border border-[var(--z-border)] bg-[var(--z-surface)] px-3 text-[11px] font-bold transition-transform active:scale-[0.97]"
      >
        <ChartIcon size={18} className="text-[var(--z-text)]" />
        <span className="mt-0.5">{t("Poll")}</span>
      </Link>
    </section>
  );
}
