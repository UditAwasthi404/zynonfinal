-- Blend: shared feed between two friends (additive)
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'BLEND_INVITE';

CREATE TABLE IF NOT EXISTS "Blend" (
    "id" TEXT NOT NULL,
    "inviterId" TEXT NOT NULL,
    "inviteeId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "acceptedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Blend_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "Blend_inviteeId_status_idx" ON "Blend"("inviteeId", "status");
CREATE UNIQUE INDEX IF NOT EXISTS "Blend_inviterId_inviteeId_key" ON "Blend"("inviterId", "inviteeId");

DO $$ BEGIN
  ALTER TABLE "Blend" ADD CONSTRAINT "Blend_inviterId_fkey" FOREIGN KEY ("inviterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Blend" ADD CONSTRAINT "Blend_inviteeId_fkey" FOREIGN KEY ("inviteeId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
