import { Suspense } from "react";
import { LoadingScreen } from "@/components/ui/loading-screen";
import { PostView } from "./post-view";

function PostFallback() {
  return <LoadingScreen label="Opening post…" />;
}

async function PostRoute({
  params,
}: {
  params: Promise<{ postId: string }>;
}) {
  const { postId } = await params;
  return <PostView postId={decodeURIComponent(postId)} />;
}

export default function PostPage({
  params,
}: {
  params: Promise<{ postId: string }>;
}) {
  return (
    <Suspense fallback={<PostFallback />}>
      <PostRoute params={params} />
    </Suspense>
  );
}
