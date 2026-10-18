"use client";

/**
 * Code-split, open-gated versions of heavy overlays. Each one downloads its
 * chunk and mounts only the first time it is opened (then stays mounted so
 * close animations and state survive). Keeps composer, story, comments,
 * share and inbox modals out of the initial JS of feed/explore/profile and
 * stops every feed card from mounting three closed modals.
 */
import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import type { NewPostModal as NewPostModalT } from "@/components/profile/new-post-modal";
import type { NewStoryModal as NewStoryModalT } from "@/components/stories/new-story-modal";
import type { CommentsModal as CommentsModalT } from "@/components/feed/comments-modal";
import type { SharePostModal as SharePostModalT } from "@/components/feed/share-post-modal";
import type { PostLikersModal as PostLikersModalT } from "@/components/feed/likers-modal";
import type { NewMessageModal as NewMessageModalT } from "@/components/messages/new-message-modal";
import type { NewGroupModal as NewGroupModalT } from "@/components/messages/new-group-modal";
import { useOpenedOnce } from "@/lib/use-opened-once";

const NewPostModalChunk = dynamic(
  () => import("@/components/profile/new-post-modal").then((m) => m.NewPostModal),
  { ssr: false },
);
const NewStoryModalChunk = dynamic(
  () => import("@/components/stories/new-story-modal").then((m) => m.NewStoryModal),
  { ssr: false },
);
const CommentsModalChunk = dynamic(
  () => import("@/components/feed/comments-modal").then((m) => m.CommentsModal),
  { ssr: false },
);
const SharePostModalChunk = dynamic(
  () => import("@/components/feed/share-post-modal").then((m) => m.SharePostModal),
  { ssr: false },
);
const PostLikersModalChunk = dynamic(
  () => import("@/components/feed/likers-modal").then((m) => m.PostLikersModal),
  { ssr: false },
);
const NewMessageModalChunk = dynamic(
  () => import("@/components/messages/new-message-modal").then((m) => m.NewMessageModal),
  { ssr: false },
);
const NewGroupModalChunk = dynamic(
  () => import("@/components/messages/new-group-modal").then((m) => m.NewGroupModal),
  { ssr: false },
);

/** Story viewer is already mounted only while open. */
export const LazyStoryViewer = dynamic(
  () => import("@/components/stories/story-viewer").then((m) => m.StoryViewer),
  { ssr: false },
);

export function LazyNewPostModal(props: ComponentProps<typeof NewPostModalT>) {
  return useOpenedOnce(props.open) ? <NewPostModalChunk {...props} /> : null;
}
export function LazyNewStoryModal(props: ComponentProps<typeof NewStoryModalT>) {
  return useOpenedOnce(props.open) ? <NewStoryModalChunk {...props} /> : null;
}
export function LazyCommentsModal(props: ComponentProps<typeof CommentsModalT>) {
  return useOpenedOnce(props.open) ? <CommentsModalChunk {...props} /> : null;
}
export function LazySharePostModal(props: ComponentProps<typeof SharePostModalT>) {
  return useOpenedOnce(props.open) ? <SharePostModalChunk {...props} /> : null;
}
export function LazyPostLikersModal(props: ComponentProps<typeof PostLikersModalT>) {
  return useOpenedOnce(props.open) ? <PostLikersModalChunk {...props} /> : null;
}
export function LazyNewMessageModal(props: ComponentProps<typeof NewMessageModalT>) {
  return useOpenedOnce(props.open) ? <NewMessageModalChunk {...props} /> : null;
}
export function LazyNewGroupModal(props: ComponentProps<typeof NewGroupModalT>) {
  return useOpenedOnce(props.open) ? <NewGroupModalChunk {...props} /> : null;
}
