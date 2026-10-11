import { ComingSoonPage } from "@/components/settings/coming-soon-page";

export default function Page() {
  return (
    <ComingSoonPage
      title="Hidden Words"
      description="Hide comments and message requests that contain specific words or phrases."
      points={[
        "Custom word lists and offensive-word filters will plug into comments and DMs.",
        "Restricted and limit-interactions settings already help reduce unwanted contact.",
      ]}
    />
  );
}
