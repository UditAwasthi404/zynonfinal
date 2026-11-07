"use client";

import Link from "next/link";
import { tokenizeCaption } from "@zynon/shared";

export function BioText({ bio, className = "" }: { bio: string; className?: string }) {
  const tokens = tokenizeCaption(bio);
  return (
    <p className={`whitespace-pre-wrap leading-relaxed text-[var(--z-text)] ${className}`}>
      {tokens.map((token, i) => {
        if (token.type === "mention") {
          return (
            <Link
              key={`${token.username}-${i}`}
              href={`/${token.username}`}
              className="font-semibold text-[var(--z-accent-text)] transition-colors hover:underline"
            >
              {token.value}
            </Link>
          );
        }
        if (token.type === "hashtag") {
          return (
            <span
              key={`${token.tag}-${i}`}
              className="font-semibold text-[var(--z-accent-text)]"
            >
              {token.value}
            </span>
          );
        }
        return <span key={`t-${i}`}>{token.value}</span>;
      })}
    </p>
  );
}
