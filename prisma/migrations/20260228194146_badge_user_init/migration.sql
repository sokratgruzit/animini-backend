-- CreateEnum
CREATE TYPE "BadgeKey" AS ENUM ('PRODUCER_BRONZE', 'PRODUCER_SILVER', 'PRODUCER_GOLD', 'INQUISITOR_BRONZE', 'INQUISITOR_SILVER', 'INQUISITOR_GOLD', 'ADVOCATE_BRONZE', 'ADVOCATE_SILVER', 'ADVOCATE_GOLD');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "totalCancelVotes" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "totalReviewVotes" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "totalVotedAmount" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "Badge" (
    "id" TEXT NOT NULL,
    "key" "BadgeKey" NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "type" "Role" NOT NULL DEFAULT 'USER',
    "level" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "Badge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserBadge" (
    "id" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,
    "badgeId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserBadge_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Badge_key_key" ON "Badge"("key");

-- CreateIndex
CREATE INDEX "UserBadge_userId_idx" ON "UserBadge"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "UserBadge_userId_badgeId_key" ON "UserBadge"("userId", "badgeId");

-- AddForeignKey
ALTER TABLE "UserBadge" ADD CONSTRAINT "UserBadge_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserBadge" ADD CONSTRAINT "UserBadge_badgeId_fkey" FOREIGN KEY ("badgeId") REFERENCES "Badge"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
