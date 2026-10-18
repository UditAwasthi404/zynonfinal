"use client";

import { useT } from "@/lib/i18n";
import { ApiError, api } from "@/lib/api";
import { postAbsoluteUrl } from "@/lib/post-url";
import { RecipientPicker } from "@/components/ui/recipient-picker";
import { toast } from "@/components/ui/toaster";

function ShareAction({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-1 items-center justify-center gap-2 rounded-[var(--z-radius-sm)] border border-[var(--z-border)] px-3 py-2 text-sm font-semibold transition-colors hover:bg-[var(--z-hover)] active:scale-[0.98] motion-reduce:transform-none"
    >
      <svg
        viewBox="0 0 24 24"
        className="h-4 w-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        {children}
      </svg>
      {label}
    </button>
  );
}

export function SharePostModal({
  open,
  postId,
  onClose,
}: {
  open: boolean;
  postId: string;
  onClose: () => void;
}) {
  const t = useT();
  const canNativeShare =
    typeof navigator !== "undefined" && typeof navigator.share === "function";

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(postAbsoluteUrl(postId));
      toast.success(t("Link copied"));
      onClose();
    } catch {
      toast.error(t("Couldn't copy link"));
    }
  }

  async function nativeShare() {
    try {
      await navigator.share({ url: postAbsoluteUrl(postId) });
      onClose();
    } catch {
      /* user dismissed the share sheet */
    }
  }

  return (
    <RecipientPicker
      open={open}
      title={t("Share post")}
      confirmLabel={t("Send")}
      allowNote
      onClose={onClose}
      extraActions={
        <>
          <ShareAction label={t("Copy link")} onClick={() => void copyLink()}>
            <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
          </ShareAction>
          {canNativeShare ? (
            <ShareAction label={t("Share to…")} onClick={() => void nativeShare()}>
              <path d="M12 3v12M7 8l5-5 5 5M5 14v6h14v-6" />
            </ShareAction>
          ) : null}
        </>
      }
      onConfirm={async ({ usernames, conversationIds, note }) => {
        try {
          await api.sharePost({
            postId,
            usernames,
            conversationIds,
            text: note || undefined,
          });
          const n = usernames.length + conversationIds.length;
          toast.success(n > 1 ? t("Sent to {n} chats", { n }) : t("Sent"));
        } catch (err) {
          if (err instanceof ApiError) throw err;
          throw new Error(t("Could not share"));
        }
      }}
    />
  );
}
