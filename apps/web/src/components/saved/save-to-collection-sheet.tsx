"use client";

import { useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { SaveCollection } from "@/lib/types";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { toast } from "@/components/ui/toaster";
import { CollectionCover } from "./collection-cover";
import { CheckIcon } from "@/components/ui/icons";

/**
 * Pick (or create) the collection a saved post belongs to. Saves the post
 * first if it isn't saved yet. `current` = its collection now (null = none).
 */
export function SaveToCollectionSheet({
  open,
  onClose,
  postIds,
  current = null,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  postIds: string[];
  current?: string | null;
  onSaved?: (collectionId: string | null, collectionName: string | null) => void;
}) {
  const [collections, setCollections] = useState<SaveCollection[] | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    api
      .listCollections()
      .then((m) => {
        if (alive) setCollections(m.collections);
      })
      .catch(() => {
        if (alive) setCollections([]);
      });
    return () => {
      alive = false;
    };
  }, [open]);

  async function pick(c: SaveCollection | null) {
    if (busy) return;
    setBusy(true);
    try {
      for (const id of postIds) await api.savePost(id, c?.id ?? null);
      onSaved?.(c?.id ?? null, c?.name ?? null);
      const what = postIds.length > 1 ? `${postIds.length} posts` : "";
      toast.success(c ? `${what ? `Moved ${what} to` : "Saved to"} ${c.name}` : `Removed ${what || "post"} from collection`.replace("  ", " "));
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not save");
    } finally {
      setBusy(false);
    }
  }

  async function createAndPick() {
    const n = name.trim();
    if (!n || busy) return;
    setBusy(true);
    try {
      const c = await api.createCollection(n);
      setName("");
      setBusy(false);
      await pick(c);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not create");
      setBusy(false);
    }
  }

  return (
    <BottomSheet open={open} onClose={onClose} label="Save to collection">
      <div className="px-4 pb-4 pt-1">
        <h2 className="mb-3 text-center text-[15px] font-bold">Save to collection</h2>
        {collections === null ? (
          <p className="py-6 text-center text-[13px] text-[var(--z-muted)]">Loading…</p>
        ) : (
          <ul className="z-collection-pick grid max-h-[40vh] grid-cols-3 gap-3 overflow-y-auto pb-1 sm:grid-cols-4">
            {collections.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void pick(current === c.id ? null : c)}
                  aria-pressed={current === c.id}
                  className="w-full text-left"
                >
                  <span className="relative block">
                    <CollectionCover covers={c.covers} />
                    {current === c.id ? (
                      <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--z-accent)] text-[11px] font-bold text-[var(--z-ink-fg)]">
                        <CheckIcon size={12} aria-hidden />
                      </span>
                    ) : null}
                  </span>
                  <span className="mt-1 block truncate text-[12px] font-semibold">{c.name}</span>
                  <span className="block text-[11px] text-[var(--z-muted)]">{c.postsCount} {c.postsCount === 1 ? "post" : "posts"}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <form
          className="mt-3 flex gap-2 border-t border-[var(--z-border)] pt-3"
          onSubmit={(e) => {
            e.preventDefault();
            void createAndPick();
          }}
        >
          <input
            value={name}
            onChange={(e) => setName(e.target.value.slice(0, 60))}
            placeholder="New collection"
            aria-label="New collection name"
            className="h-10 flex-1 rounded-lg border border-[var(--z-border)] bg-[var(--z-bg)] px-3 text-sm"
          />
          <button
            type="submit"
            disabled={!name.trim() || busy}
            className="rounded-lg bg-[var(--z-accent)] px-4 text-[13px] font-semibold text-[var(--z-ink-fg)] disabled:opacity-50"
          >
            Create
          </button>
        </form>
      </div>
    </BottomSheet>
  );
}
