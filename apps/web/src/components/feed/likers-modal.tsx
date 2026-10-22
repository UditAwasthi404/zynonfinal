"use client";

import { useT } from "@/lib/i18n";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ApiError, api } from "@/lib/api";
import type { ChatUser } from "@/lib/types";
import { Avatar } from "@/components/profile/avatar";
import { Modal } from "@/components/profile/modal";
import { UserRowSkeleton } from "@/components/ui/skeleton";

type LikerRow = ChatUser & { likedAt?: string; viewedAt?: string };

export function LikersModal({
  open,
  title,
  sourceKey,
  onClose,
  load,
  layer = "default",
}: {
  open: boolean;
  title: string;
  /** Stable id so we refetch when the target changes */
  sourceKey: string;
  onClose: () => void;
  load: () => Promise<{ count: number; items: LikerRow[] }>;
  layer?: "default" | "story";
}) {
  const t = useT();
  const [items, setItems] = useState<LikerRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setItems(null);
    setError(null);
    void load()
      .then((page) => {
        if (!cancelled) setItems(page.items);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof ApiError ? err.message : t("Could not load"));
        setItems([]);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load keyed by sourceKey
  }, [open, sourceKey]);

  return (
    <Modal open={open} title={t(title)} onClose={onClose} layer={layer}>
      {error ? (
        <p className="px-1 py-4 text-sm text-[var(--z-accent-text)]">{error}</p>
      ) : items === null ? (
        <UserRowSkeleton count={4} />
      ) : items.length === 0 ? (
        <p className="px-1 py-8 text-center text-sm text-[var(--z-muted)]">
          {t("Nobody yet")}
        </p>
      ) : (
        <ul className="flex flex-col gap-1">
          {items.map((u) => (
            <li key={u.id}>
              <Link
                href={`/${u.username}`}
                onClick={onClose}
                className="flex items-center gap-3 rounded-[var(--z-radius)] px-2 py-2.5 hover:bg-[var(--z-hover)]"
              >
                <Avatar src={u.avatarUrl} name={u.username} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{u.username}</p>
                  {u.fullName ? (
                    <p className="truncate text-xs text-[var(--z-muted)]">
                      {u.fullName}
                    </p>
                  ) : null}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

export function PostLikersModal({
  open,
  postId,
  onClose,
}: {
  open: boolean;
  postId: string;
  onClose: () => void;
}) {
  const t = useT();
  return (
    <LikersModal
      open={open}
      title={t("Likes")}
      sourceKey={postId}
      onClose={onClose}
      load={() => api.listPostLikers(postId)}
    />
  );
}
