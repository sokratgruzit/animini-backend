-- AlterTable
ALTER TABLE "Review" ADD COLUMN     "cancelVotes" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "impactAmount" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Vote" ADD COLUMN     "isCancel" BOOLEAN NOT NULL DEFAULT false;
