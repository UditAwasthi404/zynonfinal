"use client";

import { useT } from "@/lib/i18n";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { CollectionCover as Cover, PostItem, SaveCollection } from "@/lib/types";
import { isVideoMedia } from "@/lib/media-kind";
import { SettingsPage } from "@/components/settings/settings-page";
import { CollectionCover } from "@/components/saved/collection-cover";
import { SaveToCollectionSheet } from "@/components/saved/save-to-collection-sheet";
import { BottomSheet, SheetItem } from "@/components/ui/bottom-sheet";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { toast } from "@/components/ui/toaster";
import { CheckIcon } from "@/components/ui/icons";

type Meta = {
  collections: SaveCollection[];
  uncategorizedCount: number;
  totalCount: number;
  allCovers: Cover[];
};

/** null = folder grid; "all" = every save; otherwise a collection id. */
type View = null | "all" | string;

export default function SavedSettingsPage() {
  const [meta, setMeta] = useState<Meta | null>(null);
  const t = useT();
  const [metaRev, setMetaRev] = useState(0);
  const [view, setView] = useState<View>(null);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api
      .listCollections()
      .then((m) => {
        if (!alive) return;
        setMeta({
          collections: m.collections,
          uncategorizedCount: m.uncategorizedCount,
          totalCount: m.totalCount ?? m.uncategorizedCount + m.collections.reduce((n, c) => n + c.postsCount, 0),
          allCovers: m.allCovers ?? [],
        });
      })
      .catch((err) => {
        if (alive) setError(err instanceof ApiError ? err.message : "Failed to load saved");
      });
    return () => {
      alive = false;
    };
  }, [metaRev]);

  const refresh = () => setMetaRev((n) => n + 1);

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    try {
      const c = await api.createCollection(name);
      setNewName("");
      setCreating(false);
      refresh();
      setView(c.id);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not create");
    }
  }

  const current = view && view !== "all" ? meta?.collections.find((c) => c.id === view) ?? null : null;

  if (view) {
    return (
      <CollectionView
        key={view}
        view={view}
        collection={current}
        totalCount={meta?.totalCount ?? 0}
        onBack={() => {
          setView(null);
          refresh();
        }}
        onChanged={refresh}
      />
    );
  }

  return (
    <SettingsPage title={t("Saved")} description={t("Only you can see what you've saved.")}>
      {error ? <p className="mb-3 text-sm text-[var(--z-danger)]">{error}</p> : null}
      {!meta ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="aspect-square animate-pulse rounded-xl bg-[var(--z-surface-soft)]" />
          ))}
        </div>
      ) : (
        <ul className="z-saved-folders grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3">
          <li>
            <FolderCard name={t("All posts")} count={meta.totalCount} covers={meta.allCovers} onOpen={() => setView("all")} />
          </li>
          {meta.collections.map((c) => (
            <li key={c.id}>
              <FolderCard name={c.name} count={c.postsCount} covers={c.covers} onOpen={() => setView(c.id)} />
            </li>
          ))}
          <li>
            {creating ? (
              <form onSubmit={onCreate} className="flex aspect-square flex-col justify-center gap-2 rounded-xl border border-dashed border-[var(--z-border)] p-3">
                <input
                  autoFocus
                  value={newName}
                  onChange={(e) => setNewName(e.target.value.slice(0, 60))}
                  placeholder="Collection name"
                  aria-label="Collection name"
                  className="h-10 rounded-lg border border-[var(--z-border)] bg-[var(--z-bg)] px-3 text-sm"
                />
                <div className="flex gap-2">
                  <button type="button" onClick={() => setCreating(false)} className="flex-1 rounded-lg bg-[var(--z-surface-soft)] py-2 text-[13px] font-semibold">
                    Cancel
                  </button>
                  <button type="submit" disabled={!newName.trim()} className="flex-1 rounded-lg bg-[var(--z-accent)] py-2 text-[13px] font-semibold text-[var(--z-ink-fg)] disabled:opacity-50">
                    Create
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setCreating(true)}
                className="flex aspect-square w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--z-border)] text-[var(--z-muted)] transition hover:border-[var(--z-text)] hover:text-[var(--z-text)]"
              >
                <span className="text-3xl leading-none">+</span>
                <span className="text-[13px] font-semibold">{t("New collection")}</span>
              </button>
            )}
          </li>
        </ul>
      )}
      {meta && meta.totalCount === 0 ? (
        <p className="mt-6 text-center text-[13px] text-[var(--z-muted)]">
          Tap the bookmark on any post to save it. Right-click it (or use “Save to collection” on the toast) to file it.
        </p>
      ) : null}
    </SettingsPage>
  );
}

function FolderCard({ name, count, covers, onOpen }: { name: string; count: number; covers?: Cover[]; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="group w-full text-left">
      <CollectionCover covers={covers} className="transition group-hover:opacity-90 group-active:scale-[0.98]" />
      <span className="mt-1.5 block truncate text-[14px] font-semibold">{name}</span>
      <span className="block text-[12px] text-[var(--z-muted)]">
        {count} {count === 1 ? "post" : "posts"}
      </span>
    </button>
  );
}

function CollectionView({
  view,
  collection,
  totalCount,
  onBack,
  onChanged,
}: {
  view: "all" | string;
  collection: SaveCollection | null;
  totalCount: number;
  onBack: () => void;
  onChanged: () => void;
}) {
  const t = useT();
  const [posts, setPosts] = useState<PostItem[] | null>(null);
  const [rev, setRev] = useState(0);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(collection?.name ?? "");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api
      .listSavedPosts(view === "all" ? undefined : { collectionId: view })
      .then((p) => {
        if (alive) setPosts(p);
      })
      .catch((err) => {
        if (alive) setError(err instanceof ApiError ? err.message : "Failed to load");
      });
    return () => {
      alive = false;
    };
  }, [view, rev]);

  const title = view === "all" ? "All posts" : collection?.name ?? "Collection";
  const count = posts?.length ?? (view === "all" ? totalCount : collection?.postsCount ?? 0);

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function exitSelect() {
    setSelecting(false);
    setSelected(new Set());
  }

  async function unsaveSelected() {
    const ids = [...selected];
    if (!ids.length) return;
    try {
      for (const id of ids) await api.unsavePost(id);
      setPosts((prev) => (prev ?? []).filter((p) => !selected.has(p.id)));
      toast.success(`Removed ${ids.length} from saved`);
      exitSelect();
      onChanged();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not unsave");
    }
  }

  async function rename(e: React.FormEvent) {
    e.preventDefault();
    if (!collection || !name.trim()) return;
    try {
      await api.renameCollection(collection.id, name.trim());
      setRenaming(false);
      onChanged();
      toast.success("Renamed");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not rename");
    }
  }

  async function remove() {
    if (!collection) return;
    try {
      await api.deleteCollection(collection.id);
      toast.success("Collection deleted");
      onBack();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not delete");
    }
  }

  return (
    <SettingsPage title={t("Saved")} description={t("Only you can see what you've saved.")}>
      <div className="mb-4 flex items-center gap-2">
        <button type="button" onClick={onBack} aria-label="Back to collections" className="-ml-2 rounded-full p-2 hover:bg-[var(--z-surface-soft)]">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
            <path d="M15 18l-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        {renaming ? (
          <form onSubmit={rename} className="flex flex-1 gap-2">
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, 60))}
              aria-label="Collection name"
              className="h-9 flex-1 rounded-lg border border-[var(--z-border)] bg-[var(--z-bg)] px-3 text-sm"
            />
            <button type="submit" className="rounded-lg bg-[var(--z-accent)] px-3 text-[13px] font-semibold text-[var(--z-ink-fg)]">
              Save
            </button>
          </form>
        ) : (
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[17px] font-bold">{title}</h2>
            <p className="text-[12px] text-[var(--z-muted)]">
              {count} {count === 1 ? "post" : "posts"}
            </p>
          </div>
        )}
        {!renaming && posts && posts.length > 0 ? (
          <button
            type="button"
            onClick={() => (selecting ? exitSelect() : setSelecting(true))}
            className="rounded-full bg-[var(--z-surface-soft)] px-3 py-1.5 text-[13px] font-semibold"
          >
            {selecting ? "Cancel" : "Select"}
          </button>
        ) : null}
        {collection && !renaming ? (
          <button type="button" onClick={() => setMenuOpen(true)} aria-label="Collection options" className="rounded-full p-2 hover:bg-[var(--z-surface-soft)]">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
              <circle cx="5" cy="12" r="1.8" />
              <circle cx="12" cy="12" r="1.8" />
              <circle cx="19" cy="12" r="1.8" />
            </svg>
          </button>
        ) : null}
      </div>

      {error ? <p className="mb-3 text-sm text-[var(--z-danger)]">{error}</p> : null}
      {posts === null ? (
        <div className="grid grid-cols-3 gap-1">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="aspect-square animate-pulse bg-[var(--z-surface-soft)]" />
          ))}
        </div>
      ) : posts.length === 0 ? (
        <p className="rounded-xl border border-[var(--z-border)] bg-[var(--z-surface)] px-4 py-10 text-center text-sm text-[var(--z-muted)]">
          {view === "all" ? "Nothing saved yet." : "No posts in this collection yet. Open All posts → Select to add some."}
        </p>
      ) : (
        <ul className="z-saved-grid grid grid-cols-3 gap-1">
          {posts.map((p) => {
            const first = p.media?.[0] ?? { url: p.imageUrl, mediaType: p.mediaType };
            const video = isVideoMedia(first.mediaType, first.url);
            const on = selected.has(p.id);
            const tile = (
              <span className="relative block aspect-square overflow-hidden bg-[var(--z-surface-soft)]">
                {video ? (
                  <video src={first.url} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={first.url} alt={p.caption ?? ""} loading="lazy" className="h-full w-full object-cover" />
                )}
                {(p.media?.length ?? 0) > 1 ? (
                  <span className="absolute right-1.5 top-1.5 text-[11px] font-bold text-white drop-shadow">⧉</span>
                ) : video ? (
                  <span className="absolute right-1.5 top-1.5 text-[11px] font-bold text-white drop-shadow">▶</span>
                ) : null}
                {selecting ? (
                  <span
                    className={[
                      "absolute left-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white text-[12px] font-bold",
                      on ? "bg-[var(--z-accent)] text-[var(--z-ink-fg)]" : "bg-black/25",
                    ].join(" ")}
                  >
                    {on ? <CheckIcon size={14} aria-hidden /> : null}
                  </span>
                ) : null}
                {selecting && on ? <span className="absolute inset-0 bg-white/25" /> : null}
              </span>
            );
            return (
              <li key={p.id}>
                {selecting ? (
                  <button type="button" onClick={() => toggle(p.id)} aria-pressed={on} aria-label={`Select post by ${p.author?.username ?? "user"}`} className="block w-full">
                    {tile}
                  </button>
                ) : (
                  <Link href={`/p/${p.id}`} className="block">
                    {tile}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {selecting ? (
        <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+4.5rem)] z-20 mt-4 flex items-center gap-2 rounded-2xl border border-[var(--z-border)] bg-[var(--z-surface)] p-2 shadow-lg md:bottom-4">
          <span className="flex-1 px-2 text-[13px] font-semibold">{selected.size} selected</span>
          <button
            type="button"
            disabled={!selected.size}
            onClick={() => setMoveOpen(true)}
            className="rounded-xl bg-[var(--z-accent)] px-4 py-2 text-[13px] font-semibold text-[var(--z-ink-fg)] disabled:opacity-50"
          >
            {view === "all" ? "Add to collection" : "Move"}
          </button>
          <button
            type="button"
            disabled={!selected.size}
            onClick={() => void unsaveSelected()}
            className="rounded-xl bg-[var(--z-surface-soft)] px-4 py-2 text-[13px] font-semibold text-[var(--z-danger)] disabled:opacity-50"
          >
            Unsave
          </button>
        </div>
      ) : null}

      {moveOpen ? (
        <SaveToCollectionSheet
          open
          postIds={[...selected]}
          current={view === "all" ? null : view}
          onClose={() => setMoveOpen(false)}
          onSaved={() => {
            exitSelect();
            setRev((n) => n + 1);
            onChanged();
          }}
        />
      ) : null}

      <BottomSheet open={menuOpen} onClose={() => setMenuOpen(false)} label="Collection options">
        <SheetItem
          onClick={() => {
            setMenuOpen(false);
            setName(collection?.name ?? "");
            setRenaming(true);
          }}
        >
          Rename collection
        </SheetItem>
        <SheetItem
          danger
          onClick={() => {
            setMenuOpen(false);
            setConfirmDeleteOpen(true);
          }}
        >
          Delete collection
        </SheetItem>
      </BottomSheet>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title={collection ? `Delete "${collection.name}"?` : "Delete collection?"}
        description="Posts in this collection will stay in All posts."
        confirmLabel="Delete"
        contextPreview={collection?.name}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          setConfirmDeleteOpen(false);
          void remove();
        }}
      />
    </SettingsPage>
  );
}
