import { Suspense } from "react";
import { ProfileSkeleton } from "@/components/ui/skeleton";
import { UsernameView } from "./username-view";

function ProfileFallback() {
  return (
    <div className="min-h-dvh">
      <ProfileSkeleton />
    </div>
  );
}

async function UsernameRoute({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  return <UsernameView username={username} />;
}

export default function UsernameProfilePage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  return (
    <Suspense fallback={<ProfileFallback />}>
      <UsernameRoute params={params} />
    </Suspense>
  );
}
