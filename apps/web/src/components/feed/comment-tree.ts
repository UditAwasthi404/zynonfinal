import type { CommentItem } from "@/lib/types";

export function countCommentTree(list: CommentItem[]): number {
  return list.reduce(
    (n, c) => n + 1 + countCommentTree(c.replies ?? []),
    0,
  );
}

export function insertCommentReply(
  list: CommentItem[],
  parentId: string,
  created: CommentItem,
): CommentItem[] {
  return list.map((c) => {
    if (c.id === parentId) {
      return { ...c, replies: [...(c.replies ?? []), created] };
    }
    if (c.replies?.length) {
      return {
        ...c,
        replies: insertCommentReply(c.replies, parentId, created),
      };
    }
    return c;
  });
}

export function removeCommentFromTree(
  list: CommentItem[],
  commentId: string,
): CommentItem[] {
  return list
    .filter((c) => c.id !== commentId)
    .map((c) =>
      c.replies?.length
        ? { ...c, replies: removeCommentFromTree(c.replies, commentId) }
        : c,
    );
}

export function patchCommentLike(
  list: CommentItem[],
  commentId: string,
  liked: boolean,
  likesCount: number,
): CommentItem[] {
  return list.map((c) => {
    if (c.id === commentId) {
      return { ...c, likedByViewer: liked, likesCount };
    }
    if (c.replies?.length) {
      return {
        ...c,
        replies: patchCommentLike(c.replies, commentId, liked, likesCount),
      };
    }
    return c;
  });
}

export function formatPostTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}
