import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export default function ForgotPasswordPage() {
  return (
    <main className="z-auth-stage">
      <section className="z-auth-brand" aria-hidden>
        <div className="relative z-10">
          <span className="z-mark !bg-white !text-black">Z</span>
          <p className="mt-10 font-display text-5xl font-bold tracking-[-0.04em] text-white">
            Zynon
          </p>
          <p className="mt-4 max-w-sm text-base leading-relaxed text-white/65">
            We&apos;ll email you a link to choose a new password.
          </p>
        </div>
        <p className="relative z-10 z-glyph text-white/45">
          Feed · Messages · People
        </p>
      </section>

      <section className="relative flex min-h-dvh items-center justify-center px-4 py-12">
        <div className="relative w-full max-w-[400px] z-enter">
          <div className="mb-8 md:mb-10">
            <div className="mb-5 flex items-center gap-3 md:hidden">
              <span className="z-mark">Z</span>
              <span className="font-display text-2xl font-bold tracking-tight">
                Zynon
              </span>
            </div>
            <p className="z-glyph mb-2">Account recovery</p>
            <h1 className="font-display text-[1.75rem] font-bold tracking-[-0.03em] text-[var(--z-text)]">
              Forgot password
            </h1>
            <p className="mt-2 text-sm text-[var(--z-muted)]">
              Enter the email on your account and we&apos;ll send a reset link.
            </p>
          </div>
          <div className="rounded-[var(--z-radius-lg)] border border-[var(--z-border)] bg-[var(--z-surface)] p-6 shadow-[var(--z-shadow)] sm:p-8">
            <ForgotPasswordForm />
          </div>
        </div>
      </section>
    </main>
  );
}
