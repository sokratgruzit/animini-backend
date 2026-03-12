import { prisma } from '../client';
import { VideoStatus, TransactionStatus, Prisma } from '@prisma/client';
import { storageService } from './storage-service';
import { reputationService } from './reputation-service';
import { eventService } from './event-service';
import { REPUTATION_ECONOMY } from '../constants';

export class AdminService {
  /**
   * TERMINATE VIDEO (The Nuclear Option)
   * Full cleanup: Series earnings correction, Author penalty, Storage purge, DB cascade.
   */
  public async terminateVideo(videoId: string, reason: string) {
    return await prisma.$transaction(
      async (tx) => {
        const video = await tx.video.findUnique({
          where: { id: videoId },
          include: { series: true },
        });

        if (!video) throw new Error('Video not found');

        // 1. Series Earnings Correction
        await tx.series.update({
          where: { id: video.seriesId },
          data: {
            totalEarnings: { decrement: video.collectedFunds },
          },
        });

        // 2. Reputation Sanctions
        await reputationService.applyPenalty(
          video.authorId,
          REPUTATION_ECONOMY.AUTHOR.TERMINATION_PENALTY,
          `PROTOCOL_VIOLATION: ${reason}`,
          { videoId: video.id },
          tx
        );

        // 3. Financial Cleanup: Mark PENDING transactions as FAILED
        await tx.transaction.updateMany({
          where: { videoId: video.id, status: TransactionStatus.PENDING },
          data: { status: TransactionStatus.FAILED },
        });

        // 4. Physical File Deletion (Supabase)
        try {
          /**
           * FIXED: Now calling storageService to remove the actual file from Supabase.
           * This ensures no orphaned files are left in the bucket.
           */
          await storageService.deleteFile(video.url);
        } catch (err) {
          // Logged but not blocking DB transaction to ensure database integrity
          console.error(
            `[AdminService] Storage cleanup failed for ${video.url}:`,
            err
          );
        }

        // 5. Database Cleanup
        await tx.vote.deleteMany({ where: { videoId: video.id } });
        await tx.review.deleteMany({
          where: { videoId: video.id, isExecuted: false },
        });

        await tx.video.delete({ where: { id: videoId } });

        // 6. Notifications
        eventService.emitToUser(video.authorId, 'VIDEO_TERMINATED', {
          title: video.title,
          reason,
          penalty: REPUTATION_ECONOMY.AUTHOR.TERMINATION_PENALTY,
        });
        eventService.broadcast('CONTENT_REMOVED', { videoId: video.id });

        return { success: true, purgedFunds: video.collectedFunds };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      }
    );
  }

  /**
   * RECALL TO MODERATION
   * Reverts PUBLISHED video back to MODERATION for re-review.
   */
  public async recallToModeration(videoId: string, reason: string) {
    const video = await prisma.video.findUnique({
      where: { id: videoId },
      select: { id: true, authorId: true, title: true },
    });

    if (!video) throw new Error('Video not found');

    const updatedVideo = await prisma.video.update({
      where: { id: videoId },
      data: { status: VideoStatus.MODERATION },
    });

    eventService.emitToUser(video.authorId, 'VIDEO_RECALLED', {
      videoId: video.id,
      title: video.title,
      reason,
    });

    return updatedVideo;
  }

  /**
   * APPROVE VIDEO (Moderation passed)
   * Activates the video and grants reputation reward to the author.
   */
  public async approveVideo(videoId: string) {
    return await prisma.$transaction(async (tx) => {
      const video = await tx.video.findUnique({
        where: { id: videoId },
        select: { id: true, authorId: true, title: true, status: true },
      });

      if (!video) throw new Error('Video not found');
      if (video.status === VideoStatus.PUBLISHED)
        throw new Error('Already published');

      const updatedVideo = await tx.video.update({
        where: { id: videoId },
        data: { status: VideoStatus.PUBLISHED },
      });

      // Grant reputation reward
      await reputationService.addReputation(
        video.authorId,
        REPUTATION_ECONOMY.AUTHOR.MODERATION_PASSED_GAIN,
        'Moderation Approved',
        { videoId: video.id },
        tx
      );

      // Reset activity to prevent reputation decay
      await tx.user.update({
        where: { id: video.authorId },
        data: { lastActivityAt: new Date() },
      });

      eventService.emitToUser(video.authorId, 'VIDEO_APPROVED', {
        videoId: video.id,
        title: video.title,
      });

      eventService.broadcast('NEW_VIDEO_AVAILABLE', {
        videoId: video.id,
        title: video.title,
      });

      return updatedVideo;
    });
  }

  public async getModerationQueue() {
    return await prisma.video.findMany({
      where: {
        status: VideoStatus.MODERATION,
      },
      select: {
        id: true,
        title: true,
        url: true,
        aiReport: true,
        transcript: true,
        createdAt: true,
        author: {
          select: {
            id: true,
            email: true,
            name: true,
            avatarUrl: true,
          },
        },
      },
      orderBy: {
        createdAt: 'asc',
      },
    });
  }

  public async getGlobalConfig() {
    return await prisma.systemConfig.upsert({
      where: { id: 'GLOBAL_PROTOCOL' },
      update: {},
      create: {
        id: 'GLOBAL_PROTOCOL',
        maxSeries: 0,
        maxEpisodes: 0,
        maxVideoSize: 0,
        videoEconomy: {},
        reputationEconomy: {},
        badgeEconomy: {},
      },
    });
  }

  public async updateGlobalConfig(data: {
    maxSeries?: number;
    maxEpisodes?: number;
    maxVideoSize?: number;
    videoEconomy?: any;
    reputationEconomy?: any;
    badgeEconomy?: any;
  }) {
    return await prisma.systemConfig.upsert({
      where: { id: 'GLOBAL_PROTOCOL' },
      update: data,
      create: {
        id: 'GLOBAL_PROTOCOL',
        maxSeries: data.maxSeries ?? 0,
        maxEpisodes: data.maxEpisodes ?? 0,
        maxVideoSize: data.maxVideoSize ?? 0,
        videoEconomy: data.videoEconomy ?? {},
        reputationEconomy: data.reputationEconomy ?? {},
        badgeEconomy: data.badgeEconomy ?? {},
      },
    });
  }
}

export const adminService = new AdminService();
