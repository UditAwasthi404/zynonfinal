-- Z1: carousel media slides (imageUrl remains cover/primary)
CREATE TABLE "PostMedia" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "mediaType" "MediaKind" NOT NULL DEFAULT 'IMAGE',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PostMedia_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PostMedia_postId_sortOrder_key" ON "PostMedia"("postId", "sortOrder");
CREATE INDEX "PostMedia_postId_idx" ON "PostMedia"("postId");

ALTER TABLE "PostMedia" ADD CONSTRAINT "PostMedia_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill one slide per existing post
INSERT INTO "PostMedia" ("id", "postId", "url", "mediaType", "sortOrder", "createdAt")
SELECT
  replace(gen_random_uuid()::text, '-', ''),
  "id",
  "imageUrl",
  "mediaType",
  0,
  "createdAt"
FROM "Post";
