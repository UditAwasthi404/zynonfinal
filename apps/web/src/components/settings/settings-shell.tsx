"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { RequireAuth } from "@/components/accounts/require-auth";
import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/providers/auth-provider";
import { SETTINGS_NAV } from "./settings-nav";
import { useT } from "@/lib/i18n";

function navClass(active: boolean) {
  return [
    "relative block rounded-[10px] border px-3 py-2 text-sm transition-all",
    active
      ? "border-[var(--z-border-strong)] bg-[image:var(--z-grad-pill)] font-semibold text-[var(--z-text)] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)]"
      : "border-transparent text-[var(--z-text)]/80 hover:border-[var(--z-border)] hover:bg-[var(--z-hover)] hover:text-[var(--z-text)]",
  ].join(" ");
}

export function SettingsShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { logout } = useAuth();
  const t = useT();

  return (
    <RequireAuth>
      <AppShell>
        <div className="mx-auto grid min-h-0 w-full max-w-6xl flex-1 lg:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="hidden border-r border-[var(--z-border)] bg-[var(--z-surface-soft)]/40 lg:block">
            <div className="sticky top-0 max-h-dvh overflow-y-auto px-3 py-6">
              <div className="mb-5 px-2">
                <p className="font-mono text-[11px] font-bold uppercase tracking-[0.16em]">
                  {t("Settings")}
                </p>
                <p className="mt-1 text-xs leading-snug text-[var(--z-muted)]">
                  {t("Privacy, appearance, and account")}
                </p>
              </div>

              <nav className="mb-4 space-y-0.5">
                <Link
                  href="/settings"
                  className={navClass(pathname === "/settings")}
                >
                  {t("Overview")}
                </Link>
                <Link
                  href="/settings#appearance"
                  className={navClass(false)}
                >
                  {t("Theme")}
                </Link>
                <Link href="/accounts" className={navClass(false)}>
                  {t("Accounts Center")}
                </Link>
              </nav>

              {SETTINGS_NAV.map((group) => (
                <div
                  key={group.id}
                  className="mb-4 border-t border-[var(--z-border)] pt-4"
                >
                  <div className="mb-2 px-3">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--z-muted)]">
                      {t(group.title)}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-[var(--z-muted)]">
                      {t(group.description)}
                    </p>
                  </div>
                  <nav className="flex flex-col gap-0.5">
                    {group.items.map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        title={t(item.description)}
                        className={navClass(pathname === item.href)}
                      >
                        {t(item.title)}
                      </Link>
                    ))}
                  </nav>
                </div>
              ))}

              <div className="border-t border-[var(--z-border)] pt-3">
                <button
                  type="button"
                  className="w-full rounded-[10px] px-3 py-2 text-left text-sm font-medium text-[var(--z-danger)] hover:bg-[var(--z-danger-soft)]"
                  onClick={() => {
                    void logout().then(() => {
                      window.location.href = "/login";
                    });
                  }}
                >
                  {t("Log out")}
                </button>
              </div>
            </div>
          </aside>
          <main className="min-w-0 px-4 py-6 pb-20 sm:px-6 md:px-8 md:py-8 md:pb-8">
            {children}
          </main>
        </div>
      </AppShell>
    </RequireAuth>
  );
}
