-- CreateTable
CREATE TABLE "SystemConfig" (
    "id" TEXT NOT NULL DEFAULT 'GLOBAL_PROTOCOL',
    "maxSeries" INTEGER NOT NULL DEFAULT 0,
    "maxEpisodes" INTEGER NOT NULL DEFAULT 0,
    "maxVideoSize" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SystemConfig_pkey" PRIMARY KEY ("id")
);
