import { ComingSoonPage } from "@/components/settings/coming-soon-page";

export default function Page() {
  return (
    <ComingSoonPage
      title="Archiving and downloading"
      description="Choose how your content is archived and how you download a copy of your information."
      points={[
        "Save stories to archive automatically (when stories ship).",
        "Request a download of your photos, videos, and account data.",
      ]}
    />
  );
}
