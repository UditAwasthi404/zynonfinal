import { ComingSoonPage } from "@/components/settings/coming-soon-page";

export default function Page() {
  return (
    <ComingSoonPage
      title="Archive"
      description="Hide posts and stories from your profile without deleting them."
      points={[
        "Archived posts stay private to you until you unarchive.",
        "Stories archive will appear here when Stories launch.",
      ]}
    />
  );
}
