"use client";

import Link from "next/link";
import { AccountsNav } from "@/components/accounts/accounts-nav";
import { RequireAuth } from "@/components/accounts/require-auth";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/providers/auth-provider";

export default function AccountsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, logout } = useAuth();

  return (
    <RequireAuth>
      <div className="min-h-dvh">
        <header className="border-b border-[var(--ig-border)] bg-white">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
            <Link
              href="/accounts"
              className="font-[family-name:var(--font-display)] text-2xl tracking-tight"
            >
              Zynon
            </Link>
            <div className="flex items-center gap-3">
              {user ? (
                <Link
                  href={`/${user.username}`}
                  className="hidden text-sm font-medium text-[var(--ig-blue)] hover:underline sm:inline"
                >
                  @{user.username}
                </Link>
              ) : null}
              <Button
                variant="ghost"
                onClick={() => {
                  void logout().then(() => {
                    window.location.href = "/login";
                  });
                }}
              >
                Log out
              </Button>
            </div>
          </div>
        </header>

        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-[240px_minmax(0,1fr)]">
          <aside className="h-fit rounded-2xl border border-[var(--ig-border)] bg-white p-3 lg:sticky lg:top-6">
            <p className="px-3 pb-2 pt-1 text-xs font-semibold uppercase tracking-[0.08em] text-[var(--ig-muted)]">
              Accounts Center
            </p>
            <AccountsNav />
          </aside>
          <div className="min-w-0">{children}</div>
        </div>
      </div>
    </RequireAuth>
  );
}
