import { describe, expect, it } from 'vitest';
import {
  canComment,
  canStartMessage,
  canViewContent,
  canViewStory,
  includeAuthorInFeed,
  type ViewerGraph,
} from './privacy-policy';

function graph(partial: Partial<ViewerGraph> & Pick<ViewerGraph, 'viewerId' | 'authorId'>): ViewerGraph {
  return {
    isBlocked: false,
    viewerFollowsAuthor: false,
    authorFollowsViewer: false,
    authorIsPrivate: false,
    isCloseFriend: false,
    isRestricted: false,
    mutePosts: false,
    muteStories: false,
    ...partial,
  };
}

describe('privacy-policy', () => {
  it('blocks all content when either side blocked', () => {
    const g = graph({
      viewerId: 'a',
      authorId: 'b',
      isBlocked: true,
      viewerFollowsAuthor: true,
    });
    expect(canViewContent(g)).toBe(false);
    expect(canViewStory(g, { closeFriendsOnly: false })).toBe(false);
    expect(includeAuthorInFeed(g)).toBe(false);
  });

  it('allows self to view private content', () => {
    const g = graph({
      viewerId: 'a',
      authorId: 'a',
      authorIsPrivate: true,
    });
    expect(canViewContent(g)).toBe(true);
  });

  it('hides private account content from non-followers', () => {
    const g = graph({
      viewerId: 'a',
      authorId: 'b',
      authorIsPrivate: true,
      viewerFollowsAuthor: false,
    });
    expect(canViewContent(g)).toBe(false);
  });

  it('shows private account content to followers', () => {
    const g = graph({
      viewerId: 'a',
      authorId: 'b',
      authorIsPrivate: true,
      viewerFollowsAuthor: true,
    });
    expect(canViewContent(g)).toBe(true);
  });

  it('restricts close-friends-only stories', () => {
    const outsider = graph({
      viewerId: 'a',
      authorId: 'b',
      viewerFollowsAuthor: true,
      isCloseFriend: false,
    });
    const friend = graph({ ...outsider, isCloseFriend: true });
    expect(canViewStory(outsider, { closeFriendsOnly: true })).toBe(false);
    expect(canViewStory(friend, { closeFriendsOnly: true })).toBe(true);
  });

  it('honors muteStories without breaking self', () => {
    const muted = graph({
      viewerId: 'a',
      authorId: 'b',
      viewerFollowsAuthor: true,
      muteStories: true,
    });
    expect(canViewStory(muted, { closeFriendsOnly: false })).toBe(false);
  });

  it('enforces comment audience FOLLOWERS', () => {
    const stranger = graph({ viewerId: 'a', authorId: 'b' });
    const follower = graph({
      viewerId: 'a',
      authorId: 'b',
      viewerFollowsAuthor: true,
    });
    expect(
      canComment(stranger, {
        allowCommentsFrom: 'FOLLOWERS',
        limitInteractions: false,
      }),
    ).toBe(false);
    expect(
      canComment(follower, {
        allowCommentsFrom: 'FOLLOWERS',
        limitInteractions: false,
      }),
    ).toBe(true);
  });

  it('limitInteractions blocks non-followers', () => {
    const stranger = graph({
      viewerId: 'a',
      authorId: 'b',
      authorIsPrivate: false,
    });
    expect(
      canComment(stranger, {
        allowCommentsFrom: 'EVERYONE',
        limitInteractions: true,
      }),
    ).toBe(false);
  });

  it('message requests honor audience when not connected', () => {
    const stranger = graph({ viewerId: 'a', authorId: 'b' });
    expect(
      canStartMessage(stranger, { allowMessageRequestsFrom: 'OFF' }),
    ).toBe(false);
    expect(
      canStartMessage(stranger, { allowMessageRequestsFrom: 'EVERYONE' }),
    ).toBe(true);
  });

  it('excludes muted authors from following feed', () => {
    const g = graph({
      viewerId: 'a',
      authorId: 'b',
      viewerFollowsAuthor: true,
      mutePosts: true,
    });
    expect(includeAuthorInFeed(g)).toBe(false);
  });
});
