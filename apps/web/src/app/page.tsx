"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "@/providers/auth-provider";

export default function HomePage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    router.replace(user ? `/${user.username}` : "/login");
  }, [loading, user, router]);

  return (
    <div className="flex min-h-dvh items-center justify-center text-[var(--ig-muted)]">
      Redirecting…
    </div>
  );
}
