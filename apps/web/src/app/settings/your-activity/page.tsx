import { ComingSoonPage } from "@/components/settings/coming-soon-page";

export default function Page() {
  return (
    <ComingSoonPage
      title="Your activity"
      description="Review likes, comments, and time spent — Instagram's Your activity hub."
      points={[
        "Likes and comments history will list here after engagement features ship.",
        "Time spent insights will use the same privacy-first approach as Instagram.",
      ]}
    />
  );
}
