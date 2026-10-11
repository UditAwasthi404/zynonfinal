import { SettingsCard, SettingsPage } from "./settings-page";

export function ComingSoonPage({
  title,
  description,
  points,
}: {
  title: string;
  description: string;
  points?: string[];
}) {
  return (
    <SettingsPage title={title} description={description}>
      <SettingsCard>
        <div className="px-4 py-6">
          <p className="text-sm font-semibold">Available in this section</p>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-[var(--ig-muted)]">
            {(
              points ?? [
                "Preferences are stored with your account where controls are live.",
                "Additional Instagram-parity tools will unlock as features ship (stories, DMs, reels).",
              ]
            ).map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      </SettingsCard>
    </SettingsPage>
  );
}
