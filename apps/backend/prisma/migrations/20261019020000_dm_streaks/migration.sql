-- DM streaks (additive, nullable)
ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "streakCount" INTEGER;
ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "streakDay" TEXT;
ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "userLowStreakDay" TEXT;
ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "userHighStreakDay" TEXT;
