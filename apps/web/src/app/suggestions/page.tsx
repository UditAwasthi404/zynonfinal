"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n";
import { useAuth } from "@/providers/auth-provider";
import { AppShell } from "@/components/layout/app-shell";
import { PeopleStep } from "@/components/onboarding/people-step";
import { Skeleton } from "@/components/ui/skeleton";

export default function SuggestionsPage() {
  const t = useT();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  useEffect(() => {
    if (authLoading) return;
    if (!user) router.replace("/login?next=/suggestions");
  }, [authLoading, user, router]);

  if (authLoading || !user) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Skeleton className="h-10 w-40" />
      </div>
    );
  }

  return (
    <AppShell>
      <div className="z-main mx-auto w-full max-w-lg px-4 py-6">
        <header className="mb-5">
          <button
            type="button"
            className="mb-3 text-[13px] font-semibold text-[var(--z-muted)] hover:text-[var(--z-text)]"
            onClick={() => router.back()}
          >
            ← Back
          </button>
          <h1 className="z-page-title">{t("Suggested for you")}</h1>
          <p className="mt-1 text-sm text-[var(--z-muted)]">
            Classmates first, then people you may want to follow
          </p>
        </header>

        <div className="rounded-[22px] border border-[var(--z-border)] bg-[var(--z-surface)] p-2.5 shadow-[var(--z-shadow-soft)]">
          {/* Classmates from your campus communities first, then general picks. */}
          <PeopleStep refreshKey={user.id} />
        </div>
      </div>
    </AppShell>
  );
}
