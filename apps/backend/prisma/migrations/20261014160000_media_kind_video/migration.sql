-- CreateEnum
CREATE TYPE "MediaKind" AS ENUM ('IMAGE', 'VIDEO');

-- AlterTable
ALTER TABLE "Post" ADD COLUMN "mediaType" "MediaKind" NOT NULL DEFAULT 'IMAGE';

-- AlterTable
ALTER TABLE "Story" ADD COLUMN "mediaType" "MediaKind" NOT NULL DEFAULT 'IMAGE';

-- CreateIndex
CREATE INDEX "Post_mediaType_createdAt_idx" ON "Post"("mediaType", "createdAt");
