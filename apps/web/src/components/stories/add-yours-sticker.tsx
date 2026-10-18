"use client";

import Link from "next/link";
import type { AddYoursSummary } from "@/lib/types";
import { Avatar } from "@/components/profile/avatar";

/**
 * "Add Yours" sticker on a story: the prompt, faces + count of people who
 * joined, an Add yours button (opens the story composer seeded with this
 * chain) and a link to the full chain.
 */
export function AddYoursSticker({
  prompt,
  rootId,
  summary,
  isOwn,
  onAdd,
  onOpenChain,
}: {
  prompt: string;
  rootId: string;
  summary?: AddYoursSummary | null;
  isOwn: boolean;
  onAdd: () => void;
  onOpenChain: () => void;
}) {
  const count = summary?.count ?? 0;
  const faces = summary?.participants ?? [];
  return (
    <div
      className="z-addyours pointer-events-auto relative z-10 w-[min(280px,80%)] rounded-2xl bg-white px-4 py-3 text-center text-black shadow-xl"
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-black/50">
        Add Yours
      </p>
      <p className="mt-1 text-[16px] font-bold leading-snug">{prompt}</p>
      <Link
        href={`/stories/add-yours/${encodeURIComponent(rootId)}`}
        onClick={onOpenChain}
        className="mt-2 inline-flex items-center gap-1.5 text-[12px] font-semibold text-black/70 hover:text-black"
      >
        {faces.length ? (
          <span className="flex -space-x-1.5">
            {faces.map((u) => (
              <span key={u.id} className="rounded-full ring-2 ring-white">
                <Avatar src={u.avatarUrl} name={u.username} size="sm" className="!h-5 !w-5 !text-[8px]" />
              </span>
            ))}
          </span>
        ) : null}
        {count > 1 ? `${count} joined · See all` : "See chain"}
      </Link>
      {!isOwn ? (
        <button
          type="button"
          onClick={onAdd}
          className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-black py-2 text-[13px] font-bold text-white"
        >
          <span aria-hidden>＋</span> Add yours
        </button>
      ) : null}
    </div>
  );
}
