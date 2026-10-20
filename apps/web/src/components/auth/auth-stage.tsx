"use client";

import type { ReactNode } from "react";
import { LOCALES, setLocale, useLocale, useT } from "@/lib/i18n";
import { ZynonMark } from "@/components/ui/zynon-mark";

/** English / हिन्दी switch for signed-out pages. */
export function AuthLocaleSwitch() {
  const locale = useLocale();
  return (
    <div className="flex items-center gap-1 text-[12px] font-semibold" role="group" aria-label="Language">
      {LOCALES.map((l) => (
        <button
          key={l.id}
          type="button"
          lang={l.id}
          aria-pressed={locale === l.id}
          onClick={() => setLocale(l.id)}
          className={`rounded-full px-2.5 py-1 transition-colors ${locale === l.id ? "bg-[var(--z-text)] text-[var(--z-bg)]" : "text-[var(--z-muted)] hover:text-[var(--z-text)]"}`}
        >
          {l.native}
        </button>
      ))}
    </div>
  );
}

/** Shared editorial layout for login / signup. Copy is English-keyed and translated. */
export function AuthStage({
  brandLede,
  eyebrow,
  titleTop,
  titleBottom,
  lede,
  metaTop,
  metaBottom,
  children,
}: {
  brandLede: string;
  eyebrow: string;
  titleTop: string;
  titleBottom: string;
  lede: string;
  metaTop: string;
  metaBottom: string;
  children: ReactNode;
}) {
  const t = useT();
  return (
    <main className="z-auth-stage">
      <section className="z-auth-brand" aria-hidden>
        <div>
          <ZynonMark className="h-14 w-14 text-white" />
          <p className="z-auth-kicker-label mt-8 !text-white/70">{t("Modern Networking")}</p>
          <h2 className="mt-6 font-display text-[clamp(2.25rem,4vw,3.5rem)] font-bold uppercase leading-[1.02] tracking-[-0.04em] text-white">
            {t("Connect and")}
            <br />
            {t("Collaborate")}
          </h2>
          <p className="mt-5 max-w-sm text-[15px] leading-relaxed text-white/50">{t(brandLede)}</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="h-px flex-1 bg-white/15" />
          <p className="text-[11px] font-medium tracking-[0.14em] text-white/55 uppercase">
            {t("Zynon · Feed · Messages · People")}
          </p>
          <span className="h-px flex-1 bg-white/15" />
        </div>
      </section>

      <section className="z-auth-panel">
        <div className="z-auth-panel-inner z-enter">
          <header className="z-auth-kicker">
            <p className="z-auth-kicker-label">{t("Modern Networking")}</p>
            <span className="z-auth-kicker-rule" aria-hidden />
            <AuthLocaleSwitch />
          </header>

          <div className="mt-10 md:mt-14">
            <p className="z-auth-eyebrow">{t(eyebrow)}</p>
            <h1 className="z-auth-title">
              {t(titleTop)}
              <br />
              {t(titleBottom)}
            </h1>
            <p className="z-auth-lede">{t(lede)}</p>
          </div>

          <div className="mt-8 md:mt-10">{children}</div>

          <footer className="z-auth-meta">
            <div>
              <p>Zynon</p>
              <p className="mt-1 text-[var(--z-muted)]">{t("Feed · Messages · People")}</p>
            </div>
            <div className="text-right">
              <p>{t(metaTop)}</p>
              <p className="mt-1 text-[var(--z-muted)]">{t(metaBottom)}</p>
            </div>
          </footer>
        </div>
      </section>
    </main>
  );
}
