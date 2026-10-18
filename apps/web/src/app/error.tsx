"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[zynon]", error.digest ?? error.message);
  }, [error]);

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <p className="z-glyph mb-2">Error</p>
      <h1 className="font-display text-2xl font-bold tracking-tight">
        Something went wrong on our side
      </h1>
      <p className="mt-2 max-w-sm text-sm text-[var(--z-muted)]">
        Try again, or go back home.
        {error.digest ? (
          <span className="mt-1 block text-[12px] opacity-70">
            Ref {error.digest}
          </span>
        ) : null}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button onClick={reset}>Try again</Button>
        <Link href="/">
          <Button variant="secondary">Go Home</Button>
        </Link>
      </div>
    </main>
  );
}
