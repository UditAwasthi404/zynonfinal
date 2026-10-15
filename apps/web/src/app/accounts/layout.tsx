"use client";

import { AccountsNav } from "@/components/accounts/accounts-nav";
import { RequireAuth } from "@/components/accounts/require-auth";
import { AppShell } from "@/components/layout/app-shell";

export default function AccountsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <RequireAuth>
      <AppShell>
        <div className="mx-auto grid min-h-0 w-full max-w-6xl flex-1 lg:grid-cols-[240px_minmax(0,1fr)]">
          <aside className="border-r border-[var(--z-border)] p-3 lg:sticky lg:top-0 lg:max-h-dvh lg:overflow-y-auto">
            <p className="px-3 pb-3 pt-3 text-sm font-bold tracking-tight">
              Accounts Center
            </p>
            <AccountsNav />
          </aside>
          <div className="min-w-0 px-4 py-6 pb-20 sm:px-6 md:pb-6">{children}</div>
        </div>
      </AppShell>
    </RequireAuth>
  );
}
