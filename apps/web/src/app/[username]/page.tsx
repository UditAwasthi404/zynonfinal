import { Suspense } from "react";
import { UsernameView } from "./username-view";

function ProfileFallback() {
  return (
    <div className="flex min-h-dvh items-center justify-center text-[var(--z-muted)]">
      Loading…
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
