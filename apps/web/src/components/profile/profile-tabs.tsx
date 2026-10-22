"use client";
import { motion } from "framer-motion";
import { useT } from "@/lib/i18n";

export type ProfileTab = "posts" | "reels" | "tagged" | "saved";

const TAB_LABEL: Record<ProfileTab, string> = {
  posts: "Posts",
  reels: "Reels",
  tagged: "Tagged",
  saved: "Saved",
};

const ICONS: Record<ProfileTab, string> = {
  posts: "M3 3h7v7H3V3zm11 0h7v7h-7V3zM3 14h7v7H3v-7zm11 0h7v7h-7v-7z",
  reels: "M4 4h16v16H4zM4 9h16M9 4l3 5M15 4l3 5M10.5 12.5v5l4-2.5z",
  tagged: "M12 3a4 4 0 110 8 4 4 0 010-8zM4 21c0-4 3.6-6 8-6s8 2 8 6",
  saved: "M6 3h12v18l-6-4-6 4z",
};

/** Icon tabs under the profile header with spring-animated gradient top bar. */
export function ProfileTabs({
  tab,
  onChange,
  showSaved,
}: {
  tab: ProfileTab;
  onChange: (t: ProfileTab) => void;
  showSaved: boolean;
}) {
  const tr = useT();
  const tabs: ProfileTab[] = showSaved
    ? ["posts", "reels", "tagged", "saved"]
    : ["posts", "reels", "tagged"];
  return (
    <div
      role="tablist"
      aria-label={tr("Profile content")}
      className="mt-2 mb-4 flex gap-1 rounded-full bg-[var(--z-surface-soft)] p-1"
      onKeyDown={(e) => {
        const i = tabs.indexOf(tab);
        const next =
          e.key === "ArrowRight"
            ? tabs[(i + 1) % tabs.length]
            : e.key === "ArrowLeft"
              ? tabs[(i - 1 + tabs.length) % tabs.length]
              : e.key === "Home"
                ? tabs[0]
                : e.key === "End"
                  ? tabs[tabs.length - 1]
                  : null;
        if (!next) return;
        e.preventDefault();
        onChange(next);
        e.currentTarget
          .querySelector<HTMLButtonElement>(`[data-tab="${next}"]`)
          ?.focus();
      }}
    >
      {tabs.map((t) => {
        const active = t === tab;
        return (
          <button
            key={t}
            type="button"
            role="tab"
            data-tab={t}
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(t)}
            className={[
              "relative flex flex-1 items-center justify-center gap-1.5 rounded-full py-2.5 text-[13px] font-semibold transition-colors",
              active
                ? "text-[var(--z-text)]"
                : "text-[var(--z-muted)] hover:text-[var(--z-text)]",
            ].join(" ")}
          >
            {active ? (
              <motion.span
                layoutId="z-profile-tab-indicator"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                className="pointer-events-none absolute inset-0 rounded-full bg-[var(--z-surface)] shadow-[var(--z-shadow-soft)]"
              />
            ) : null}
            <svg
              viewBox="0 0 24 24"
              className={[
                "relative h-4 w-4 transition-colors",
                active ? "text-[var(--z-accent-text)]" : "",
              ].join(" ")}
              fill={t === "posts" ? "currentColor" : "none"}
              stroke="currentColor"
              strokeWidth={t === "posts" ? 0 : 1.8}
              strokeLinejoin="round"
              aria-hidden
            >
              <path d={ICONS[t]} />
            </svg>
            <span className="relative hidden sm:inline">{tr(TAB_LABEL[t])}</span>
            <span className="sr-only sm:hidden">{t}</span>
          </button>
        );
      })}
    </div>
  );
}
