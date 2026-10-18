-- Fixed-ratio media frames: width / height of a post's first media (nullable, backfill not required)
ALTER TABLE "Post" ADD COLUMN IF NOT EXISTS "aspectRatio" DOUBLE PRECISION;
