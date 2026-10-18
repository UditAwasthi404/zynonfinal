"use client";

import { useT } from "@/lib/i18n";
import { useMessagesUi } from "@/components/messages/messages-context";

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
  const { openCompose } = useMessagesUi();
  const t = useT();

  return (
    <div className="z-enter flex flex-1 flex-col items-center justify-center px-8 text-center">
      <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-[var(--z-accent-soft)] text-[var(--z-accent)]">
        <PaperPlaneIcon className="h-12 w-12" />
      </div>
      <h2 className="z-page-title">{t("Your messages")}</h2>
      <p className="z-page-sub mt-2 max-w-sm">
        {t("Send photos, voice notes, and GIFs — or start a group chat with friends.")}
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => openCompose()}
          className="h-10 rounded-full bg-[var(--z-accent)] px-5 text-sm font-medium text-[var(--z-ink-fg)] transition-colors hover:bg-[var(--z-accent-hover)]"
        >
          {t("Send message")}
        </button>
      </div>
    </div>
  );
}
