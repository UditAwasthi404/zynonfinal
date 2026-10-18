-- User tags on posts
CREATE TABLE "PostUserTag" (
    "postId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PostUserTag_pkey" PRIMARY KEY ("postId","userId")
);
CREATE INDEX "PostUserTag_userId_idx" ON "PostUserTag"("userId");
ALTER TABLE "PostUserTag" ADD CONSTRAINT "PostUserTag_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PostUserTag" ADD CONSTRAINT "PostUserTag_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Compose drafts (one per user)
CREATE TABLE "PostDraft" (
    "userId" TEXT NOT NULL,
    "caption" TEXT,
    "altText" TEXT,
    "mediaUrls" JSONB NOT NULL DEFAULT '[]',
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PostDraft_pkey" PRIMARY KEY ("userId")
);
ALTER TABLE "PostDraft" ADD CONSTRAINT "PostDraft_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Saved collections
CREATE TABLE "SaveCollection" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SaveCollection_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SaveCollection_userId_name_key" ON "SaveCollection"("userId", "name");
CREATE INDEX "SaveCollection_userId_createdAt_idx" ON "SaveCollection"("userId", "createdAt");
ALTER TABLE "SaveCollection" ADD CONSTRAINT "SaveCollection_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SavedPost" ADD COLUMN "collectionId" TEXT;
CREATE INDEX "SavedPost_collectionId_idx" ON "SavedPost"("collectionId");
ALTER TABLE "SavedPost" ADD CONSTRAINT "SavedPost_collectionId_fkey" FOREIGN KEY ("collectionId") REFERENCES "SaveCollection"("id") ON DELETE SET NULL ON UPDATE CASCADE;
