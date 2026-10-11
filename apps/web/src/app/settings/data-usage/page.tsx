import { ComingSoonPage } from "@/components/settings/coming-soon-page";

export default function Page() {
  return (
    <ComingSoonPage
      title="Data usage and media quality"
      description="Control how much data Zynon uses and the quality of photos and videos you upload and watch."
      points={[
        "Upload and playback quality preferences.",
        "Data saver options for slower connections.",
      ]}
    />
  );
}
