-- "Add Yours" story chains (additive, nullable)
ALTER TABLE "Story" ADD COLUMN IF NOT EXISTS "addYoursRootId" TEXT;
CREATE INDEX IF NOT EXISTS "Story_addYoursRootId_createdAt_idx" ON "Story"("addYoursRootId", "createdAt");
