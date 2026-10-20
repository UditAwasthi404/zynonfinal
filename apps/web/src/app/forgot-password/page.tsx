import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { ZynonMark } from "@/components/ui/zynon-mark";

export default function ForgotPasswordPage() {
  return (
    <main className="z-auth-stage">
      <section className="z-auth-brand" aria-hidden>
        <div>
          <ZynonMark className="h-14 w-14 text-white" />
          <p className="z-auth-kicker-label mt-8 !text-white/70">Account recovery</p>
          <h2 className="mt-6 font-display text-[clamp(2.25rem,4vw,3.5rem)] font-bold uppercase leading-[1.05] tracking-[-0.03em] text-white">
            Reset your
            <br />
            Password
          </h2>
          <p className="mt-5 max-w-sm text-[15px] leading-relaxed text-white/50">
            We&apos;ll email you a link to choose a new password.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="h-px flex-1 bg-white/15" />
          <p className="text-[11px] font-medium tracking-[0.14em] text-white/55 uppercase">
            Zynon
          </p>
          <span className="h-px flex-1 bg-white/15" />
        </div>
      </section>

      <section className="z-auth-panel">
        <div className="z-auth-panel-inner z-enter">
          <header className="z-auth-kicker">
            <p className="z-auth-kicker-label">Account recovery</p>
            <span className="z-auth-kicker-rule" aria-hidden />
          </header>
          <div className="mt-10 md:mt-14">
            <p className="z-auth-eyebrow">Forgot password</p>
            <h1 className="z-auth-title">
              Email a
              <br />
              Reset link
            </h1>
            <p className="z-auth-lede">
              Enter the email on your account and we&apos;ll send a reset link.
            </p>
          </div>
          <div className="mt-8 md:mt-10">
            <ForgotPasswordForm />
          </div>
        </div>
      </section>
    </main>
  );
}
