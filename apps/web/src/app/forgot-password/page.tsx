import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export default function ForgotPasswordPage() {
  return (
    <main className="z-auth-stage">
      <section className="z-auth-brand" aria-hidden>
        <div>
          <p className="z-auth-kicker-label !text-white/90">Account recovery</p>
          <h2 className="mt-10 font-display text-[clamp(2.25rem,4vw,3.5rem)] font-bold uppercase leading-[1.05] tracking-[-0.03em] text-white">
            Reset your
            <br />
            Password
          </h2>
          <p className="mt-5 max-w-sm text-[15px] leading-relaxed text-white/55">
            We&apos;ll email you a link to choose a new password.
          </p>
        </div>
        <p className="text-[12px] font-medium tracking-[0.08em] text-white/40 uppercase">
          Zynon
        </p>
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
