"use client";

import { useT } from "@/lib/i18n";
import { useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { FeedMode, UserSettings } from "@/lib/types";
import { SettingsPage, SettingsCard } from "@/components/settings/settings-page";
import { Button } from "@/components/ui/button";
import { SettingsRowSkeleton } from "@/components/ui/skeleton";
// ApiError used for panic mute + settings save errors

const MODES: { id: FeedMode; label: string; hint: string }[] = [
  {
    id: "FOLLOWING",
    label: "Following",
    hint: "People you follow, lightly ranked",
  },
  {
    id: "FAVORITES",
    label: "Favorites",
    hint: "Only people on your Favorites list",
  },
  { id: "LATEST", label: "Latest", hint: "Strict chronological" },
  {
    id: "SUGGESTED",
    label: "Suggested",
    hint: "Following plus public posts by engagement",
  },
];

export default function ContentPreferencesPage() {
  const t = useT();
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    void api
      .getSettings()
      .then(setSettings)
      .catch((err) =>
        setError(err instanceof ApiError ? err.message : "Failed to load"),
      );
  }, []);

  async function save(patch: Partial<UserSettings>) {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const next = await api.updateSettings(patch);
      setSettings(next);
      setSaved(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SettingsPage
      title="Content preferences"
      description="Default home feed mode and suggested posts."
    >
      <SettingsCard>
        <div className="space-y-4 p-4">
          <div>
            <p className="text-sm font-semibold">Default feed mode</p>
            <p className="mt-1 text-xs text-[var(--z-muted)]">
              {t("You can still switch tabs on Home anytime.")}
            </p>
          </div>
          <div className="flex flex-col gap-2">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                disabled={busy || !settings}
                onClick={() => void save({ feedMode: m.id })}
                className={[
                  "rounded-[var(--z-radius-sm)] border px-3 py-2.5 text-left transition",
                  settings?.feedMode === m.id
                    ? "border-[var(--z-accent)] bg-[var(--z-accent-soft)]"
                    : "border-[var(--z-border)] hover:bg-[var(--z-hover)]",
                ].join(" ")}
              >
                <span className="block text-sm font-semibold">{m.label}</span>
                <span className="block text-xs text-[var(--z-muted)]">
                  {m.hint}
                </span>
              </button>
            ))}
          </div>

          <label className="flex items-center justify-between gap-3 text-sm">
            <span>
              <span className="font-semibold">Suggested feed</span>
              <span className="mt-0.5 block text-xs text-[var(--z-muted)]">
                {t("Allow Suggested mode (public posts mixed in)")}
              </span>
            </span>
            <input
              type="checkbox"
              checked={Boolean(settings?.suggestedFeedEnabled)}
              disabled={busy || !settings}
              onChange={(e) =>
                void save({ suggestedFeedEnabled: e.target.checked })
              }
              className="h-4 w-4 accent-[var(--z-accent)]"
            />
          </label>

          <div>
            <p className="text-sm font-semibold">Reels focus limit</p>
            <p className="mt-1 text-xs text-[var(--z-muted)]">
              Hard stop after N watches per hour (0 = off)
            </p>
            <input
              type="number"
              min={0}
              max={100}
              disabled={busy || !settings}
              value={settings?.reelsFocusLimit ?? 0}
              onChange={(e) =>
                void save({
                  reelsFocusLimit: Number(e.target.value) || 0,
                })
              }
              className="mt-2 h-10 w-28 rounded-[var(--z-radius-sm)] border border-[var(--z-border)] px-3 text-sm"
            />
          </div>

          <Button
            variant="secondary"
            disabled={busy}
            onClick={() =>
              void api
                .panicMute(24)
                .then(() => setSaved(true))
                .catch((err) =>
                  setError(
                    err instanceof ApiError ? err.message : "Panic mute failed",
                  ),
                )
            }
          >
            {t("Panic mute 24h")}
          </Button>

          {error ? (
            <p className="text-sm text-[var(--z-danger)]">{error}</p>
          ) : null}
          {saved ? (
            <p className="text-sm text-[var(--z-accent-text)]">Saved</p>
          ) : null}
          {!settings ? (
            <SettingsRowSkeleton />
          ) : (
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => void save({ feedMode: settings.feedMode })}
            >
              {t("Refresh")}
            </Button>
          )}
        </div>
      </SettingsCard>
    </SettingsPage>
  );
}
