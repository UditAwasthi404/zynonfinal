-- CreateEnum
CREATE TYPE "ConversationKind" AS ENUM ('DIRECT', 'GROUP');

-- CreateEnum
CREATE TYPE "ConversationRole" AS ENUM ('OWNER', 'MEMBER');

-- CreateEnum
CREATE TYPE "MessageType" AS ENUM ('TEXT', 'POST_SHARE', 'VOICE', 'GIF', 'IMAGE');

-- AlterTable Comment: parent replies
ALTER TABLE "Comment" ADD COLUMN "parentId" TEXT;

-- AlterTable Conversation: groups
ALTER TABLE "Conversation" ADD COLUMN "kind" "ConversationKind" NOT NULL DEFAULT 'DIRECT';
ALTER TABLE "Conversation" ADD COLUMN "title" TEXT;
ALTER TABLE "Conversation" ALTER COLUMN "userLowId" DROP NOT NULL;
ALTER TABLE "Conversation" ALTER COLUMN "userHighId" DROP NOT NULL;

-- AlterTable Message: rich types
ALTER TABLE "Message" ADD COLUMN "type" "MessageType" NOT NULL DEFAULT 'TEXT';
ALTER TABLE "Message" ADD COLUMN "mediaUrl" TEXT;
ALTER TABLE "Message" ADD COLUMN "durationMs" INTEGER;
ALTER TABLE "Message" ADD COLUMN "sharedPostId" TEXT;
ALTER TABLE "Message" ALTER COLUMN "text" DROP NOT NULL;

-- CreateTable
CREATE TABLE "ConversationMember" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "ConversationRole" NOT NULL DEFAULT 'MEMBER',
    "lastReadAt" TIMESTAMP(3),
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConversationMember_pkey" PRIMARY KEY ("id")
);

-- Indexes
CREATE INDEX "Comment_postId_parentId_createdAt_idx" ON "Comment"("postId", "parentId", "createdAt");
CREATE INDEX "Conversation_kind_lastMessageAt_idx" ON "Conversation"("kind", "lastMessageAt");
CREATE INDEX "Message_sharedPostId_idx" ON "Message"("sharedPostId");
CREATE UNIQUE INDEX "ConversationMember_conversationId_userId_key" ON "ConversationMember"("conversationId", "userId");
CREATE INDEX "ConversationMember_userId_idx" ON "ConversationMember"("userId");

-- FKs
ALTER TABLE "Comment" ADD CONSTRAINT "Comment_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Comment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ConversationMember" ADD CONSTRAINT "ConversationMember_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ConversationMember" ADD CONSTRAINT "ConversationMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Message" ADD CONSTRAINT "Message_sharedPostId_fkey" FOREIGN KEY ("sharedPostId") REFERENCES "Post"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill DIRECT members
INSERT INTO "ConversationMember" ("id", "conversationId", "userId", "role", "lastReadAt", "joinedAt")
SELECT 'cm' || substr(md5(random()::text || clock_timestamp()::text || c."id" || c."userLowId"), 1, 22),
       c."id", c."userLowId", 'MEMBER', c."userLowLastReadAt", c."createdAt"
FROM "Conversation" c
WHERE c."userLowId" IS NOT NULL
ON CONFLICT ("conversationId", "userId") DO NOTHING;

INSERT INTO "ConversationMember" ("id", "conversationId", "userId", "role", "lastReadAt", "joinedAt")
SELECT 'cm' || substr(md5(random()::text || clock_timestamp()::text || c."id" || c."userHighId"), 1, 22),
       c."id", c."userHighId", 'MEMBER', c."userHighLastReadAt", c."createdAt"
FROM "Conversation" c
WHERE c."userHighId" IS NOT NULL
ON CONFLICT ("conversationId", "userId") DO NOTHING;
