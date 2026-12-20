-- CreateEnum
CREATE TYPE "SmmPlatform" AS ENUM ('TELEGRAM', 'TWITTER');

-- CreateEnum
CREATE TYPE "SmmActivityType" AS ENUM ('POST', 'REPLY');

-- CreateTable
CREATE TABLE "SmmBotLog" (
    "id" TEXT NOT NULL,
    "platform" "SmmPlatform" NOT NULL,
    "type" "SmmActivityType" NOT NULL,
    "externalId" TEXT NOT NULL,
    "content" TEXT,
    "imageUrl" TEXT,
    "authorHandle" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SmmBotLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SmmBotLog_externalId_key" ON "SmmBotLog"("externalId");

-- CreateIndex
CREATE INDEX "SmmBotLog_platform_createdAt_idx" ON "SmmBotLog"("platform", "createdAt");
