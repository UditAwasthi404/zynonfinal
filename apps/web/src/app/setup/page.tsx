"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { Community } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { AvatarUploader } from "@/components/profile/avatar-uploader";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { LoadingScreen } from "@/components/ui/loading-screen";
import { ZynonMark } from "@/components/ui/zynon-mark";
import { InterestsPicker } from "@/components/onboarding/interests-picker";
import { CollegeStep } from "@/components/onboarding/college-step";
import { PeopleStep } from "@/components/onboarding/people-step";
import { FirstStoryStep } from "@/components/onboarding/first-story-step";
import { InviteStep } from "@/components/onboarding/invite-step";
import { interestLabel, readInterests, saveInterests } from "@/lib/interests";
import { takeInviteRef } from "@/lib/invite";

const STEPS = [
  { id: "profile", eyebrow: "Your profile", title: "Add a photo", sub: "A clear photo helps people recognize you." },
  { id: "interests", eyebrow: "Interests", title: "What are you into?", sub: "Pick a few — we’ll tune Explore around them." },
  { id: "college", eyebrow: "Campus", title: "Find your college", sub: "Join your campus community to see people you know." },
  { id: "people", eyebrow: "People", title: "Follow a few people", sub: "Classmates first, then people you might like." },
  { id: "story", eyebrow: "First story", title: "Say hi to everyone", sub: "Post a hello card so friends know you’re here." },
  { id: "invite", eyebrow: "Invite", title: "Bring your friends", sub: "Zynon is better with your people." },
] as const;

export default function SetupPage() {
  const router = useRouter();
  const { user, loading, refreshUser } = useAuth();
  const [step, setStep] = useState(0);
  const [fullName, setFullName] = useState("");
  const [bio, setBio] = useState("");
  const [interests, setInterests] = useState<string[]>([]);
  const [college, setCollege] = useState<Community | null>(null);
  const [storyPosted, setStoryPosted] = useState(false);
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
    setInterests(readInterests());
  }, [loading, user, router]);

  // Record the invite link this account came from (once).
  useEffect(() => {
    if (!user) return;
    const ref = takeInviteRef();
    if (ref && ref.toLowerCase() !== user.username.toLowerCase()) {
      void api.setInvitedBy(ref).catch(() => undefined);
    }
  }, [user]);

  if (loading || !user) {
    return <LoadingScreen label="Opening setup…" />;
  }
  const currentUser = user;
  const meta = STEPS[step];
  const last = step === STEPS.length - 1;

  function done() {
    localStorage.setItem("zynon.setupDone", "1");
    router.replace("/");
  }

  async function next() {
    setError(null);
    if (meta.id === "profile") {
      setPending(true);
      try {
        await api.updateProfile({ fullName: fullName.trim(), bio: bio.trim() });
        await refreshUser();
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Could not save your profile");
        setPending(false);
        return;
      }
      setPending(false);
    }
    if (meta.id === "interests") saveInterests(interests);
    if (last) done();
    else setStep((s) => s + 1);
  }

  const canNext = meta.id !== "interests" || interests.length >= 1;

  return (
    <main className="relative flex min-h-dvh items-start justify-center overflow-hidden px-4 py-10 sm:items-center sm:py-14">
      <div className="relative w-full max-w-lg">
        <div className="mb-7 flex items-center justify-between">
          <div className="inline-flex items-center gap-2.5 text-[var(--z-text)]">
            <ZynonMark className="h-8 w-8 shrink-0" />
            <span className="z-logo text-[26px]">Zynon</span>
          </div>
          <button
            type="button"
            onClick={done}
            className="rounded-full px-3 py-1.5 text-[13px] font-semibold text-[var(--z-muted)] hover:bg-[var(--z-hover)] hover:text-[var(--z-text)]"
          >
            Skip setup
          </button>
        </div>

        <ol className="mb-6 flex gap-1.5" aria-label={`Step ${step + 1} of ${STEPS.length}`}>
          {STEPS.map((s, i) => (
            <li
              key={s.id}
              aria-current={i === step ? "step" : undefined}
              className={[
                "h-1.5 flex-1 rounded-full transition-colors duration-300",
                i <= step ? "bg-[var(--z-accent)]" : "bg-[var(--z-surface-high)]",
              ].join(" ")}
            />
          ))}
        </ol>

        <div key={meta.id} className="z-enter">
          <p className="mb-1.5 text-[13px] font-semibold text-[var(--z-accent-text)]">
            {meta.eyebrow} · {step + 1}/{STEPS.length}
          </p>
          <h1 className="font-display text-[1.85rem] font-bold tracking-[-0.03em]">{meta.title}</h1>
          <p className="mt-1.5 text-[15px] text-[var(--z-muted)]">{meta.sub}</p>

          <div className="mt-7 rounded-[28px] border border-[var(--z-border)] bg-[var(--z-surface)] p-5 shadow-[var(--z-shadow-soft)] sm:p-7">
            {meta.id === "profile" ? (
              <div className="space-y-5">
                <AvatarUploader name={fullName || currentUser.username} avatarUrl={currentUser.avatarUrl} size="xl" />
                <Field label="Display name">
                  <Input value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={80} placeholder="Your name" />
                </Field>
                <Field label="Bio" hint="Optional · 150 characters">
                  <Textarea value={bio} onChange={(e) => setBio(e.target.value)} maxLength={150} placeholder="A short line about you" />
                </Field>
              </div>
            ) : meta.id === "interests" ? (
              <InterestsPicker value={interests} onChange={setInterests} />
            ) : meta.id === "college" ? (
              <CollegeStep joined={college} onJoined={setCollege} />
            ) : meta.id === "people" ? (
              <PeopleStep refreshKey={college?.slug} />
            ) : meta.id === "story" ? (
              storyPosted ? (
                <p className="py-6 text-center text-[15px] font-semibold">Your first story is live 🎉</p>
              ) : (
                <FirstStoryStep
                  username={currentUser.username}
                  name={fullName || currentUser.fullName}
                  interests={interests.map(interestLabel)}
                  onPosted={() => setStoryPosted(true)}
                />
              )
            ) : (
              <InviteStep username={currentUser.username} />
            )}
          </div>
        </div>

        {error ? <p className="mt-4 text-sm text-[var(--z-danger)]">{error}</p> : null}

        <div className="mt-6 flex items-center justify-between gap-2">
          {step > 0 ? (
            <Button type="button" variant="secondary" disabled={pending} onClick={() => setStep((s) => s - 1)}>
              Back
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            {meta.id !== "profile" && !last ? (
              <Button type="button" variant="secondary" disabled={pending} onClick={() => setStep((s) => s + 1)}>
                Not now
              </Button>
            ) : null}
            <Button type="button" disabled={pending || !canNext} onClick={() => void next()}>
              {pending ? "Saving…" : last ? "Start exploring" : "Continue"}
            </Button>
          </div>
        </div>
      </div>
    </main>
  );
}
