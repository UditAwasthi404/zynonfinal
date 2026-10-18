import { LoginForm } from "@/components/auth/login-form";

export default function LoginPage() {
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
            Enhance your connections and expand your network.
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
            <p className="z-auth-eyebrow">Welcome back</p>
            <h1 className="z-auth-title">
              Sign in and
              <br />
              Collaborate
            </h1>
            <p className="z-auth-lede">
              Continue where your conversations left off.
            </p>
          </div>

          <div className="mt-8 md:mt-10">
            <LoginForm editorial />
          </div>

          <footer className="z-auth-meta">
            <div>
              <p>Zynon</p>
              <p className="mt-1 text-[var(--z-muted)]">
                Feed · Messages · People
              </p>
            </div>
            <div className="text-right">
              <p>Posts, people,</p>
              <p className="mt-1 text-[var(--z-muted)]">and messages.</p>
            </div>
          </footer>
        </div>
      </section>
    </main>
  );
}
