import { ComingSoonPage } from "@/components/settings/coming-soon-page";

export default function Page() {
  return (
    <ComingSoonPage
      title="About"
      description="Learn more about Zynon, terms of use, and privacy policy."
      points={[
        "Terms of Use and Privacy Policy links will live here.",
        "App version and open-source notices when published.",
      ]}
    />
  );
}
