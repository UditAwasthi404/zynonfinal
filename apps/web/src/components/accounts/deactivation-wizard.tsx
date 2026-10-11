"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApiError, api } from "@/lib/api";
import { tokenStorage } from "@/lib/storage";
import { useAuth } from "@/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";

type Choice = "deactivate" | "delete" | null;
type Step = "choose" | "info" | "confirm";

export function DeactivationWizard() {
  const { user } = useAuth();
  const router = useRouter();
  const [choice, setChoice] = useState<Choice>(null);
  const [step, setStep] = useState<Step>("choose");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [confirmUsername, setConfirmUsername] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!user) return null;

  function leaveToLogin(message: string) {
    sessionStorage.setItem("zynon.authNotice", message);
    tokenStorage.clear();
    router.replace("/login");
  }

  async function submit() {
    if (!choice) return;
    setSubmitting(true);
    setError(null);
    try {
      if (choice === "deactivate") {
        await api.disableAccount({
          password,
          code: code || undefined,
        });
        leaveToLogin(
          "Your account is deactivated. Log in anytime to turn it back on.",
        );
        return;
      }

      const result = await api.deleteAccount({
        password,
        confirmUsername,
        code: code || undefined,
      });
      const when = new Date(result.deletionScheduledAt).toLocaleDateString(
        undefined,
        { dateStyle: "long" },
      );
      leaveToLogin(
        `Your account will be permanently deleted on ${when} unless you log back in before then.`,
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong");
      setSubmitting(false);
    }
  }

  if (step === "choose") {
    return (
      <div className="space-y-5">
        <div>
          <p className="text-sm text-[var(--ig-muted)]">
            <Link
              href="/accounts/account"
              className="font-medium text-[var(--ig-blue)] hover:underline"
            >
              Account ownership and control
            </Link>
            <span className="mx-1.5 text-[var(--ig-border)]">/</span>
            Deactivation or deletion
          </p>
          <h1 className="mt-3 font-[family-name:var(--font-display)] text-3xl tracking-tight">
            Deactivation or deletion
          </h1>
          <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-[var(--ig-muted)]">
            If you want to leave Zynon temporarily, deactivate your account. If
            you want to leave permanently, you can schedule deletion.
          </p>
        </div>

        <div className="overflow-hidden rounded-2xl border border-[var(--ig-border)] bg-white">
          <label className="flex cursor-pointer gap-3 border-b border-[var(--ig-border)] px-5 py-4 hover:bg-[var(--ig-row-hover)]">
            <input
              type="radio"
              name="lifecycle"
              className="mt-1"
              checked={choice === "deactivate"}
              onChange={() => setChoice("deactivate")}
            />
            <span>
              <span className="block text-[15px] font-semibold text-[var(--ig-text)]">
                Deactivate account
              </span>
              <span className="mt-1 block text-sm text-[var(--ig-muted)]">
                Hide your profile. You can reactivate anytime by logging in.
              </span>
            </span>
          </label>
          <label className="flex cursor-pointer gap-3 px-5 py-4 hover:bg-[var(--ig-row-hover)]">
            <input
              type="radio"
              name="lifecycle"
              className="mt-1"
              checked={choice === "delete"}
              onChange={() => setChoice("delete")}
            />
            <span>
              <span className="block text-[15px] font-semibold text-[var(--ig-text)]">
                Delete account
              </span>
              <span className="mt-1 block text-sm text-[var(--ig-muted)]">
                Schedule permanent deletion after 30 days. Logging in cancels it.
              </span>
            </span>
          </label>
        </div>

        <div className="flex justify-end">
          <Button
            disabled={!choice}
            onClick={() => {
              setError(null);
              setStep("info");
            }}
          >
            Continue
          </Button>
        </div>
      </div>
    );
  }

  if (step === "info") {
    const isDelete = choice === "delete";
    return (
      <div className="space-y-5">
        <div>
          <button
            type="button"
            className="text-sm font-medium text-[var(--ig-blue)] hover:underline"
            onClick={() => setStep("choose")}
          >
            ← Back
          </button>
          <h1 className="mt-3 font-[family-name:var(--font-display)] text-3xl tracking-tight">
            {isDelete ? "Delete your account?" : "Deactivate your account?"}
          </h1>
        </div>

        <div className="rounded-2xl border border-[var(--ig-border)] bg-white px-5 py-5 text-[15px] leading-relaxed text-[var(--ig-muted)]">
          {isDelete ? (
            <ul className="list-disc space-y-2 pl-5">
              <li>Your account will be deactivated right away.</li>
              <li>
                After <span className="font-medium text-[var(--ig-text)]">30 days</span>,
                it will be permanently deleted.
              </li>
              <li>Logging back in during those 30 days cancels deletion.</li>
              <li>You&apos;ll be logged out of Zynon on all devices.</li>
            </ul>
          ) : (
            <ul className="list-disc space-y-2 pl-5">
              <li>Your profile and content won&apos;t be visible to others.</li>
              <li>You can reactivate anytime by logging in again.</li>
              <li>You&apos;ll be logged out of Zynon on all devices.</li>
            </ul>
          )}
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setStep("choose")}>
            Cancel
          </Button>
          <Button
            variant={isDelete ? "danger" : "primary"}
            onClick={() => {
              setPassword("");
              setCode("");
              setConfirmUsername("");
              setError(null);
              setStep("confirm");
            }}
          >
            Continue
          </Button>
        </div>
      </div>
    );
  }

  const isDelete = choice === "delete";

  return (
    <div className="space-y-5">
      <div>
        <button
          type="button"
          className="text-sm font-medium text-[var(--ig-blue)] hover:underline"
          onClick={() => setStep("info")}
        >
          ← Back
        </button>
        <h1 className="mt-3 font-[family-name:var(--font-display)] text-3xl tracking-tight">
          Enter your password
        </h1>
        <p className="mt-2 text-[15px] text-[var(--ig-muted)]">
          For your security, re-enter your password
          {user.twoFactorEnabled ? " and authentication code" : ""} to{" "}
          {isDelete ? "schedule deletion" : "deactivate"}{" "}
          <span className="font-medium text-[var(--ig-text)]">@{user.username}</span>.
        </p>
      </div>

      <div className="space-y-4 rounded-2xl border border-[var(--ig-border)] bg-white px-5 py-5">
        <Field label="Password">
          <Input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        {user.twoFactorEnabled ? (
          <Field label="Authentication code">
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="123456 or ABCD-EFGH"
            />
          </Field>
        ) : null}
        {isDelete ? (
          <Field
            label="Type your username to confirm"
            hint={`@${user.username}`}
          >
            <Input
              value={confirmUsername}
              onChange={(e) => setConfirmUsername(e.target.value)}
              autoComplete="off"
            />
          </Field>
        ) : null}
        {error ? <p className="text-sm text-[#ed4956]">{error}</p> : null}
      </div>

      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={() => setStep("info")} disabled={submitting}>
          Cancel
        </Button>
        <Button
          variant={isDelete ? "danger" : "primary"}
          disabled={
            submitting ||
            password.length < 8 ||
            (isDelete &&
              confirmUsername.trim().toLowerCase() !== user.username)
          }
          onClick={() => void submit()}
        >
          {submitting
            ? "Please wait…"
            : isDelete
              ? "Schedule deletion"
              : "Deactivate account"}
        </Button>
      </div>
    </div>
  );
}
