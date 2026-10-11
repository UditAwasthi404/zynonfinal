import { SignupForm } from "@/components/auth/signup-form";

export default function SignupPage() {
  return (
    <main className="relative flex min-h-dvh items-center justify-center px-4 py-10">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(225,48,108,0.12),transparent_40%),radial-gradient(circle_at_80%_0%,rgba(8,102,255,0.12),transparent_35%)]"
      />
      <div className="relative w-full max-w-md rounded-2xl border border-[var(--ig-border)] bg-white p-8 shadow-[0_12px_40px_rgba(28,30,33,0.06)]">
        <div className="mb-8 text-center">
          <p className="font-[family-name:var(--font-display)] text-4xl tracking-tight text-[var(--ig-text)]">
            Zynon
          </p>
          <p className="mt-2 text-sm text-[var(--ig-muted)]">
            Create your account to open Accounts Center
          </p>
        </div>
        <SignupForm />
      </div>
    </main>
  );
}
