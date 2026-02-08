-- CreateIndex
CREATE INDEX "ReputationLog_userId_createdAt_idx" ON "ReputationLog"("userId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "Review_videoId_idx" ON "Review"("videoId");

-- CreateIndex
CREATE INDEX "Review_criticId_idx" ON "Review"("criticId");

-- CreateIndex
CREATE INDEX "Series_authorId_idx" ON "Series"("authorId");

-- CreateIndex
CREATE INDEX "Series_genre_idx" ON "Series"("genre");

-- CreateIndex
CREATE INDEX "Transaction_userId_createdAt_idx" ON "Transaction"("userId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "User_lastActivityAt_idx" ON "User"("lastActivityAt");

-- CreateIndex
CREATE INDEX "User_reputation_idx" ON "User"("reputation" DESC);

-- CreateIndex
CREATE INDEX "Video_seriesId_idx" ON "Video"("seriesId");

-- CreateIndex
CREATE INDEX "Video_status_idx" ON "Video"("status");

-- CreateIndex
CREATE INDEX "Vote_userId_idx" ON "Vote"("userId");

-- CreateIndex
CREATE INDEX "Vote_videoId_idx" ON "Vote"("videoId");

-- CreateIndex
CREATE INDEX "Vote_reviewId_idx" ON "Vote"("reviewId");
