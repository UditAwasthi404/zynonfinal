"use client";

import {
  SettingsCard,
  SettingsLinkRow,
  SettingsPage,
  SettingsSection,
} from "@/components/settings/settings-page";
import { useT } from "@/lib/i18n";

const FAQ: { q: string; a: string }[] = [
  { q: "How do I make my account private?", a: "Go to Settings → Account privacy and turn on Private account. Only approved followers will see your posts and stories." },
  { q: "How do I recover a post I didn’t finish?", a: "Your unfinished post is saved automatically. Open Drafts from the More menu to continue or discard it." },
  { q: "How do I report a post or account?", a: "Tap ⋯ on the post or profile and choose Report. You can follow what happened in Account Status." },
  { q: "Why can’t I see someone’s post?", a: "They may have a private account, shared it with followers only, or blocked you. Archived posts are only visible to their owner." },
  { q: "How do I stop someone from contacting me?", a: "Open their profile, tap ⋯ and choose Block, Restrict or Mute. Manage these lists from Settings." },
  { q: "Are my messages private?", a: "Yes. Direct messages are end-to-end encrypted. Set up Encrypted backup so you can read them on a new device." },
  { q: "How do I use less data?", a: "Turn on Data saver in Settings → Data usage and media quality, and turn off feed video autoplay." },
  { q: "How do I change the language?", a: "Go to Settings → Language and choose English or हिन्दी." },
  { q: "How do I delete or deactivate my account?", a: "Go to Settings → Account. Deletion has a grace period: log back in before it ends to cancel." },
];

export default function HelpPage() {
  const t = useT();
  return (
    <SettingsPage
      title="Help"
      description="Answers to common questions and quick links to fix things yourself."
    >
      <SettingsSection title="Common questions">
        <SettingsCard>
          {FAQ.map((f) => (
            <details key={f.q} className="group border-b border-[var(--z-border)] last:border-b-0">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 text-[15px] font-semibold text-[var(--z-text)] sm:px-5">
                {t(f.q)}
                <span className="text-[var(--z-muted)] transition-transform group-open:rotate-90" aria-hidden>›</span>
              </summary>
              <p className="px-4 pb-4 text-sm leading-relaxed text-[var(--z-muted)] sm:px-5">{t(f.a)}</p>
            </details>
          ))}
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="Fix it yourself">
        <SettingsCard>
          <SettingsLinkRow href="/settings/account-status" title="Account Status" description="Removed content and account standing" />
          <SettingsLinkRow href="/settings/linked-devices" title="Linked devices" description="Log out devices you don’t recognize" />
          <SettingsLinkRow href="/settings/device-permissions" title="Device permissions" description="Camera, microphone and notifications not working?" />
          <SettingsLinkRow href="/settings/privacy-center" title="Privacy Center" description="All your privacy controls" />
        </SettingsCard>
      </SettingsSection>
    </SettingsPage>
  );
}
