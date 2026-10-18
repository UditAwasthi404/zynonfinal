import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <p className="z-glyph mb-2">404</p>
      <h1 className="font-display text-2xl font-bold tracking-tight">
        We can&apos;t find that page
      </h1>
      <p className="mt-2 max-w-sm text-sm text-[var(--z-muted)]">
        Check the link, search for someone, or head home.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Link href="/search">
          <Button variant="secondary">Search</Button>
        </Link>
        <Link href="/">
          <Button>Go Home</Button>
        </Link>
      </div>
    </main>
  );
}
