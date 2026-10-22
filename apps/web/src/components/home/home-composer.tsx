"use client";

import { useT } from "@/lib/i18n";
import Link from "next/link";
import { Avatar } from "@/components/profile/avatar";
import { BoltIcon, ChartIcon } from "@/components/ui/icons";
import {
  MagneticWrap,
  SpotlightCard,
} from "@/components/ui/animmaster/animmaster-effects";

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
    <section className="z-scale-in">
      <SpotlightCard className="p-3.5 shadow-[var(--z-shadow-soft)]">
        <div className="flex items-center gap-3">
          <Avatar
            src={avatarUrl}
            name={username}
            size="sm"
            className="!h-10 !w-10 ring-2 ring-[var(--z-border-strong)]"
          />
          <button
            type="button"
            onClick={onOpen}
            className="flex h-10 min-w-0 flex-1 items-center rounded-full border border-[var(--z-border)] bg-[var(--z-surface-soft)]/70 px-4 text-left text-[13px] text-[var(--z-muted)] transition-colors hover:border-[var(--z-border-strong)] hover:text-[var(--z-text)]"
          >
            <span className="truncate">
              {t("Share something, @{username}…", { username })}
            </span>
          </button>
          <MagneticWrap strength={0.22}>
            <button
              type="button"
              onClick={onOpen}
              className="rounded-full bg-[image:var(--z-grad-primary)] px-4 py-2 text-[12px] font-semibold text-white shadow-[0_4px_14px_-3px_var(--z-glow)] transition-transform active:scale-95"
            >
              {t("Create")}
            </button>
          </MagneticWrap>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[var(--z-border)] pt-2.5">
          <button
            type="button"
            onClick={onOpen}
            className="flex items-center justify-center gap-2 rounded-[10px] border border-transparent bg-[var(--z-surface-soft)]/60 py-1.5 text-[12px] font-semibold text-[var(--z-muted)] transition-colors hover:border-[var(--z-border)] hover:bg-[var(--z-hover)] hover:text-[var(--z-text)]"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--z-accent)]" />
            <span>{t("Photo / Video")}</span>
          </button>
          <Link
            href="/real"
            aria-label={t("Post a Real")}
            title={t("Post a Real")}
            className="flex items-center justify-center gap-1.5 rounded-[10px] border border-transparent bg-[var(--z-surface-soft)]/60 py-1.5 text-[12px] font-semibold text-[var(--z-muted)] transition-colors hover:border-[var(--z-border)] hover:bg-[var(--z-hover)] hover:text-[var(--z-text)]"
          >
            <BoltIcon size={14} className="text-[var(--z-accent-text)]" />
            <span>{t("Real")}</span>
          </Link>
          <Link
            href="/poll"
            aria-label={t("Start a poll")}
            title={t("Start a poll")}
            className="flex items-center justify-center gap-1.5 rounded-[10px] border border-transparent bg-[var(--z-surface-soft)]/60 py-1.5 text-[12px] font-semibold text-[var(--z-muted)] transition-colors hover:border-[var(--z-border)] hover:bg-[var(--z-hover)] hover:text-[var(--z-text)]"
          >
            <ChartIcon size={14} className="text-[var(--z-accent-text)]" />
            <span>{t("Poll")}</span>
          </Link>
        </div>
      </SpotlightCard>
    </section>
  );
}
