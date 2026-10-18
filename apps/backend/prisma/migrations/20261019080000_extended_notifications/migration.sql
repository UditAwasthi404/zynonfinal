-- New notification types (additive; older clients never receive them unless they opt in)
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'COLLAB_INVITE';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'CHANNEL_POST';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'COMMUNITY_POST';

-- Deep link for extended notifications
ALTER TABLE "Notification" ADD COLUMN IF NOT EXISTS "link" TEXT;
