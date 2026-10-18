import { Suspense } from "react";
import { LoadingScreen } from "@/components/ui/loading-screen";
import { TagView } from "./tag-view";

function TagFallback() {
  return <LoadingScreen label="Loading tag…" />;
}

async function TagRoute({ params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  return <TagView tag={decodeURIComponent(name)} />;
}

export default function TagPage({
  params,
}: {
  params: Promise<{ name: string }>;
}) {
  return (
    <Suspense fallback={<TagFallback />}>
      <TagRoute params={params} />
    </Suspense>
  );
}
