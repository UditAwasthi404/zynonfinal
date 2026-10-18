-- AlterTable
ALTER TABLE "ChannelMember" ADD COLUMN IF NOT EXISTS "lastReadAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ChannelReaction" (
    "id" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "emoji" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChannelReaction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ChannelReaction_messageId_idx" ON "ChannelReaction"("messageId");

-- CreateIndex
CREATE UNIQUE INDEX "ChannelReaction_messageId_userId_key" ON "ChannelReaction"("messageId", "userId");

-- AddForeignKey
ALTER TABLE "ChannelReaction" ADD CONSTRAINT "ChannelReaction_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "ChannelMessage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChannelReaction" ADD CONSTRAINT "ChannelReaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

