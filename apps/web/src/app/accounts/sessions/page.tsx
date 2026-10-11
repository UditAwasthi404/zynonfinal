import { Panel } from "@/components/accounts/panel";
import { SessionsPanel } from "@/components/accounts/sessions-panel";

export default function SessionsPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-[family-name:var(--font-display)] text-3xl tracking-tight">
          Where you&apos;re logged in
        </h1>
        <p className="mt-2 text-[15px] text-[var(--ig-muted)]">
          Check active sessions and remove access from devices you don&apos;t
          recognize.
        </p>
      </div>
      <Panel>
        <SessionsPanel />
      </Panel>
    </div>
  );
}
