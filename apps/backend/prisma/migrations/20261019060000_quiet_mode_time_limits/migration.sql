-- Quiet hours, quiet status and daily limit (all nullable, additive)
ALTER TABLE "UserSettings" ADD COLUMN IF NOT EXISTS "dailyLimitMinutes" INTEGER;
ALTER TABLE "UserSettings" ADD COLUMN IF NOT EXISTS "quietScheduleEnd" INTEGER;
ALTER TABLE "UserSettings" ADD COLUMN IF NOT EXISTS "quietScheduleStart" INTEGER;
ALTER TABLE "UserSettings" ADD COLUMN IF NOT EXISTS "quietStatusText" TEXT;

-- Per-day active usage
CREATE TABLE IF NOT EXISTS "UsageDay" (
    "userId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "seconds" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UsageDay_pkey" PRIMARY KEY ("userId","day")
);

DO $$ BEGIN
  ALTER TABLE "UsageDay" ADD CONSTRAINT "UsageDay_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
