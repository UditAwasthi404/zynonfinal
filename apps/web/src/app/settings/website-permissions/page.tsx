import { ComingSoonPage } from "@/components/settings/coming-soon-page";

export default function Page() {
  return (
    <ComingSoonPage
      title="Website permissions"
      description="Manage cookies and other permissions for zynon.com in your browser."
      points={[
        "Cookie preferences and third-party embeds.",
        "Browser notification prompts when enabled.",
      ]}
    />
  );
}
