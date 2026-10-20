"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/providers/auth-provider";
import { AvatarUploader } from "@/components/profile/avatar-uploader";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { LoadingScreen } from "@/components/ui/loading-screen";
import { ZynonMark } from "@/components/ui/zynon-mark";

export default function SetupPage() {
  const router = useRouter();
  const { user, loading, refreshUser } = useAuth();
  const [fullName, setFullName] = useState("");
  const [bio, setBio] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login?next=/setup");
      return;
    }
    setFullName(user.fullName ?? "");
    setBio(user.bio ?? "");
  }, [loading, user, router]);

  if (loading || !user) {
    return <LoadingScreen label="Opening setup…" />;
  }

  // Narrowed for nested callbacks (TS does not carry the guard into `finish`)
  const currentUser = user;

  async function finish(skip = false) {
    const username = currentUser.username;
    setPending(true);
    setError(null);
    try {
      if (!skip) {
        await api.updateProfile({
          fullName: fullName.trim(),
          bio: bio.trim(),
        });
        await refreshUser();
      }
      localStorage.setItem("zynon.setupDone", "1");
      router.replace(`/${username}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save setup");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden px-4 py-12">
      <div className="relative w-full max-w-lg z-enter">
        <div className="mb-8">
          <div className="mb-4 inline-flex items-center gap-2.5 text-[var(--z-text)]">
            <ZynonMark className="h-8 w-8 shrink-0" />
            <span className="z-logo text-[28px]">Zynon</span>
          </div>
          <p className="z-glyph mb-2">Profile setup</p>
          <h1 className="font-display text-[1.85rem] font-bold tracking-[-0.03em]">
            Add a photo
          </h1>
          <p className="mt-2 text-sm text-[var(--z-muted)]">
            A clear photo helps people recognize you.
          </p>
        </div>

        <div className="space-y-5 rounded-[var(--z-radius-lg)] border border-[var(--z-border)] bg-[var(--z-surface)] p-6 shadow-[var(--z-shadow)] sm:p-8">
          <AvatarUploader
            name={fullName || currentUser.username}
            avatarUrl={currentUser.avatarUrl}
            size="xl"
          />

          <Field label="Display name">
            <Input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              maxLength={80}
              placeholder="Your name"
            />
          </Field>
          <Field label="Bio" hint="Optional · 150 characters">
            <Textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={150}
              placeholder="A short line about you"
            />
          </Field>

          {error ? <p className="text-sm text-[var(--z-danger)]">{error}</p> : null}

          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              disabled={pending}
              onClick={() => void finish(true)}
            >
              Skip for now
            </Button>
            <Button
              type="button"
              disabled={pending}
              onClick={() => void finish(false)}
            >
              {pending ? "Saving…" : "Continue"}
            </Button>
          </div>
        </div>
      </div>
    </main>
  );
}
