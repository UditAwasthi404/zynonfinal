import { ComingSoonPage } from "@/components/settings/coming-soon-page";

export default function Page() {
  return (
    <ComingSoonPage
      title="Saved"
      description="Collections of posts you've saved will appear here — just like Instagram Saved."
      points={[
        "Save posts from the feed and profile once feed interactions ship.",
        "Organize into collections (All Posts, privately curated lists).",
      ]}
    />
  );
}
