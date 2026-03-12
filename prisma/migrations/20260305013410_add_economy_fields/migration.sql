-- AlterTable
ALTER TABLE "SystemConfig" ADD COLUMN     "badgeEconomy" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "reputationEconomy" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "videoEconomy" JSONB NOT NULL DEFAULT '{}';
