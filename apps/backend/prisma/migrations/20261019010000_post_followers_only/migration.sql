-- Additive: followers-only post visibility (defaults to public for all existing posts)
ALTER TABLE "Post" ADD COLUMN IF NOT EXISTS "followersOnly" BOOLEAN NOT NULL DEFAULT false;
