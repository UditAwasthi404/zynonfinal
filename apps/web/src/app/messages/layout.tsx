"use client";

import { Suspense, useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/providers/auth-provider";
import { MessagesShell } from "@/components/messages/messages-shell";
import { LoadingScreen } from "@/components/ui/loading-screen";

function MessagesLayoutInner({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user, loading: authLoading } = useAuth();

  const match = pathname.match(/^\/messages\/([^/?#]+)/);
  const activeConversationId = match?.[1];
  const composeTo = (searchParams.get("to") ?? "").replace(/^@/, "");

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [authLoading, user, router, pathname]);

  if (authLoading || !user) {
    return <LoadingScreen label="Opening Messages…" />;
  }

  return (
    <MessagesShell
      activeConversationId={activeConversationId}
      hideListOnMobile={Boolean(activeConversationId)}
      initialComposeUsername={composeTo}
    >
      {children}
    </MessagesShell>
  );
}

export default function MessagesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<LoadingScreen label="Opening Messages…" />}>
      <MessagesLayoutInner>{children}</MessagesLayoutInner>
    </Suspense>
  );
}
