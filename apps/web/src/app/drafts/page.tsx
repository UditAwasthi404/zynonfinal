"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/providers/auth-provider";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PostSkeleton } from "@/components/ui/skeleton";

export default function DraftsPage() {
  const router = useRouter();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace("/login?next=/drafts");
  }, [loading, user, router]);

  if (loading || !user) {
    return (
      <div className="mx-auto max-w-lg space-y-4 px-4 py-8">
        <PostSkeleton />
      </div>
    );
  }

  return (
    <AppShell>
      <main className="z-main z-enter">
        <header className="mb-6">
          <h1 className="z-page-title">Drafts</h1>
          <p className="z-page-sub">
            Anything you don&apos;t finish is kept here.
          </p>
        </header>
        <EmptyState
          title="No drafts"
          description="Anything you don’t finish will be kept here."
          action={
            <Button onClick={() => router.push("/")}>Create</Button>
          }
        />
      </main>
    </AppShell>
  );
}
