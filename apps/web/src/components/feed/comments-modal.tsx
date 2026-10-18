"use client";

import { useT } from "@/lib/i18n";
import type { PostItem } from "@/lib/types";
import { MediaFrame } from "@/components/media/media-frame";
import { Modal } from "@/components/profile/modal";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { useMediaQuery } from "@/lib/use-media-query";
import { CommentsPanel } from "./comments-panel";

export function CommentsModal({
  open,
  post,
  onClose,
  onCountChange,
}: {
  open: boolean;
  post: PostItem;
  onClose: () => void;
  onCountChange?: (count: number) => void;
}) {
  const t = useT();
  // Phones get an Instagram-style bottom sheet without the media pane.
  const narrow = useMediaQuery("(max-width: 1023px)");
  const panel = (
    <CommentsPanel active={open} post={post} onCountChange={onCountChange} />
  );

  if (narrow) {
    return (
      <BottomSheet open={open} onClose={onClose} label={t("Comments")}>
        <div className="flex h-[78dvh] flex-col">
          <p className="shrink-0 border-b border-[var(--z-border)] pb-2.5 pt-1 text-center text-sm font-semibold">
            {t("Comments")}
          </p>
          {panel}
        </div>
      </BottomSheet>
    );
  }

  return (
    <Modal
      open={open}
      title={t("Comments")}
      onClose={onClose}
      size="xl"
      bodyClassName="flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      <div className="grid min-h-0 flex-1 grid-rows-[minmax(180px,42%)_minmax(0,1fr)] lg:grid-rows-1 lg:grid-cols-[minmax(0,1.15fr)_minmax(280px,1fr)]">
        <div className="relative min-h-0 overflow-hidden border-b border-[var(--z-border)] bg-black lg:border-b-0 lg:border-r">
          <MediaFrame
            src={post.imageUrl}
            mediaType={post.mediaType}
            alt={post.caption ?? "Post"}
            mode="feed"
            autoPlay={post.mediaType === "VIDEO"}
            muted
            loop
            controls={post.mediaType === "VIDEO"}
            fit="contain"
          />
        </div>

        {panel}
      </div>
    </Modal>
  );
}

