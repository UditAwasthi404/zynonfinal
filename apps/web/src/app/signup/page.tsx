import { SignupForm } from "@/components/auth/signup-form";

export default function SignupPage() {
  return (
    <main className="z-auth-stage">
      <section className="z-auth-brand" aria-hidden>
        <div>
          <p className="z-auth-kicker-label !text-white/90">Modern Networking</p>
          <h2 className="mt-10 font-display text-[clamp(2.25rem,4vw,3.5rem)] font-bold uppercase leading-[1.05] tracking-[-0.03em] text-white">
            Connect and
            <br />
            Collaborate
          </h2>
          <p className="mt-5 max-w-sm text-[15px] leading-relaxed text-white/55">
            One place for the people you actually keep up with.
          </p>
        </div>
        <p className="text-[12px] font-medium tracking-[0.08em] text-white/40 uppercase">
          Zynon · Feed · Messages · People
        </p>
      </section>

      <section className="z-auth-panel">
        <div className="z-auth-panel-inner z-enter">
          <header className="z-auth-kicker">
            <p className="z-auth-kicker-label">Modern Networking</p>
            <span className="z-auth-kicker-rule" aria-hidden />
          </header>

          <div className="mt-10 md:mt-14">
            <p className="z-auth-eyebrow">Get started</p>
            <h1 className="z-auth-title">
              Create your
              <br />
              Account
            </h1>
            <p className="z-auth-lede">
              Posts, profiles, and live chat in one account.
            </p>
          </div>

          <div className="mt-8 md:mt-10">
            <SignupForm editorial />
          </div>

          <footer className="z-auth-meta">
            <div>
              <p>Zynon</p>
              <p className="mt-1 text-[var(--z-muted)]">
                Feed · Messages · People
              </p>
            </div>
            <div className="text-right">
              <p>Posts, profiles,</p>
              <p className="mt-1 text-[var(--z-muted)]">and live chat.</p>
            </div>
          </footer>
        </div>
      </section>
    </main>
  );
}
