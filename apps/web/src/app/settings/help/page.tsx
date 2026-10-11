import { ComingSoonPage } from "@/components/settings/coming-soon-page";

export default function Page() {
  return (
    <ComingSoonPage
      title="Help"
      description="Get help with your account, report a problem, or find answers to common questions."
      points={[
        "Help Center articles and report a problem.",
        "Support request history when support channels go live.",
      ]}
    />
  );
}
