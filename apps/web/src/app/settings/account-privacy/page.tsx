"use client";

import { useT } from "@/lib/i18n";
import { useState } from "react";
import {
  SettingsCard,
  SettingsHint,
  SettingsPage,
  SettingsRowToggle,
} from "@/components/settings/settings-page";
import { Toggle } from "@/components/settings/toggle";
import { Button } from "@/components/ui/button";
import { useSettings } from "@/hooks/use-settings";
import { SettingsRowSkeleton } from "@/components/ui/skeleton";

export default function AccountPrivacyPage() {
  const t = useT();
  const { settings, loading, error, saving, update } = useSettings();
  const [confirmPrivate, setConfirmPrivate] = useState(false);
  const [confirmPublic, setConfirmPublic] = useState(false);

  if (loading || !settings) {
    return (
      <SettingsPage title="Account privacy">
        <SettingsRowSkeleton />
      </SettingsPage>
    );
  }

  return (
    <SettingsPage
      title="Account privacy"
      description="When your account is public, your profile and posts can be seen by anyone on or off Zynon. When your account is private, only the followers you approve can see what you share."
    >
      <SettingsCard>
        <SettingsRowToggle
          title="Private account"
          description={
            settings.isPrivate
              ? "Only approved followers can see your posts. New people must request to follow you."
              : "Anyone can see your posts and follow you without approval."
          }
          control={
            <Toggle
              checked={settings.isPrivate}
              disabled={saving}
              label="Private account"
              onChange={(next) => {
                if (next && !settings.isPrivate) setConfirmPrivate(true);
                else if (!next && settings.isPrivate) setConfirmPublic(true);
              }}
            />
          }
        />
      </SettingsCard>

      {error ? <p className="text-sm text-[var(--z-danger)]">{error}</p> : null}

      <SettingsHint>
        <p className="font-semibold text-[var(--z-text)]">What this means</p>
        <ul className="mt-2 list-disc space-y-2 pl-5">
          <li>
            <strong className="text-[var(--z-text)]">Public:</strong> Anyone
            can follow you and see your posts, followers, and following lists.
          </li>
          <li>
            <strong className="text-[var(--z-text)]">Private:</strong> You
            approve followers. Only they can see your posts and lists.
          </li>
          <li>
            {t("Switching to public automatically accepts pending follow requests.")}
          </li>
          <li>Existing followers stay when you switch to private.</li>
        </ul>
      </SettingsHint>

      {(confirmPrivate || confirmPublic) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            className="absolute inset-0 bg-black/50"
            aria-label="Close"
            onClick={() => {
              setConfirmPrivate(false);
              setConfirmPublic(false);
            }}
          />
          <div className="relative z-10 w-full max-w-sm rounded-xl border border-[var(--z-border)] bg-[var(--z-surface)] p-5 shadow-xl">
            <h2 className="text-lg font-bold">
              {confirmPrivate ? "Switch to private?" : "Switch to public?"}
            </h2>
            <p className="mt-2 text-sm text-[var(--z-muted)]">
              {confirmPrivate
                ? "Only people you approve will see your photos and videos. Existing followers won't be affected."
                : "Anyone will be able to see your photos and videos. Pending follow requests will be accepted."}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  setConfirmPrivate(false);
                  setConfirmPublic(false);
                }}
              >
                Cancel
              </Button>
              <Button
                disabled={saving}
                onClick={() => {
                  void update({ isPrivate: confirmPrivate }).then(() => {
                    setConfirmPrivate(false);
                    setConfirmPublic(false);
                  });
                }}
              >
                {confirmPrivate ? "Switch to private" : "Switch to public"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </SettingsPage>
  );
}
