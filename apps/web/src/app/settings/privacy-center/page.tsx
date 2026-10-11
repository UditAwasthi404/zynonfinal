import { ComingSoonPage } from "@/components/settings/coming-soon-page";

export default function Page() {
  return (
    <ComingSoonPage
      title="Privacy Center"
      description="Learn about privacy on Zynon and tools to manage what you share."
      points={[
        "Guides for private accounts, blocking, and who can interact with you.",
        "Links to live controls under Account privacy and related settings.",
      ]}
    />
  );
}
