"use client";

import { useSyncExternalStore } from "react";
import { getPref, prefDefault, setPref, subscribePrefs, type DevicePref } from "@/lib/prefs";
import { SettingsRowToggle } from "@/components/settings/settings-page";
import { Toggle } from "@/components/settings/toggle";
import { useT } from "@/lib/i18n";

/** A settings row bound to a device-local preference (lib/prefs). */
export function PrefToggle({
  name,
  title,
  description,
}: {
  name: DevicePref;
  title: string;
  description?: string;
}) {
  const t = useT();
  const on = useSyncExternalStore(
    subscribePrefs,
    () => getPref(name),
    () => prefDefault(name),
  );
  return (
    <SettingsRowToggle
      title={title}
      description={description}
      control={
        <Toggle
          checked={on}
          label={t(title)}
          onChange={(v) => {
            setPref(name, v);
          }}
        />
      }
    />
  );
}
