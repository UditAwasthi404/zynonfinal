import { ComingSoonPage } from "@/components/settings/coming-soon-page";

export default function Page() {
  return (
    <ComingSoonPage
      title="Account Status"
      description="See if your account is in good standing and review any restrictions."
      points={[
        "Appeals and restriction details when moderation ships.",
        "For password and ownership changes, use Accounts Center.",
      ]}
    />
  );
}
