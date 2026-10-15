import { Suspense } from "react";
import { ConversationView } from "./conversation-view";

function ConversationFallback() {
  return (
    <div className="flex flex-1 flex-col" aria-busy="true">
      <div className="flex h-14 items-center gap-3 border-b border-[var(--z-border)] px-4">
        <div className="z-skeleton h-9 w-9 !rounded-full" />
        <div className="space-y-2">
          <div className="z-skeleton h-3 w-28" />
          <div className="z-skeleton h-2.5 w-16" />
        </div>
      </div>
      <div className="flex flex-1 flex-col justify-end gap-2 px-4 py-6">
        <div className="z-skeleton ml-auto h-9 w-48 !rounded-full" />
        <div className="z-skeleton h-9 w-56 !rounded-full" />
      </div>
    </div>
  );
}

async function ConversationRoute({
  params,
}: {
  params: Promise<{ conversationId: string }>;
}) {
  const { conversationId } = await params;
  return <ConversationView conversationId={conversationId} />;
}

export default function ConversationPage({
  params,
}: {
  params: Promise<{ conversationId: string }>;
}) {
  return (
    <Suspense fallback={<ConversationFallback />}>
      <ConversationRoute params={params} />
    </Suspense>
  );
}
