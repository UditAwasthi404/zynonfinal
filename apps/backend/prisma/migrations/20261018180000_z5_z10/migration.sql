-- Z5–Z10 schema expansion

-- User creator fields
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "bioLinks" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "isProfessional" BOOLEAN NOT NULL DEFAULT false;

-- UserSettings safety / reels / DM prefs
ALTER TABLE "UserSettings" ADD COLUMN IF NOT EXISTS "panicMuteUntil" TIMESTAMP(3);
ALTER TABLE "UserSettings" ADD COLUMN IF NOT EXISTS "limitInteractionsUntil" TIMESTAMP(3);
ALTER TABLE "UserSettings" ADD COLUMN IF NOT EXISTS "reelsFocusLimit" INTEGER;
ALTER TABLE "UserSettings" ADD COLUMN IF NOT EXISTS "hideReadReceipts" BOOLEAN NOT NULL DEFAULT false;

-- Post reels + schedule + dial
ALTER TABLE "Post" ADD COLUMN IF NOT EXISTS "isReel" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Post" ADD COLUMN IF NOT EXISTS "alsoOnFeed" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Post" ADD COLUMN IF NOT EXISTS "audioTitle" TEXT;
ALTER TABLE "Post" ADD COLUMN IF NOT EXISTS "audioUrl" TEXT;
ALTER TABLE "Post" ADD COLUMN IF NOT EXISTS "remixOfId" TEXT;
ALTER TABLE "Post" ADD COLUMN IF NOT EXISTS "scheduledAt" TIMESTAMP(3);
ALTER TABLE "Post" ADD COLUMN IF NOT EXISTS "publishedAt" TIMESTAMP(3);
ALTER TABLE "Post" ADD COLUMN IF NOT EXISTS "distributionDial" TEXT NOT NULL DEFAULT 'NOTIFY_FOLLOWERS';

CREATE INDEX IF NOT EXISTS "Post_isReel_createdAt_idx" ON "Post"("isReel", "createdAt");
CREATE INDEX IF NOT EXISTS "Post_scheduledAt_idx" ON "Post"("scheduledAt");
CREATE INDEX IF NOT EXISTS "Post_remixOfId_idx" ON "Post"("remixOfId");

DO $$ BEGIN
  ALTER TABLE "Post" ADD CONSTRAINT "Post_remixOfId_fkey"
    FOREIGN KEY ("remixOfId") REFERENCES "Post"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Conversation group controls
ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "slowModeSec" INTEGER;
ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "mediaOnlyAdmins" BOOLEAN NOT NULL DEFAULT false;

-- Message scheduled send
ALTER TABLE "Message" ADD COLUMN IF NOT EXISTS "scheduledAt" TIMESTAMP(3);
CREATE INDEX IF NOT EXISTS "Message_scheduledAt_idx" ON "Message"("scheduledAt");

-- ReelWatch
CREATE TABLE IF NOT EXISTS "ReelWatch" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "postId" TEXT NOT NULL,
  "watchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "durationMs" INTEGER,
  CONSTRAINT "ReelWatch_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "ReelWatch_userId_watchedAt_idx" ON "ReelWatch"("userId", "watchedAt");
CREATE INDEX IF NOT EXISTS "ReelWatch_postId_idx" ON "ReelWatch"("postId");
CREATE INDEX IF NOT EXISTS "ReelWatch_userId_postId_idx" ON "ReelWatch"("userId", "postId");
DO $$ BEGIN
  ALTER TABLE "ReelWatch" ADD CONSTRAINT "ReelWatch_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "ReelWatch" ADD CONSTRAINT "ReelWatch_postId_fkey"
    FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Notes
CREATE TABLE IF NOT EXISTS "Note" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "text" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Note_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "Note_userId_idx" ON "Note"("userId");
CREATE INDEX IF NOT EXISTS "Note_expiresAt_idx" ON "Note"("expiresAt");
DO $$ BEGIN
  ALTER TABLE "Note" ADD CONSTRAINT "Note_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "NoteMute" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "mutedUserId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "NoteMute_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "NoteMute_userId_mutedUserId_key" ON "NoteMute"("userId", "mutedUserId");
CREATE INDEX IF NOT EXISTS "NoteMute_userId_idx" ON "NoteMute"("userId");
DO $$ BEGIN
  ALTER TABLE "NoteMute" ADD CONSTRAINT "NoteMute_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Hidden words
CREATE TABLE IF NOT EXISTS "HiddenWord" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "word" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "HiddenWord_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "HiddenWord_userId_word_key" ON "HiddenWord"("userId", "word");
CREATE INDEX IF NOT EXISTS "HiddenWord_userId_idx" ON "HiddenWord"("userId");
DO $$ BEGIN
  ALTER TABLE "HiddenWord" ADD CONSTRAINT "HiddenWord_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Reports
DO $$ BEGIN
  CREATE TYPE "ReportReason" AS ENUM ('SPAM', 'HARASSMENT', 'HATE', 'NUDITY', 'VIOLENCE', 'IMPERSONATION', 'OTHER');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE "ReportStatus" AS ENUM ('OPEN', 'REVIEWING', 'ACTIONED', 'DISMISSED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE "ReportTargetType" AS ENUM ('POST', 'COMMENT', 'STORY', 'USER', 'MESSAGE', 'REEL');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "Report" (
  "id" TEXT NOT NULL,
  "reporterId" TEXT NOT NULL,
  "targetType" "ReportTargetType" NOT NULL,
  "targetId" TEXT NOT NULL,
  "reportedUserId" TEXT,
  "postId" TEXT,
  "reason" "ReportReason" NOT NULL,
  "details" TEXT,
  "status" "ReportStatus" NOT NULL DEFAULT 'OPEN',
  "caseId" TEXT NOT NULL,
  "reviewerNote" TEXT,
  "resolvedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Report_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "Report_caseId_key" ON "Report"("caseId");
CREATE INDEX IF NOT EXISTS "Report_status_createdAt_idx" ON "Report"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "Report_reporterId_idx" ON "Report"("reporterId");
CREATE INDEX IF NOT EXISTS "Report_reportedUserId_idx" ON "Report"("reportedUserId");
CREATE INDEX IF NOT EXISTS "Report_targetType_targetId_idx" ON "Report"("targetType", "targetId");
DO $$ BEGIN
  ALTER TABLE "Report" ADD CONSTRAINT "Report_reporterId_fkey"
    FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "Report" ADD CONSTRAINT "Report_reportedUserId_fkey"
    FOREIGN KEY ("reportedUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "Report" ADD CONSTRAINT "Report_postId_fkey"
    FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Channels
CREATE TABLE IF NOT EXISTS "Channel" (
  "id" TEXT NOT NULL,
  "ownerId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Channel_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "Channel_ownerId_name_key" ON "Channel"("ownerId", "name");
CREATE INDEX IF NOT EXISTS "Channel_ownerId_idx" ON "Channel"("ownerId");
DO $$ BEGIN
  ALTER TABLE "Channel" ADD CONSTRAINT "Channel_ownerId_fkey"
    FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "ChannelMember" (
  "id" TEXT NOT NULL,
  "channelId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "muted" BOOLEAN NOT NULL DEFAULT false,
  "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ChannelMember_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "ChannelMember_channelId_userId_key" ON "ChannelMember"("channelId", "userId");
CREATE INDEX IF NOT EXISTS "ChannelMember_userId_idx" ON "ChannelMember"("userId");
DO $$ BEGIN
  ALTER TABLE "ChannelMember" ADD CONSTRAINT "ChannelMember_channelId_fkey"
    FOREIGN KEY ("channelId") REFERENCES "Channel"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "ChannelMember" ADD CONSTRAINT "ChannelMember_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "ChannelMessage" (
  "id" TEXT NOT NULL,
  "channelId" TEXT NOT NULL,
  "senderId" TEXT NOT NULL,
  "text" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ChannelMessage_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "ChannelMessage_channelId_createdAt_idx" ON "ChannelMessage"("channelId", "createdAt");
DO $$ BEGIN
  ALTER TABLE "ChannelMessage" ADD CONSTRAINT "ChannelMessage_channelId_fkey"
    FOREIGN KEY ("channelId") REFERENCES "Channel"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Live
DO $$ BEGIN
  CREATE TYPE "LiveStatus" AS ENUM ('SCHEDULED', 'LIVE', 'ENDED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "LiveSession" (
  "id" TEXT NOT NULL,
  "hostId" TEXT NOT NULL,
  "title" TEXT,
  "status" "LiveStatus" NOT NULL DEFAULT 'LIVE',
  "isPrivate" BOOLEAN NOT NULL DEFAULT false,
  "viewerCount" INTEGER NOT NULL DEFAULT 0,
  "recordingUrl" TEXT,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "endedAt" TIMESTAMP(3),
  CONSTRAINT "LiveSession_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "LiveSession_hostId_status_idx" ON "LiveSession"("hostId", "status");
CREATE INDEX IF NOT EXISTS "LiveSession_status_startedAt_idx" ON "LiveSession"("status", "startedAt");
DO $$ BEGIN
  ALTER TABLE "LiveSession" ADD CONSTRAINT "LiveSession_hostId_fkey"
    FOREIGN KEY ("hostId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "LiveComment" (
  "id" TEXT NOT NULL,
  "liveId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "text" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LiveComment_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "LiveComment_liveId_createdAt_idx" ON "LiveComment"("liveId", "createdAt");
DO $$ BEGIN
  ALTER TABLE "LiveComment" ADD CONSTRAINT "LiveComment_liveId_fkey"
    FOREIGN KEY ("liveId") REFERENCES "LiveSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
