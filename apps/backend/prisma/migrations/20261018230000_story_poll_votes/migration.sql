-- Additive: votes on story poll stickers (no existing data touched)
CREATE TABLE IF NOT EXISTS "StoryPollVote" (
    "id" TEXT NOT NULL,
    "storyId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "stickerIndex" INTEGER NOT NULL,
    "option" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoryPollVote_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "StoryPollVote_storyId_userId_stickerIndex_key" ON "StoryPollVote"("storyId", "userId", "stickerIndex");

CREATE INDEX IF NOT EXISTS "StoryPollVote_storyId_stickerIndex_idx" ON "StoryPollVote"("storyId", "stickerIndex");

ALTER TABLE "StoryPollVote" ADD CONSTRAINT "StoryPollVote_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "Story"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "StoryPollVote" ADD CONSTRAINT "StoryPollVote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
