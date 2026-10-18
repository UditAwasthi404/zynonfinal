-- Community notes: additive tables only.
-- CreateTable
CREATE TABLE IF NOT EXISTS "CommunityNote" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "sourceUrl" TEXT,
    "status" TEXT NOT NULL DEFAULT 'NEEDS_RATINGS',
    "helpfulCount" INTEGER NOT NULL DEFAULT 0,
    "notHelpfulCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CommunityNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "CommunityNoteRating" (
    "id" TEXT NOT NULL,
    "noteId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "helpful" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CommunityNoteRating_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "CommunityNote_postId_status_idx" ON "CommunityNote"("postId", "status");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "CommunityNote_authorId_createdAt_idx" ON "CommunityNote"("authorId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "CommunityNote_postId_authorId_key" ON "CommunityNote"("postId", "authorId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "CommunityNoteRating_userId_idx" ON "CommunityNoteRating"("userId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "CommunityNoteRating_noteId_userId_key" ON "CommunityNoteRating"("noteId", "userId");

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "CommunityNote" ADD CONSTRAINT "CommunityNote_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "CommunityNote" ADD CONSTRAINT "CommunityNote_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "CommunityNoteRating" ADD CONSTRAINT "CommunityNoteRating_noteId_fkey" FOREIGN KEY ("noteId") REFERENCES "CommunityNote"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "CommunityNoteRating" ADD CONSTRAINT "CommunityNoteRating_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;


