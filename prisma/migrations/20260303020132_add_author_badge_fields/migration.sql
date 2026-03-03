-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "BadgeKey" ADD VALUE 'SHOWRUNNER_BRONZE';
ALTER TYPE "BadgeKey" ADD VALUE 'SHOWRUNNER_SILVER';
ALTER TYPE "BadgeKey" ADD VALUE 'SHOWRUNNER_GOLD';
ALTER TYPE "BadgeKey" ADD VALUE 'HITMAKER_BRONZE';
ALTER TYPE "BadgeKey" ADD VALUE 'HITMAKER_SILVER';
ALTER TYPE "BadgeKey" ADD VALUE 'HITMAKER_GOLD';
ALTER TYPE "BadgeKey" ADD VALUE 'LEGEND_BRONZE';
ALTER TYPE "BadgeKey" ADD VALUE 'LEGEND_SILVER';
ALTER TYPE "BadgeKey" ADD VALUE 'LEGEND_GOLD';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "completedEpisodes" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "defendedReviews" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "totalFunding" DOUBLE PRECISION NOT NULL DEFAULT 0;
