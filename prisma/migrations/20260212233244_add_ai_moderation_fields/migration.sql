-- AlterTable
ALTER TABLE "Video" ADD COLUMN     "aiReport" JSONB,
ADD COLUMN     "moderatorNote" TEXT,
ADD COLUMN     "transcript" TEXT;
