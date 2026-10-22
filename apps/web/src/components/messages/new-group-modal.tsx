"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, api } from "@/lib/api";
import { seedThreadFromCreate } from "@/lib/message-cache";
import type { ProfileListUser } from "@/lib/types";
import { Modal } from "@/components/profile/modal";
import { Avatar } from "@/components/profile/avatar";
import { Button } from "@/components/ui/button";

export function NewGroupModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [q, setQ] = useState("");
  const [results, setResults] = useState<ProfileListUser[]>([]);
  const [picked, setPicked] = useState<ProfileListUser[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTitle("");
    setQ("");
    setResults([]);
    setPicked([]);
    setError(null);
    setBusy(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const term = q.trim();
    if (term.length < 1) {
      setResults([]);
      return;
    }
    const t = window.setTimeout(() => {
      void api
        .searchProfiles(term)
        .then(setResults)
        .catch(() => setResults([]));
    }, 200);
    return () => window.clearTimeout(t);
  }, [q, open]);

  function toggle(u: ProfileListUser) {
    setPicked((prev) => {
      if (prev.some((x) => x.id === u.id)) {
        return prev.filter((x) => x.id !== u.id);
      }
      return [...prev, u];
    });
  }

  async function onCreate() {
    if (picked.length < 2 || busy) return;
    setBusy(true);
    setError(null);
    try {
      const thread = await api.createGroup(
        title.trim() || "Group chat",
        picked.map((p) => p.username),
      );
      seedThreadFromCreate(thread);
      onClose();
      router.push(`/messages/${thread.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create group");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title="New group" onClose={onClose} wide>
      <div className="space-y-3 p-4">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Group name"
          maxLength={80}
          className="h-10 w-full rounded-[var(--z-radius-sm)] border border-[var(--z-border)] px-3 text-sm outline-none focus:border-[var(--z-accent)]"
        />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Add people…"
          className="h-10 w-full rounded-[var(--z-radius-sm)] border border-[var(--z-border)] px-3 text-sm outline-none focus:border-[var(--z-accent)]"
        />

        {picked.length ? (
          <div className="flex flex-wrap gap-1.5">
            {picked.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => toggle(p)}
                className="rounded-full bg-[var(--z-accent-soft)] px-2.5 py-1 text-xs font-medium text-[var(--z-accent-text)]"
              >
                @{p.username} ×
              </button>
            ))}
          </div>
        ) : null}

        <ul className="max-h-48 space-y-1 overflow-y-auto">
          {results.map((u) => {
            const on = picked.some((p) => p.id === u.id);
            return (
              <li key={u.id}>
                <button
                  type="button"
                  onClick={() => toggle(u)}
                  className={[
                    "flex w-full items-center gap-3 rounded-[var(--z-radius-sm)] px-2 py-2 text-left",
                    on ? "bg-[var(--z-accent-soft)]" : "hover:bg-[var(--z-hover)]",
                  ].join(" ")}
                >
                  <Avatar
                    src={u.avatarUrl}
                    name={u.fullName || u.username}
                    size="sm"
                    className="!h-9 !w-9"
                  />
                  <span className="text-sm font-medium">@{u.username}</span>
                </button>
              </li>
            );
          })}
        </ul>

        {error ? (
          <p className="text-sm text-[var(--z-danger)]">{error}</p>
        ) : (
          <p className="text-xs text-[var(--z-muted)]">
            Select at least 2 people.
          </p>
        )}

        <Button
          className="w-full"
          disabled={picked.length < 2 || busy}
          onClick={() => void onCreate()}
        >
          {busy ? "Creating…" : "Create group"}
        </Button>
      </div>
    </Modal>
  );
}
