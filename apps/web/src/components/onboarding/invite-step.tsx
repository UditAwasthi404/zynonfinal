"use client";

import { inviteUrl } from "@/lib/invite";
import { toast } from "@/components/ui/toaster";

/** Share your invite link; friends who join through it earn you the badge. */
export function InviteStep({ username }: { username: string }) {
  const url = inviteUrl(username);
  const text = `I’m on Zynon — join me: ${url}`;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 rounded-[18px] bg-[var(--z-surface-soft)] p-1.5 pl-4">
        <span className="min-w-0 flex-1 truncate font-mono text-[13px]">{url.replace(/^https?:\/\//, "")}</span>
        <button
          type="button"
          onClick={() =>
            void navigator.clipboard
              ?.writeText(url)
              .then(() => toast.message("Invite link copied", 1800))
              .catch(() => toast.error("Couldn’t copy"))
          }
          className="z-press h-9 shrink-0 rounded-full bg-[var(--z-surface)] px-4 text-[13px] font-semibold shadow-[var(--z-shadow-soft)]"
        >
          Copy
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        <a
          href={`https://wa.me/?text=${encodeURIComponent(text)}`}
          target="_blank"
          rel="noreferrer"
          className="z-press inline-flex h-11 items-center rounded-full bg-[#25d366] px-5 text-[14px] font-semibold text-white"
        >
          WhatsApp
        </a>
        {typeof navigator !== "undefined" && "share" in navigator ? (
          <button
            type="button"
            onClick={() => void navigator.share({ text, url }).catch(() => {})}
            className="z-press h-11 rounded-full bg-[var(--z-surface-soft)] px-5 text-[14px] font-semibold"
          >
            More…
          </button>
        ) : null}
      </div>
      <p className="flex items-start gap-2 text-[13px] leading-relaxed text-[var(--z-muted)]">
        <span aria-hidden>🏅</span>
        When a friend joins with your link you get the Connector badge on your profile.
      </p>
    </div>
  );
}
