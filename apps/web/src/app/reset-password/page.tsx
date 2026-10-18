import { Suspense } from "react";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";

async function ResetPasswordContent({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : "";

  return (
    <main className="z-auth-stage">
      <section className="z-auth-brand" aria-hidden>
        <div>
          <p className="z-auth-kicker-label !text-white/90">Account recovery</p>
          <h2 className="mt-10 font-display text-[clamp(2.25rem,4vw,3.5rem)] font-bold uppercase leading-[1.05] tracking-[-0.03em] text-white">
            Choose a
            <br />
            New password
          </h2>
          <p className="mt-5 max-w-sm text-[15px] leading-relaxed text-white/55">
            Pick a new password to get back into your account.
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
            <p className="z-auth-eyebrow">Reset password</p>
            <h1 className="z-auth-title">
              Set a new
              <br />
              Password
            </h1>
            <p className="z-auth-lede">
              Pick a new password at least 8 characters long.
            </p>
          </div>
          <div className="mt-8 md:mt-10">
            <ResetPasswordForm token={token} />
          </div>
        </div>
      </section>
    </main>
  );
}

export default function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <ResetPasswordContent searchParams={searchParams} />
    </Suspense>
  );
}
