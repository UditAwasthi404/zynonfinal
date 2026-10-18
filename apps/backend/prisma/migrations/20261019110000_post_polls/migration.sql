-- Feed polls (additive, nullable)
ALTER TABLE "Post" ADD COLUMN IF NOT EXISTS "poll" JSONB;

CREATE TABLE IF NOT EXISTS "PostPollVote" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "option" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PostPollVote_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "PostPollVote_postId_option_idx" ON "PostPollVote"("postId", "option");
CREATE UNIQUE INDEX IF NOT EXISTS "PostPollVote_postId_userId_key" ON "PostPollVote"("postId", "userId");

DO $$ BEGIN
  ALTER TABLE "PostPollVote" ADD CONSTRAINT "PostPollVote_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "PostPollVote" ADD CONSTRAINT "PostPollVote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
