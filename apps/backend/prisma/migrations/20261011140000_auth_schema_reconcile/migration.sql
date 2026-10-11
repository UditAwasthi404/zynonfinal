-- Reconcile live auth schema with Prisma models that were applied via db push.
-- Forward-only: does not edit 20261011061500_init_postgres.

-- Extensions
CREATE EXTENSION IF NOT EXISTS citext;

-- Enums (idempotent ADD VALUE)
ALTER TYPE "UserStatus" ADD VALUE IF NOT EXISTS 'DISABLED';

ALTER TYPE "AuthEventType" ADD VALUE IF NOT EXISTS 'TWO_FACTOR_SETUP';
ALTER TYPE "AuthEventType" ADD VALUE IF NOT EXISTS 'TWO_FACTOR_ENABLED';
ALTER TYPE "AuthEventType" ADD VALUE IF NOT EXISTS 'TWO_FACTOR_DISABLED';
ALTER TYPE "AuthEventType" ADD VALUE IF NOT EXISTS 'TWO_FACTOR_CHALLENGE';
ALTER TYPE "AuthEventType" ADD VALUE IF NOT EXISTS 'TWO_FACTOR_FAILED';
ALTER TYPE "AuthEventType" ADD VALUE IF NOT EXISTS 'TWO_FACTOR_BACKUP_USED';
ALTER TYPE "AuthEventType" ADD VALUE IF NOT EXISTS 'ACCOUNT_DISABLED';
ALTER TYPE "AuthEventType" ADD VALUE IF NOT EXISTS 'ACCOUNT_REACTIVATED';
ALTER TYPE "AuthEventType" ADD VALUE IF NOT EXISTS 'ACCOUNT_DELETION_SCHEDULED';
ALTER TYPE "AuthEventType" ADD VALUE IF NOT EXISTS 'ACCOUNT_DELETED';

-- User columns for 2FA + account lifecycle
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "totpSecretEnc" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "totpEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "totpEnabledAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "disabledAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "deletionScheduledAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3);

-- Normalize identity before citext conversion
UPDATE "User" SET "email" = lower("email"), "username" = lower("username");

ALTER TABLE "User" ALTER COLUMN "email" TYPE CITEXT USING "email"::citext;
ALTER TABLE "User" ALTER COLUMN "username" TYPE CITEXT USING "username"::citext;

CREATE INDEX IF NOT EXISTS "User_deletionScheduledAt_idx" ON "User"("deletionScheduledAt");
CREATE INDEX IF NOT EXISTS "User_status_deletionScheduledAt_idx" ON "User"("status", "deletionScheduledAt");

-- Two-factor backup codes
CREATE TABLE IF NOT EXISTS "TwoFactorBackupCode" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TwoFactorBackupCode_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "TwoFactorBackupCode_userId_idx" ON "TwoFactorBackupCode"("userId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'TwoFactorBackupCode_userId_fkey'
  ) THEN
    ALTER TABLE "TwoFactorBackupCode"
      ADD CONSTRAINT "TwoFactorBackupCode_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- Ensure session.device belongs to session.user
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Device_id_userId_key'
  ) THEN
    ALTER TABLE "Device" ADD CONSTRAINT "Device_id_userId_key" UNIQUE ("id", "userId");
  END IF;
END $$;

ALTER TABLE "Session" DROP CONSTRAINT IF EXISTS "Session_deviceId_fkey";

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Session_deviceId_userId_fkey'
  ) THEN
    ALTER TABLE "Session"
      ADD CONSTRAINT "Session_deviceId_userId_fkey"
      FOREIGN KEY ("deviceId", "userId") REFERENCES "Device"("id", "userId")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- Session cleanup / expiry helpers
CREATE INDEX IF NOT EXISTS "Session_expiresAt_idx" ON "Session"("expiresAt");
CREATE INDEX IF NOT EXISTS "Session_revokedAt_expiresAt_idx" ON "Session"("revokedAt", "expiresAt");
