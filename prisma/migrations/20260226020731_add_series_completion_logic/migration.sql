-- AlterTable
ALTER TABLE "Series" ADD COLUMN     "expectedEpisodes" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "isCompleted" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Video" ADD COLUMN     "episodeNumber" INTEGER NOT NULL DEFAULT 1;

-- CreateIndex
CREATE INDEX "Series_isCompleted_idx" ON "Series"("isCompleted");
