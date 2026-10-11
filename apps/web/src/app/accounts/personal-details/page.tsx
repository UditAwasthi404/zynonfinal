import { Panel } from "@/components/accounts/panel";
import { PersonalDetailsForm } from "@/components/accounts/personal-details-form";

export default function PersonalDetailsPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-[family-name:var(--font-display)] text-3xl tracking-tight">
          Personal details
        </h1>
        <p className="mt-2 text-[15px] text-[var(--ig-muted)]">
          Zynon uses this information across your profile experience.
        </p>
      </div>
      <Panel
        title="Profile info"
        description="Choose a username people can find, and a name that represents you."
      >
        <PersonalDetailsForm />
      </Panel>
    </div>
  );
}
