/*
  Warnings:

  - You are about to drop the column `totalCancelVotes` on the `User` table. All the data in the column will be lost.
  - You are about to drop the column `totalReviewVotes` on the `User` table. All the data in the column will be lost.
  - You are about to drop the column `totalVotedAmount` on the `User` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "User" DROP COLUMN "totalCancelVotes",
DROP COLUMN "totalReviewVotes",
DROP COLUMN "totalVotedAmount",
ADD COLUMN     "cancelVotes" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "currentVotes" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "votesRequired" DOUBLE PRECISION NOT NULL DEFAULT 50;
