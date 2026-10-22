-- Pinned comment per post (additive, nullable)
ALTER TABLE "Post" ADD COLUMN IF NOT EXISTS "pinnedCommentId" TEXT;
