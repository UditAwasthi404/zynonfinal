"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { mediaUrl } from "@/lib/media-url";
import type { StoryHighlight, StoryItem } from "@/lib/types";
import { Modal } from "@/components/profile/modal";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { MediaFrame } from "@/components/media/media-frame";

export function HighlightsRow({
  username,
  isOwnProfile,
}: {
  username: string;
  isOwnProfile: boolean;
}) {
  const [items, setItems] = useState<StoryHighlight[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{
    title: string;
    items: { id: string; imageUrl: string; mediaType?: string; caption?: string | null }[];
  } | null>(null);
  const [slide, setSlide] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await api.listHighlights(isOwnProfile ? undefined : username));
    } catch {
      setItems([]);
    }
  }, [username, isOwnProfile]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!openId) {
      setDetail(null);
      setSlide(0);
      return;
    }
    void api
      .getHighlight(openId)
      .then((h) => {
        setDetail({
          title: h.title,
          items: h.items.map((i) => ({
            id: i.id,
            imageUrl: i.imageUrl,
            mediaType: (i as StoryItem).mediaType,
            caption: i.caption ?? null,
          })),
        });
        setSlide(0);
      })
      .catch((err) =>
        setError(err instanceof ApiError ? err.message : "Could not open"),
      );
  }, [openId]);

  if (!items.length && !isOwnProfile) return null;

  const active = detail?.items[slide];

  return (
    <div className="mb-6">
      <div className="flex gap-4 overflow-x-auto px-1 pb-1">
        {isOwnProfile ? (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="flex w-16 shrink-0 flex-col items-center gap-1.5"
          >
            <span className="flex h-14 w-14 items-center justify-center rounded-full border border-dashed border-[var(--z-border)] text-xl text-[var(--z-muted)]">
              +
            </span>
            <span className="truncate text-[11px] font-medium text-[var(--z-muted)]">
              New
            </span>
          </button>
        ) : null}
        {items.map((h) => (
          <button
            key={h.id}
            type="button"
            onClick={() => setOpenId(h.id)}
            className="flex w-16 shrink-0 flex-col items-center gap-1.5"
          >
            <span className="h-14 w-14 overflow-hidden rounded-full border border-[var(--z-border)] bg-[var(--z-surface-soft)]">
              {h.coverUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={mediaUrl(h.coverUrl)}
                  alt=""
                  className="h-full w-full object-cover"
                />
              ) : null}
            </span>
            <span className="w-full truncate text-center text-[11px] font-medium">
              {h.title}
            </span>
          </button>
        ))}
      </div>

      <Modal
        open={createOpen}
        title="New highlight"
        onClose={() => {
          setCreateOpen(false);
          setTitle("");
        }}
        size="md"
      >
        <div className="space-y-3 p-4">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title"
            maxLength={40}
            className="h-10 w-full rounded-[var(--z-radius-sm)] border border-[var(--z-border)] px-3 text-sm"
          />
          <Button
            className="w-full"
            disabled={!title.trim()}
            onClick={() => {
              void api
                .createHighlight(title.trim())
                .then(() => {
                  setCreateOpen(false);
                  setTitle("");
                  return load();
                })
                .catch((err) =>
                  setError(
                    err instanceof ApiError ? err.message : "Could not create",
                  ),
                );
            }}
          >
            Create
          </Button>
        </div>
      </Modal>

      <Modal
        open={Boolean(openId)}
        title={detail?.title ?? "Highlight"}
        onClose={() => setOpenId(null)}
        size="lg"
      >
        <div className="p-4">
          {error ? (
            <p className="text-sm text-[var(--z-danger)]">{error}</p>
          ) : !active ? (
            <p className="py-8 text-center text-sm text-[var(--z-muted)]">
              {detail && detail.items.length === 0
                ? "No stories in this highlight yet. Add from an active story."
                : "Loading…"}
            </p>
          ) : (
            <div className="relative">
              <div className="relative mx-auto aspect-[9/16] max-h-[60vh] max-w-full overflow-hidden rounded-xl bg-black">
                <MediaFrame
                  key={active.id}
                  src={active.imageUrl}
                  mediaType={
                    (active.mediaType as "IMAGE" | "VIDEO" | undefined) ?? "IMAGE"
                  }
                  alt={active.caption ?? detail?.title ?? "Highlight"}
                  mode="story"
                />
              </div>
              {detail && detail.items.length > 1 ? (
                <div className="mt-3 flex justify-between">
                  <Button
                    variant="secondary"
                    disabled={slide <= 0}
                    onClick={() => setSlide((s) => Math.max(0, s - 1))}
                  >
                    Prev
                  </Button>
                  <span className="self-center text-xs text-[var(--z-muted)]">
                    {slide + 1} / {detail.items.length}
                  </span>
                  <Button
                    variant="secondary"
                    disabled={slide >= detail.items.length - 1}
                    onClick={() =>
                      setSlide((s) =>
                        Math.min(detail.items.length - 1, s + 1),
                      )
                    }
                  >
                    Next
                  </Button>
                </div>
              ) : null}
              {isOwnProfile && openId ? (
                <Button
                  variant="secondary"
                  className="mt-3 w-full"
                  onClick={() => setConfirmDeleteOpen(true)}
                >
                  Delete highlight
                </Button>
              ) : null}
            </div>
          )}
        </div>
      </Modal>
      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete highlight?"
        description="This removes the highlight from your profile. Your archived stories stay safe."
        confirmLabel="Delete"
        contextPreview={detail?.title}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          const targetId = openId;
          setConfirmDeleteOpen(false);
          if (!targetId) return;
          void api
            .deleteHighlight(targetId)
            .then(() => {
              setOpenId(null);
              return load();
            })
            .catch(() => undefined);
        }}
      />
    </div>
  );
}
