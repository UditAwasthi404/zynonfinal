"use client";

import { ApiError, api } from "@/lib/api";
import { RecipientPicker } from "@/components/ui/recipient-picker";
import { toast } from "@/components/ui/toaster";

export function SharePostModal({
  open,
  postId,
  onClose,
}: {
  open: boolean;
  postId: string;
  onClose: () => void;
}) {
  return (
    <RecipientPicker
      open={open}
      title="Share post"
      confirmLabel="Send"
      allowNote
      onClose={onClose}
      onConfirm={async ({ usernames, conversationIds, note }) => {
        try {
          await api.sharePost({
            postId,
            usernames,
            conversationIds,
            text: note || undefined,
          });
          toast.success("Sent");
        } catch (err) {
          if (err instanceof ApiError) throw err;
          throw new Error("Could not share");
        }
      }}
    />
  );
}
