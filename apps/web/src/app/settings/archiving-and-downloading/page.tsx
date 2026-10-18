"use client";

import { useState } from "react";
import {
  SettingsCard,
  SettingsHint,
  SettingsLinkRow,
  SettingsPage,
  SettingsSection,
} from "@/components/settings/settings-page";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useAuth } from "@/providers/auth-provider";

export default function ArchivingAndDownloadingPage() {
  const t = useT();
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);

  const download = async () => {
    setBusy(true);
    try {
      const data = await api.exportMyData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `zynon-${user?.username ?? "me"}-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      const n = (k: string) => (Array.isArray(data[k]) ? (data[k] as unknown[]).length : 0);
      setSummary(
        t("{posts} posts, {comments} comments, {likes} likes, {stories} stories, {following} following, {followers} followers", {
          posts: n("posts"),
          comments: n("comments"),
          likes: n("likes"),
          stories: n("stories"),
          following: n("following"),
          followers: n("followers"),
        }),
      );
      toast.success(t("Your information is downloading"));
    } catch {
      toast.error(t("Couldn’t prepare your download. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsPage
      title="Archiving and downloading"
      description="Keep things off your profile without deleting them, and download a copy of your information."
    >
      <SettingsSection title="Archive">
        <SettingsCard>
          <SettingsLinkRow
            href="/settings/archive"
            title="Archived posts"
            description="Only you can see posts you archive. Restore them any time."
          />
          <SettingsLinkRow href="/drafts" title="Drafts" description="Your unfinished post" />
        </SettingsCard>
      </SettingsSection>
      <SettingsSection
        title="Download your information"
        description="A JSON file with your profile, posts, comments, likes, stories, saved posts and who you follow."
      >
        <SettingsCard>
          <div className="flex flex-col gap-3 px-4 py-4 sm:px-5">
            <Button onClick={() => void download()} disabled={busy} data-testid="export-btn">
              {busy ? t("Preparing…") : t("Download your information")}
            </Button>
            {summary ? (
              <p className="text-sm text-[var(--z-muted)]" data-testid="export-summary">
                {t("Included")}: {summary}
              </p>
            ) : null}
          </div>
        </SettingsCard>
      </SettingsSection>
      <SettingsHint>
        {t("Media files are linked by URL in the download. Messages are end-to-end encrypted and aren’t included.")}
      </SettingsHint>
    </SettingsPage>
  );
}
