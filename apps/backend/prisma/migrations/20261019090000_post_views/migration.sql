-- Creator insights: additive feed-impression table (one row per viewer/post/IST day).
CREATE TABLE IF NOT EXISTS "PostView" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "viewerId" TEXT NOT NULL,
    "dayKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PostView_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "PostView_postId_createdAt_idx" ON "PostView"("postId", "createdAt");
CREATE INDEX IF NOT EXISTS "PostView_viewerId_idx" ON "PostView"("viewerId");
CREATE UNIQUE INDEX IF NOT EXISTS "PostView_postId_viewerId_dayKey_key" ON "PostView"("postId", "viewerId", "dayKey");

DO $$ BEGIN
  ALTER TABLE "PostView" ADD CONSTRAINT "PostView_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "PostView" ADD CONSTRAINT "PostView_viewerId_fkey" FOREIGN KEY ("viewerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
