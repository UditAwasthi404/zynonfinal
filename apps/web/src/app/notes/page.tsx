"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth } from "@/providers/auth-provider";
import { AppShell } from "@/components/layout/app-shell";
import { Avatar } from "@/components/profile/avatar";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { EmptyIcon } from "@/components/ui/empty-icon";
import { NoteComposer } from "@/components/notes/note-composer";
import { NoteSheet } from "@/components/notes/note-sheet";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { toast } from "@/components/ui/toaster";
import { MusicIcon } from "@/components/ui/icons";
import { HeartIcon } from "@/components/feed/post-icons";

/** "18h left" / "40m left" until a note expires. */
function timeLeft(expiresAt: string): string {
  const ms = new Date(expiresAt).getTime() - Date.now();
  if (!Number.isFinite(ms) || ms <= 0) return "expiring";
  const h = Math.floor(ms / 3_600_000);
  return h >= 1 ? `${h}h left` : `${Math.max(1, Math.floor(ms / 60_000))}m left`;
}
import { UserRowSkeleton } from "@/components/ui/skeleton";

export default function NotesPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [notes, setNotes] = useState<
    Awaited<ReturnType<typeof api.notesTray>>
  >([]);
  const [ready, setReady] = useState(false);
  const [composing, setComposing] = useState(false);
  const [selected, setSelected] = useState<
    Awaited<ReturnType<typeof api.notesTray>>[number] | null
  >(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [busyDelete, setBusyDelete] = useState(false);

  async function confirmDelete() {
    if (!deleting) return;
    setBusyDelete(true);
    try {
      await api.deleteNote(deleting);
      setNotes((prev) => prev.filter((n) => n.id !== deleting));
      toast.success("Note deleted");
    } catch {
      toast.error("Couldn't delete note");
    } finally {
      setBusyDelete(false);
      setDeleting(null);
    }
  }

  const reload = () =>
    void api
      .notesTray()
      .then(setNotes)
      .catch(() => undefined);

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace("/login?next=/notes");
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return;
    void api
      .notesTray()
      .then(setNotes)
      .catch(() => setNotes([]))
      .finally(() => setReady(true));
  }, [user]);

  if (loading || !user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-8">
        <UserRowSkeleton />
      </div>
    );
  }

  return (
    <AppShell>
      <main className="z-main z-enter">
        <header className="mb-6 flex items-end justify-between gap-3">
          <div>
            <h1 className="z-page-title">Notes</h1>
            <p className="z-page-sub">Short updates for friends · 24 hours</p>
          </div>
          <Button size="sm" onClick={() => setComposing(true)}>
            New note
          </Button>
        </header>

        {!ready ? (
          <UserRowSkeleton />
        ) : notes.length === 0 ? (
          <EmptyState
            icon={<EmptyIcon name="chat" />}
            title="No notes yet"
            description="Share a short thought — friends see it for 24 hours."
            action={
              <Button onClick={() => setComposing(true)}>Leave a note</Button>
            }
          />
        ) : (
          <ul className="divide-y divide-[var(--z-border)] rounded-[var(--z-radius)] border border-[var(--z-border)] bg-[var(--z-surface)]">
            {notes.map((n) => (
              <li
                key={n.id}
                className="flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-[var(--z-hover)]"
              >
                <button
                  type="button"
                  onClick={() => setSelected(n)}
                  className="flex min-w-0 flex-1 items-start gap-3 text-left"
                >
                  <Avatar
                    src={n.user.avatarUrl}
                    name={n.user.username}
                    size="sm"
                    className="!h-10 !w-10"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">
                      {n.user.id === user.id
                        ? "Your note"
                        : `@${n.user.username}`}
                      <span className="ml-2 text-xs font-normal text-[var(--z-muted)]">
                        {timeLeft(n.expiresAt)}
                      </span>
                    </p>
                    <p className="mt-0.5 text-sm leading-snug">{n.text}</p>
                    {n.audioTitle ? (
                      <p className="mt-1 flex items-center gap-1.5 text-[12px] font-medium text-[var(--z-accent)]">
                        <MusicIcon size={12} />
                        {n.audioTitle}
                      </p>
                    ) : null}
                    <p className="mt-1.5 flex items-center gap-3 text-[11px] text-[var(--z-muted)]">
                      <span className="inline-flex items-center gap-1">
                        <HeartIcon
                          filled={Boolean(n.likedByViewer)}
                          size={12}
                        />
                        {n.likesCount ?? 0}
                      </span>
                      {(n.repliesCount ?? 0) > 0 ? (
                        <span>
                          {n.repliesCount}{" "}
                          {n.repliesCount === 1 ? "reply" : "replies"}
                        </span>
                      ) : null}
                    </p>
                  </div>
                </button>
                {n.user.id === user.id ? (
                  <button
                    type="button"
                    onClick={() => setDeleting(n.id)}
                    className="shrink-0 text-xs font-semibold text-[var(--z-muted)] hover:text-[var(--z-danger)]"
                  >
                    Delete
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </main>
      <ConfirmDialog
        open={deleting !== null}
        title="Delete note?"
        description="Friends will no longer see it."
        confirmLabel="Delete"
        tone="danger"
        busy={busyDelete}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleting(null)}
      />
      <NoteComposer
        open={composing}
        onClose={() => setComposing(false)}
        onCreated={reload}
      />
      {selected ? (
        <NoteSheet
          note={selected}
          viewerId={user.id}
          onClose={() => setSelected(null)}
          onDeleted={reload}
          onUpdated={(patch) => {
            setSelected((n) => (n ? { ...n, ...patch } : n));
            setNotes((list) =>
              list.map((n) =>
                n.id === selected.id ? { ...n, ...patch } : n,
              ),
            );
          }}
        />
      ) : null}
    </AppShell>
  );
}
