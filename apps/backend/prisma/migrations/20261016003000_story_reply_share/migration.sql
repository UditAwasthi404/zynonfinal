-- AlterEnum
ALTER TYPE "MessageType" ADD VALUE IF NOT EXISTS 'STORY_REPLY';
ALTER TYPE "MessageType" ADD VALUE IF NOT EXISTS 'STORY_SHARE';

-- AlterTable
ALTER TABLE "Message" ADD COLUMN IF NOT EXISTS "sharedStoryId" TEXT;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Message_sharedStoryId_idx" ON "Message"("sharedStoryId");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Message_sharedStoryId_fkey'
  ) THEN
    ALTER TABLE "Message"
      ADD CONSTRAINT "Message_sharedStoryId_fkey"
      FOREIGN KEY ("sharedStoryId") REFERENCES "Story"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
