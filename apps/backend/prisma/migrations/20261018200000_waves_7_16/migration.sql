-- Waves 7–16 / Z11–Z16 schema

-- User profile identity (Wave 8 / Z11)
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "pronouns" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "ctaLabel" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "ctaUrl" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "accountType" TEXT NOT NULL DEFAULT 'PERSONAL';
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "verificationRequestedAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "verifiedAt" TIMESTAMP(3);

-- UserSettings (Waves 7, 11, 12)
ALTER TABLE "UserSettings" ADD COLUMN IF NOT EXISTS "quietModeUntil" TIMESTAMP(3);
ALTER TABLE "UserSettings" ADD COLUMN IF NOT EXISTS "captionsEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "UserSettings" ADD COLUMN IF NOT EXISTS "takeABreakReminders" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "UserSettings" ADD COLUMN IF NOT EXISTS "aiAssistEnabled" BOOLEAN NOT NULL DEFAULT false;

-- Post extras (Waves 7, 8, 10)
ALTER TABLE "Post" ADD COLUMN IF NOT EXISTS "pinnedAt" TIMESTAMP(3);
ALTER TABLE "Post" ADD COLUMN IF NOT EXISTS "isTrialReel" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Post" ADD COLUMN IF NOT EXISTS "captionsUrl" TEXT;
ALTER TABLE "Post" ADD COLUMN IF NOT EXISTS "templateId" TEXT;
CREATE INDEX IF NOT EXISTS "Post_userId_pinnedAt_idx" ON "Post"("userId", "pinnedAt");

-- Collab invites (Wave 8)
CREATE TABLE IF NOT EXISTS "PostCollab" (
  "id" TEXT NOT NULL,
  "postId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PostCollab_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "PostCollab_postId_userId_key" ON "PostCollab"("postId", "userId");
CREATE INDEX IF NOT EXISTS "PostCollab_userId_status_idx" ON "PostCollab"("userId", "status");
DO $$ BEGIN
  ALTER TABLE "PostCollab" ADD CONSTRAINT "PostCollab_postId_fkey"
    FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "PostCollab" ADD CONSTRAINT "PostCollab_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Hashtag follows (Wave 7)
CREATE TABLE IF NOT EXISTS "HashtagFollow" (
  "userId" TEXT NOT NULL,
  "hashtagId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "HashtagFollow_pkey" PRIMARY KEY ("userId", "hashtagId")
);
CREATE INDEX IF NOT EXISTS "HashtagFollow_hashtagId_idx" ON "HashtagFollow"("hashtagId");
DO $$ BEGIN
  ALTER TABLE "HashtagFollow" ADD CONSTRAINT "HashtagFollow_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "HashtagFollow" ADD CONSTRAINT "HashtagFollow_hashtagId_fkey"
    FOREIGN KEY ("hashtagId") REFERENCES "Hashtag"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Shop products (Wave 16 commerce shell)
CREATE TABLE IF NOT EXISTS "ShopProduct" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "priceCents" INTEGER NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "imageUrl" TEXT,
  "url" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ShopProduct_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "ShopProduct_userId_createdAt_idx" ON "ShopProduct"("userId", "createdAt");
DO $$ BEGIN
  ALTER TABLE "ShopProduct" ADD CONSTRAINT "ShopProduct_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
