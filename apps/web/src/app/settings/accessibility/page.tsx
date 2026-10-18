"use client";

import Link from "next/link";
import {
  SettingsCard,
  SettingsHint,
  SettingsPage,
  SettingsSection,
} from "@/components/settings/settings-page";
import { PrefToggle } from "@/components/settings/pref-toggle";
import { useT } from "@/lib/i18n";

export default function AccessibilityPage() {
  const t = useT();
  return (
    <SettingsPage
      title="Accessibility"
      description="Make Zynon easier to see and use on this device."
    >
      <SettingsSection title="Display">
        <SettingsCard>
          <PrefToggle name="largeText" title="Larger text" description="Increase text size across the app." />
          <PrefToggle
            name="highContrast"
            title="Increase contrast"
            description="Darker secondary text and stronger borders."
          />
          <PrefToggle
            name="reduceMotion"
            title="Reduce motion"
            description="Turn off animations and transitions."
          />
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="Media">
        <SettingsCard>
          <PrefToggle
            name="autoplay"
            title="Autoplay videos in feed"
            description="When off, feed videos wait for you to press play."
          />
        </SettingsCard>
      </SettingsSection>
      <SettingsHint>
        {t("Add alt text when you post so people using screen readers know what’s in your photos. Keyboard: press / or Ctrl+K to search.")}{" "}
        <Link href="/settings/language" className="font-semibold text-[var(--z-text)] underline">
          {t("Language")}
        </Link>
      </SettingsHint>
    </SettingsPage>
  );
}
