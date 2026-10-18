"use client";

import { SettingsCard, SettingsPage, SettingsSection } from "@/components/settings/settings-page";
import { toast } from "@/components/ui/toaster";
import { LOCALES, setLocale, translate, useLocale, useT } from "@/lib/i18n";

const SAMPLE = ["Home", "Search", "Reels", "Messages", "Notifications", "Edit profile", "Add a comment…", "Follow"];

export default function LanguagePage() {
  const locale = useLocale();
  const t = useT();

  return (
    <SettingsPage
      title={t("Language")}
      description={t("Set the language for buttons, titles, and other text from Zynon.")}
    >
      <SettingsSection title={t("Choose language")}>
        <SettingsCard>
          <div role="radiogroup" aria-label={t("App language")}>
            {LOCALES.map((l) => {
              const on = locale === l.id;
              return (
                <button
                  key={l.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => {
                    if (on) return;
                    setLocale(l.id);
                    toast.success(translate(l.id, "Language updated"));
                  }}
                  className="z-lang-option flex w-full items-center gap-3 border-b border-[var(--z-border)] px-4 py-4 text-left last:border-b-0 hover:bg-[var(--z-hover)] sm:px-5"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold" lang={l.id}>
                      {l.native}
                    </span>
                    <span className="block text-[13px] text-[var(--z-muted)]">{l.label}</span>
                  </span>
                  <span
                    className={[
                      "flex h-5 w-5 items-center justify-center rounded-full border-2",
                      on ? "border-[var(--z-accent)]" : "border-[var(--z-border)]",
                    ].join(" ")}
                    aria-hidden
                  >
                    {on ? <span className="h-2.5 w-2.5 rounded-full bg-[var(--z-accent)]" /> : null}
                  </span>
                </button>
              );
            })}
          </div>
        </SettingsCard>
        <p className="mt-2 px-0.5 text-[13px] text-[var(--z-muted)]">
          {t("Captions, posts and messages people write stay in their original language.")} {t("Saved on this device.")}
        </p>
      </SettingsSection>

      <SettingsSection title={t("Preview")}>
        <div className="flex flex-wrap gap-2">
          {SAMPLE.map((w) => (
            <span key={w} className="rounded-full border border-[var(--z-border)] px-3 py-1.5 text-[13px]" lang={locale}>
              {t(w)}
            </span>
          ))}
        </div>
      </SettingsSection>
    </SettingsPage>
  );
}
