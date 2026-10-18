"use client";

import { Avatar } from "@/components/profile/avatar";

export function HomeComposer({
  username,
  avatarUrl,
  onOpen,
}: {
  username: string;
  avatarUrl: string | null;
  onOpen: () => void;
}) {
  return (
    <section className="z-scale-in">
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full items-center gap-3 rounded-xl border border-[var(--z-border)] bg-[var(--z-surface)] px-4 py-3 text-left transition-transform active:scale-[0.99]"
      >
        <Avatar
          src={avatarUrl}
          name={username}
          size="sm"
          className="!h-10 !w-10 ring-2 ring-[var(--z-like)]/40"
        />
        <span className="min-w-0 flex-1 truncate text-[13px] text-[var(--z-muted)]">
          Share something, @{username}…
        </span>
        <span className="rounded-full bg-[var(--z-create-grad)] px-3.5 py-1.5 text-[12px] font-bold text-white shadow-md">
          Create
        </span>
      </button>
    </section>
  );
}
