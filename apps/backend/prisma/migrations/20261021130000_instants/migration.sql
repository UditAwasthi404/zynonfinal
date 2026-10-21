-- CreateEnum
CREATE TYPE "InstantAudience" AS ENUM ('FOLLOWERS', 'CLOSE_FRIENDS');

-- CreateTable
CREATE TABLE "Instant" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "imageUrl" TEXT NOT NULL,
    "caption" TEXT,
    "audience" "InstantAudience" NOT NULL DEFAULT 'FOLLOWERS',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Instant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InstantView" (
    "id" TEXT NOT NULL,
    "instantId" TEXT NOT NULL,
    "viewerId" TEXT NOT NULL,
    "viewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InstantView_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Instant_userId_expiresAt_idx" ON "Instant"("userId", "expiresAt");

-- CreateIndex
CREATE INDEX "Instant_expiresAt_idx" ON "Instant"("expiresAt");

-- CreateIndex
CREATE INDEX "InstantView_viewerId_idx" ON "InstantView"("viewerId");

-- CreateIndex
CREATE UNIQUE INDEX "InstantView_instantId_viewerId_key" ON "InstantView"("instantId", "viewerId");

-- AddForeignKey
ALTER TABLE "Instant" ADD CONSTRAINT "Instant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InstantView" ADD CONSTRAINT "InstantView_instantId_fkey" FOREIGN KEY ("instantId") REFERENCES "Instant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InstantView" ADD CONSTRAINT "InstantView_viewerId_fkey" FOREIGN KEY ("viewerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
