-- Friend map presence (opt-in, city-level, auto-expiring). Additive only.
CREATE TABLE IF NOT EXISTS "MapPresence" (
    "userId" TEXT NOT NULL,
    "cityKey" TEXT NOT NULL,
    "audience" TEXT NOT NULL DEFAULT 'MUTUALS',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MapPresence_pkey" PRIMARY KEY ("userId")
);

CREATE INDEX IF NOT EXISTS "MapPresence_cityKey_idx" ON "MapPresence"("cityKey");

DO $$ BEGIN
  ALTER TABLE "MapPresence" ADD CONSTRAINT "MapPresence_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
