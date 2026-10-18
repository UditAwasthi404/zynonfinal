"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { featureFlags } from "@/lib/feature-flags";
import { useAuth } from "@/providers/auth-provider";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

/**
 * Live is feature-flagged off until the viewer works end-to-end.
 * Deep links land on an honest “not available” state — never a dead View button.
 */
export default function LivePage() {
  const router = useRouter();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace("/login?next=/live");
  }, [loading, user, router]);

  if (loading || !user) return null;

  if (!featureFlags.live) {
    return (
      <AppShell>
        <main className="z-main z-enter">
          <EmptyState
            title="This isn’t available yet"
            description="Live will show up here when it’s ready. Until then, share a Reel or post."
            action={
              <Button onClick={() => router.push("/")}>Go Home</Button>
            }
          />
        </main>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <main className="z-main z-enter">
        <EmptyState
          title="Live"
          description="Start a broadcast from Create when Live is turned on."
          action={<Button onClick={() => router.push("/")}>Go Home</Button>}
        />
      </main>
    </AppShell>
  );
}
