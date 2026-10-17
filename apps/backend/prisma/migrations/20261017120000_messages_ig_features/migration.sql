-- Message feature expansion: reactions, reply, unsend, receipts, mute/pin/archive,
-- disappearing, presence, calls, linked devices, encrypted backup.

CREATE TYPE "CallKind" AS ENUM ('AUDIO', 'VIDEO');
CREATE TYPE "CallStatus" AS ENUM ('RINGING', 'ACTIVE', 'ENDED', 'MISSED', 'DECLINED', 'BUSY');

ALTER TYPE "ConversationRole" ADD VALUE IF NOT EXISTS 'ADMIN';
ALTER TYPE "MessageType" ADD VALUE IF NOT EXISTS 'SYSTEM';
ALTER TYPE "MessageType" ADD VALUE IF NOT EXISTS 'CALL';

ALTER TABLE "Conversation"
  ADD COLUMN IF NOT EXISTS "userLowLastDeliveredAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "userHighLastDeliveredAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "disappearAfterSec" INTEGER,
  ADD COLUMN IF NOT EXISTS "vanishMode" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "theme" TEXT;

ALTER TABLE "ConversationMember"
  ADD COLUMN IF NOT EXISTS "lastDeliveredAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "mutedUntil" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "pinnedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "hiddenAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "ConversationMember_userId_pinnedAt_idx" ON "ConversationMember"("userId", "pinnedAt");
CREATE INDEX IF NOT EXISTS "ConversationMember_userId_archivedAt_idx" ON "ConversationMember"("userId", "archivedAt");

ALTER TABLE "Message"
  ADD COLUMN IF NOT EXISTS "clientId" TEXT,
  ADD COLUMN IF NOT EXISTS "replyToId" TEXT,
  ADD COLUMN IF NOT EXISTS "forwardedFromId" TEXT,
  ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "deletedForAll" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "editedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "expiresAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "vanishMode" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS "Message_replyToId_idx" ON "Message"("replyToId");
CREATE INDEX IF NOT EXISTS "Message_expiresAt_idx" ON "Message"("expiresAt");

DO $$ BEGIN
  ALTER TABLE "Message"
    ADD CONSTRAINT "Message_replyToId_fkey"
    FOREIGN KEY ("replyToId") REFERENCES "Message"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "Message_conversationId_clientId_key"
  ON "Message"("conversationId", "clientId")
  WHERE "clientId" IS NOT NULL;

CREATE TABLE IF NOT EXISTS "MessageReaction" (
  "id" TEXT NOT NULL,
  "messageId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "emoji" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MessageReaction_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "MessageReaction_messageId_userId_key" ON "MessageReaction"("messageId", "userId");
CREATE INDEX IF NOT EXISTS "MessageReaction_messageId_idx" ON "MessageReaction"("messageId");

DO $$ BEGIN
  ALTER TABLE "MessageReaction"
    ADD CONSTRAINT "MessageReaction_messageId_fkey"
    FOREIGN KEY ("messageId") REFERENCES "Message"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "MessageReaction"
    ADD CONSTRAINT "MessageReaction_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "UserPresence" (
  "userId" TEXT NOT NULL,
  "online" BOOLEAN NOT NULL DEFAULT false,
  "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "UserPresence_pkey" PRIMARY KEY ("userId")
);

DO $$ BEGIN
  ALTER TABLE "UserPresence"
    ADD CONSTRAINT "UserPresence_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "LinkedDevice" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "deviceKey" TEXT,
  "lastActiveAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revokedAt" TIMESTAMP(3),
  CONSTRAINT "LinkedDevice_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "LinkedDevice_userId_idx" ON "LinkedDevice"("userId");

DO $$ BEGIN
  ALTER TABLE "LinkedDevice"
    ADD CONSTRAINT "LinkedDevice_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "EncryptedBackup" (
  "userId" TEXT NOT NULL,
  "blobKey" TEXT,
  "sizeBytes" INTEGER NOT NULL DEFAULT 0,
  "lastBackupAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EncryptedBackup_pkey" PRIMARY KEY ("userId")
);

DO $$ BEGIN
  ALTER TABLE "EncryptedBackup"
    ADD CONSTRAINT "EncryptedBackup_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "CallSession" (
  "id" TEXT NOT NULL,
  "conversationId" TEXT NOT NULL,
  "initiatorId" TEXT NOT NULL,
  "kind" "CallKind" NOT NULL DEFAULT 'AUDIO',
  "status" "CallStatus" NOT NULL DEFAULT 'RINGING',
  "startedAt" TIMESTAMP(3),
  "endedAt" TIMESTAMP(3),
  "durationSec" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CallSession_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "CallSession_conversationId_createdAt_idx" ON "CallSession"("conversationId", "createdAt");
CREATE INDEX IF NOT EXISTS "CallSession_initiatorId_idx" ON "CallSession"("initiatorId");

DO $$ BEGIN
  ALTER TABLE "CallSession"
    ADD CONSTRAINT "CallSession_conversationId_fkey"
    FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "CallSession"
    ADD CONSTRAINT "CallSession_initiatorId_fkey"
    FOREIGN KEY ("initiatorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
