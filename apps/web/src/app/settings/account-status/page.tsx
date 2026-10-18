"use client";

import { useEffect, useState } from "react";
import { api, type AccountStatus } from "@/lib/api";
import { useT } from "@/lib/i18n";
import {
  SettingsCard,
  SettingsLinkRow,
  SettingsPage,
  SettingsSection,
} from "@/components/settings/settings-page";

const STANDING: Record<AccountStatus["standing"], { label: string; body: string; tone: string }> = {
  good: {
    label: "Your account is in good standing",
    body: "Nothing you’ve posted goes against our Community Guidelines.",
    tone: "bg-emerald-500",
  },
  warned: {
    label: "Some of your content was removed",
    body: "Repeated violations can limit what your account can do.",
    tone: "bg-amber-500",
  },
  at_risk: {
    label: "Your account is at risk",
    body: "Several posts were removed. Further violations may lead to suspension.",
    tone: "bg-orange-600",
  },
  suspended: {
    label: "Your account is suspended",
    body: "Your account can’t be used while it’s suspended.",
    tone: "bg-red-600",
  },
};

export default function AccountStatusPage() {
  const t = useT();
  const [data, setData] = useState<AccountStatus | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let alive = true;
    api
      .accountStatus()
      .then((d) => alive && setData(d))
      .catch(() => alive && setError(true));
    return () => {
      alive = false;
    };
  }, []);

  const s = data ? STANDING[data.standing] : null;
  const fmt = (iso: string) =>
    new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

  return (
    <SettingsPage
      title="Account status"
      description="See whether anything you’ve shared went against our guidelines and how that affects your account."
    >
      {error ? (
        <p className="text-sm text-[var(--z-muted)]">{t("Couldn’t load your account status. Try again later.")}</p>
      ) : !data || !s ? (
        <p className="text-sm text-[var(--z-muted)]">{t("Loading…")}</p>
      ) : (
        <>
          <SettingsCard>
            <div className="flex items-start gap-3 px-4 py-5 sm:px-5" data-testid="account-standing">
              <span className={`mt-1 h-3 w-3 shrink-0 rounded-full ${s.tone}`} aria-hidden />
              <div>
                <p className="text-[15px] font-semibold text-[var(--z-text)]">{t(s.label)}</p>
                <p className="mt-1 text-sm text-[var(--z-muted)]">{t(s.body)}</p>
              </div>
            </div>
          </SettingsCard>

          <SettingsSection title="Removed content">
            <SettingsCard>
              {data.violations.length === 0 ? (
                <p className="px-4 py-4 text-sm text-[var(--z-muted)]">{t("No content has been removed.")}</p>
              ) : (
                <ul>
                  {data.violations.map((v) => (
                    <li key={v.caseId} className="border-b border-[var(--z-border)] px-4 py-3 last:border-b-0">
                      <p className="text-sm font-semibold text-[var(--z-text)]">
                        {t(v.targetType === "POST" ? "Post removed" : v.targetType === "COMMENT" ? "Comment removed" : "Content removed")}
                        {" · "}
                        {v.reason.replace(/_/g, " ").toLowerCase()}
                      </p>
                      <p className="text-xs text-[var(--z-muted)]">
                        {fmt(v.resolvedAt ?? v.createdAt)} · {t("Case")} {v.caseId.slice(-8)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </SettingsCard>
            {data.pendingReviews > 0 ? (
              <p className="mt-2 text-xs text-[var(--z-muted)]">
                {t("{n} report(s) about your content are under review.", { n: data.pendingReviews })}
              </p>
            ) : null}
          </SettingsSection>

          <SettingsSection title="Account">
            <SettingsCard>
              <div className="divide-y divide-[var(--z-border)] text-sm">
                {[
                  [t("Member since"), data.memberSince ? fmt(data.memberSince) : "—"],
                  [t("Status"), data.status === "ACTIVE" ? t("Active") : data.status.toLowerCase()],
                  [t("Email verified"), data.emailVerified ? t("Yes") : t("No")],
                  [t("Two-factor authentication"), data.twoFactorEnabled ? t("On") : t("Off")],
                  [t("Verified badge"), data.verified ? t("Yes") : t("No")],
                  ...(data.deletionScheduledAt
                    ? [[t("Scheduled for deletion"), fmt(data.deletionScheduledAt)]]
                    : []),
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 px-4 py-3 sm:px-5">
                    <span className="text-[var(--z-muted)]">{k}</span>
                    <span className="font-medium text-[var(--z-text)]">{v}</span>
                  </div>
                ))}
              </div>
            </SettingsCard>
          </SettingsSection>

          <SettingsCard>
            <SettingsLinkRow href="/settings/help" title="Help" description="Answers to common questions" />
          </SettingsCard>
        </>
      )}
    </SettingsPage>
  );
}
