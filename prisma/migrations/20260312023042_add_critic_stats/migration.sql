-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "BadgeKey" ADD VALUE 'CENSOR_BRONZE';
ALTER TYPE "BadgeKey" ADD VALUE 'CENSOR_SILVER';
ALTER TYPE "BadgeKey" ADD VALUE 'CENSOR_GOLD';
ALTER TYPE "BadgeKey" ADD VALUE 'PATRON_BRONZE';
ALTER TYPE "BadgeKey" ADD VALUE 'PATRON_SILVER';
ALTER TYPE "BadgeKey" ADD VALUE 'PATRON_GOLD';
ALTER TYPE "BadgeKey" ADD VALUE 'REAPER_BRONZE';
ALTER TYPE "BadgeKey" ADD VALUE 'REAPER_SILVER';
ALTER TYPE "BadgeKey" ADD VALUE 'REAPER_GOLD';
ALTER TYPE "BadgeKey" ADD VALUE 'ARCHITECT_GENESIS';
ALTER TYPE "BadgeKey" ADD VALUE 'BETA_TESTER_GENESIS';
ALTER TYPE "BadgeKey" ADD VALUE 'PIONEER_GENESIS';
ALTER TYPE "BadgeKey" ADD VALUE 'CRITIC_ZERO_GENESIS';
ALTER TYPE "BadgeKey" ADD VALUE 'VANGUARD_GENESIS';
ALTER TYPE "BadgeKey" ADD VALUE 'FOUNDER_VOTE_GENESIS';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "confirmedCensorships" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "duelVictories" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "successfulPatronages" INTEGER NOT NULL DEFAULT 0;
