/**
 * Pure privacy / access policy helpers.
 * Keep surface services thin: resolve graph facts, then call these.
 * Unit-tested in privacy-policy.spec.ts (Z0).
 */

export type AudienceOption = 'EVERYONE' | 'FOLLOWERS' | 'FOLLOWING' | 'OFF';

export type ViewerGraph = {
  viewerId: string;
  authorId: string;
  /** Mutual block either direction */
  isBlocked: boolean;
  viewerFollowsAuthor: boolean;
  authorFollowsViewer: boolean;
  authorIsPrivate: boolean;
  isCloseFriend: boolean;
  isRestricted: boolean;
  mutePosts: boolean;
  muteStories: boolean;
};

export function isSelf(g: Pick<ViewerGraph, 'viewerId' | 'authorId'>): boolean {
  return g.viewerId === g.authorId;
}

/** Profile content (posts grid, feed items from author). */
export function canViewContent(g: ViewerGraph): boolean {
  if (g.isBlocked) return false;
  if (isSelf(g)) return true;
  if (!g.authorIsPrivate) return true;
  return g.viewerFollowsAuthor;
}

/** Story visibility (after expiry handled by caller). */
export function canViewStory(
  g: ViewerGraph,
  opts: { closeFriendsOnly: boolean },
): boolean {
  if (!canViewContent(g)) return false;
  if (g.muteStories && !isSelf(g)) return false;
  if (opts.closeFriendsOnly) {
    return isSelf(g) || g.isCloseFriend;
  }
  return true;
}

/** Audience gate used by comments / tags / message requests / story replies. */
export function passesAudience(
  g: ViewerGraph,
  audience: AudienceOption,
): boolean {
  if (isSelf(g)) return true;
  if (g.isBlocked) return false;
  switch (audience) {
    case 'EVERYONE':
      return true;
    case 'FOLLOWERS':
      return g.viewerFollowsAuthor;
    case 'FOLLOWING':
      return g.authorFollowsViewer;
    case 'OFF':
      return false;
    default:
      return false;
  }
}

export function canComment(
  g: ViewerGraph,
  opts: {
    allowCommentsFrom: AudienceOption;
    limitInteractions: boolean;
  },
): boolean {
  if (!canViewContent(g)) return false;
  if (opts.limitInteractions && !isSelf(g) && !g.viewerFollowsAuthor) {
    return false;
  }
  if (g.isRestricted && !isSelf(g)) {
    // Restricted: comment allowed but typically hidden from others — write still OK
  }
  return passesAudience(g, opts.allowCommentsFrom);
}

export function canStartMessage(
  g: ViewerGraph,
  opts: { allowMessageRequestsFrom: AudienceOption },
): boolean {
  if (isSelf(g)) return false;
  if (g.isBlocked) return false;
  if (g.viewerFollowsAuthor || g.authorFollowsViewer) return true;
  return passesAudience(g, opts.allowMessageRequestsFrom);
}

/** Whether author's posts should appear in viewer's following feed. */
export function includeAuthorInFeed(g: ViewerGraph): boolean {
  if (isSelf(g)) return true;
  if (g.isBlocked) return false;
  if (g.mutePosts) return false;
  if (!g.viewerFollowsAuthor) return false;
  return canViewContent(g);
}
