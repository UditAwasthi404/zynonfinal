-- Z1: post location
ALTER TABLE "Post" ADD COLUMN IF NOT EXISTS "location" TEXT;

-- Z4: feed prefs
ALTER TABLE "UserSettings" ADD COLUMN IF NOT EXISTS "feedMode" TEXT NOT NULL DEFAULT 'FOLLOWING';
ALTER TABLE "UserSettings" ADD COLUMN IF NOT EXISTS "suggestedFeedEnabled" BOOLEAN NOT NULL DEFAULT false;

-- Z2: Close Friends lists
CREATE TABLE IF NOT EXISTS "CloseFriendList" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CloseFriendList_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "CloseFriendList_ownerId_name_key" ON "CloseFriendList"("ownerId", "name");
CREATE INDEX IF NOT EXISTS "CloseFriendList_ownerId_idx" ON "CloseFriendList"("ownerId");
ALTER TABLE "CloseFriendList" DROP CONSTRAINT IF EXISTS "CloseFriendList_ownerId_fkey";
ALTER TABLE "CloseFriendList" ADD CONSTRAINT "CloseFriendList_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill default list per CF owner
INSERT INTO "CloseFriendList" ("id", "ownerId", "name", "createdAt")
SELECT replace(gen_random_uuid()::text, '-', ''), "ownerId", 'Close Friends', CURRENT_TIMESTAMP
FROM "CloseFriend"
GROUP BY "ownerId"
ON CONFLICT ("ownerId", "name") DO NOTHING;

-- Also create default list for users who already have settings but no CF (lazy create in app is fine)

ALTER TABLE "CloseFriend" ADD COLUMN IF NOT EXISTS "listId" TEXT;

UPDATE "CloseFriend" cf
SET "listId" = l."id"
FROM "CloseFriendList" l
WHERE l."ownerId" = cf."ownerId" AND l."name" = 'Close Friends' AND cf."listId" IS NULL;

-- Orphan rows: create list then assign
INSERT INTO "CloseFriendList" ("id", "ownerId", "name", "createdAt")
SELECT replace(gen_random_uuid()::text, '-', ''), cf."ownerId", 'Close Friends', CURRENT_TIMESTAMP
FROM "CloseFriend" cf
WHERE cf."listId" IS NULL
GROUP BY cf."ownerId"
ON CONFLICT ("ownerId", "name") DO NOTHING;

UPDATE "CloseFriend" cf
SET "listId" = l."id"
FROM "CloseFriendList" l
WHERE l."ownerId" = cf."ownerId" AND l."name" = 'Close Friends' AND cf."listId" IS NULL;

DELETE FROM "CloseFriend" WHERE "listId" IS NULL;

ALTER TABLE "CloseFriend" ALTER COLUMN "listId" SET NOT NULL;

DROP INDEX IF EXISTS "CloseFriend_ownerId_friendId_key";
CREATE UNIQUE INDEX IF NOT EXISTS "CloseFriend_listId_friendId_key" ON "CloseFriend"("listId", "friendId");
CREATE INDEX IF NOT EXISTS "CloseFriend_listId_idx" ON "CloseFriend"("listId");

ALTER TABLE "CloseFriend" DROP CONSTRAINT IF EXISTS "CloseFriend_listId_fkey";
ALTER TABLE "CloseFriend" ADD CONSTRAINT "CloseFriend_listId_fkey" FOREIGN KEY ("listId") REFERENCES "CloseFriendList"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Stories: stickers, ttl, CF list
ALTER TABLE "Story" ADD COLUMN IF NOT EXISTS "stickers" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "Story" ADD COLUMN IF NOT EXISTS "ttlHours" INTEGER NOT NULL DEFAULT 24;
ALTER TABLE "Story" ADD COLUMN IF NOT EXISTS "closeFriendsListId" TEXT;
ALTER TABLE "Story" DROP CONSTRAINT IF EXISTS "Story_closeFriendsListId_fkey";
ALTER TABLE "Story" ADD CONSTRAINT "Story_closeFriendsListId_fkey" FOREIGN KEY ("closeFriendsListId") REFERENCES "CloseFriendList"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Highlights
CREATE TABLE IF NOT EXISTS "StoryHighlight" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "coverUrl" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "StoryHighlight_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "StoryHighlight_userId_sortOrder_idx" ON "StoryHighlight"("userId", "sortOrder");
ALTER TABLE "StoryHighlight" DROP CONSTRAINT IF EXISTS "StoryHighlight_userId_fkey";
ALTER TABLE "StoryHighlight" ADD CONSTRAINT "StoryHighlight_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "StoryHighlightItem" (
    "id" TEXT NOT NULL,
    "highlightId" TEXT NOT NULL,
    "storyId" TEXT,
    "imageUrl" TEXT NOT NULL,
    "mediaType" "MediaKind" NOT NULL DEFAULT 'IMAGE',
    "caption" TEXT,
    "stickers" JSONB NOT NULL DEFAULT '[]',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StoryHighlightItem_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "StoryHighlightItem_highlightId_sortOrder_idx" ON "StoryHighlightItem"("highlightId", "sortOrder");
ALTER TABLE "StoryHighlightItem" DROP CONSTRAINT IF EXISTS "StoryHighlightItem_highlightId_fkey";
ALTER TABLE "StoryHighlightItem" ADD CONSTRAINT "StoryHighlightItem_highlightId_fkey" FOREIGN KEY ("highlightId") REFERENCES "StoryHighlight"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Feed feedback
DO $$ BEGIN
  CREATE TYPE "FeedFeedbackType" AS ENUM ('SEE_FEWER', 'NOT_INTERESTED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "FeedFeedback" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "postId" TEXT,
    "authorId" TEXT,
    "type" "FeedFeedbackType" NOT NULL,
    "topic" TEXT,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FeedFeedback_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "FeedFeedback_userId_createdAt_idx" ON "FeedFeedback"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "FeedFeedback_userId_authorId_idx" ON "FeedFeedback"("userId", "authorId");
CREATE INDEX IF NOT EXISTS "FeedFeedback_userId_type_idx" ON "FeedFeedback"("userId", "type");
ALTER TABLE "FeedFeedback" DROP CONSTRAINT IF EXISTS "FeedFeedback_userId_fkey";
ALTER TABLE "FeedFeedback" ADD CONSTRAINT "FeedFeedback_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
