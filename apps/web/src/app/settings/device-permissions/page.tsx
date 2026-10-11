import { ComingSoonPage } from "@/components/settings/coming-soon-page";

export default function Page() {
  return (
    <ComingSoonPage
      title="Device permissions"
      description="Control camera, microphone, contacts, and other permissions Zynon uses on this device."
      points={[
        "Camera and microphone for posts, stories, and calls.",
        "Notifications and contacts when those features ship on web.",
      ]}
    />
  );
}
