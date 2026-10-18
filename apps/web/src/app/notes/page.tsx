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
import { UserRowSkeleton } from "@/components/ui/skeleton";

export default function NotesPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [notes, setNotes] = useState<
    Awaited<ReturnType<typeof api.notesTray>>
  >([]);
  const [ready, setReady] = useState(false);
  const [composing, setComposing] = useState(false);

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
              <li key={n.id} className="flex items-start gap-3 px-4 py-3.5">
                <Avatar
                  src={n.user.avatarUrl}
                  name={n.user.username}
                  size="sm"
                  className="!h-10 !w-10"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">@{n.user.username}</p>
                  <p className="mt-0.5 text-sm leading-snug">{n.text}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
      <NoteComposer
        open={composing}
        onClose={() => setComposing(false)}
        onCreated={reload}
      />
    </AppShell>
  );
}
