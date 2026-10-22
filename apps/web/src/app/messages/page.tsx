"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useT } from "@/lib/i18n";
import { useMessagesUi } from "@/components/messages/messages-context";
import { LockIcon } from "@/components/ui/icons";
import { Link005 } from "@/components/ui/skiper-ui/skiper40";
import {
  AuroraShaderCanvas,
  MagneticWrap,
  Tilt3DCard,
} from "@/components/ui/animmaster/animmaster-effects";

function PaperPlaneIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 96 96"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      className={className}
    >
      <circle cx="48" cy="48" r="40" />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M30 48.5 66 30l-14 40-7.5-15.5L30 48.5z"
      />
    </svg>
  );
}

export default function MessagesInboxPage() {
  const { openCompose, openGroup } = useMessagesUi();
  const t = useT();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);
      if (inInput || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key.toLowerCase() === "n") {
        e.preventDefault();
        openCompose();
      } else if (e.key.toLowerCase() === "g") {
        e.preventDefault();
        openGroup();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openCompose, openGroup]);

  return (
    <div className="z-enter relative flex flex-1 flex-col items-center justify-center overflow-hidden px-8 text-center">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-45"
        style={{
          maskImage: "radial-gradient(ellipse 55% 50% at 50% 45%, black 0%, transparent 75%)",
          WebkitMaskImage: "radial-gradient(ellipse 55% 50% at 50% 45%, black 0%, transparent 75%)",
        }}
      >
        <AuroraShaderCanvas intensity={0.45} />
      </div>
      <Tilt3DCard maxTilt={8} className="relative z-10">
        <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-full border border-[var(--z-border-strong)] bg-[image:var(--z-grad-soft)] text-[var(--z-accent)] shadow-[var(--z-shadow-soft)] backdrop-blur-md">
          <PaperPlaneIcon className="h-11 w-11" />
        </div>
      </Tilt3DCard>
      <h2 className="z-page-title relative z-10">
        {t("Your messages")}
      </h2>
      <p className="z-page-sub relative z-10 mt-2 max-w-sm">
        {t("Send photos, voice notes, and GIFs — or start a group chat with friends.")}
      </p>

      <div className="relative z-10 mt-6 flex flex-wrap items-center justify-center gap-2.5">
        <MagneticWrap strength={0.25}>
          <button
            type="button"
            onClick={() => openCompose()}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-[image:var(--z-grad-primary)] px-5 text-sm font-semibold text-white shadow-[0_8px_22px_-4px_rgba(215,25,33,0.5)] transition-opacity hover:opacity-92"
          >
            <span>{t("Send message")}</span>
            <kbd className="hidden rounded border border-white/30 bg-white/10 px-1.5 py-0.5 font-mono text-[10px] sm:inline-block">
              N
            </kbd>
          </button>
        </MagneticWrap>
        <MagneticWrap strength={0.2}>
          <button
            type="button"
            onClick={() => openGroup()}
            className="inline-flex h-10 items-center gap-2 rounded-full border border-[var(--z-border-strong)] bg-[var(--z-surface)] px-4 text-sm font-medium text-[var(--z-text)] transition-colors hover:bg-[var(--z-hover)]"
          >
            <span>New group</span>
            <kbd className="hidden rounded border border-[var(--z-border)] bg-[var(--z-surface-soft)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--z-muted)] sm:inline-block">
              G
            </kbd>
          </button>
        </MagneticWrap>
        <Link005
          href="/map"
          className="inline-flex h-10 items-center rounded-full border border-[var(--z-border-strong)] bg-[var(--z-surface)] px-4 text-sm font-medium text-[var(--z-text)]"
        >
          Friend map
        </Link005>
      </div>

      <p className="relative z-10 mt-8 inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--z-muted)]">
        <LockIcon size={11} aria-hidden />
        <span>Personal messages are end-to-end encrypted</span>
      </p>
    </div>
  );
}
