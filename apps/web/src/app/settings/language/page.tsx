import { ComingSoonPage } from "@/components/settings/coming-soon-page";

export default function Page() {
  return (
    <ComingSoonPage
      title="Language"
      description="Set the language for buttons, titles, and other text from Zynon."
      points={[
        "App language selection will appear here.",
        "Translation preferences for captions when available.",
      ]}
    />
  );
}
