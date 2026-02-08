import { prisma } from '../client';
import { VideoStatus, TransactionType, Prisma, Genre } from '@prisma/client';
import { VIDEO_ECONOMY } from '../constants';
import { eventService } from './event-service';
import { transactionService } from './transaction-service';
import { walletService } from './wallet-service';
import { CreateSeriesInput, CreateVideoInput } from '../utils/validation';

export class VideoService {
  /**
   * PUBLIC FEED (DISCOVER)
   * Optimized for high loads. Filters by single Genre.
   */
  public async getPublicFeed(query: {
    cursor?: string;
    limit?: number;
    genre?: Genre;
    type?: 'hot' | 'new' | 'completed' | 'most_funded';
  }) {
    const limit = query.limit || 10;
    const { cursor, genre, type } = query;

    const where: Prisma.SeriesWhereInput = {
      videos: {
        some: { status: VideoStatus.PUBLISHED },
      },
    };

    if (genre) {
      where.genre = genre;
    }

    if (type === 'completed') {
      where.videos = {
        every: { isReleased: true },
        some: { status: VideoStatus.PUBLISHED },
      };
    }

    let orderBy: Prisma.SeriesOrderByWithRelationInput = { createdAt: 'desc' };
    if (type === 'hot' || type === 'most_funded') {
      orderBy = { totalEarnings: 'desc' };
    }

    const series = await prisma.series.findMany({
      take: limit,
      skip: cursor ? 1 : 0,
      cursor: cursor ? { id: cursor } : undefined,
      where,
      orderBy,
      include: {
        author: { select: { name: true, avatarUrl: true } },
        videos: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            title: true,
            status: true,
            isReleased: true,
            collectedFunds: true,
            votesRequired: true,
            createdAt: true,
          },
        },
      },
    });

    const items = series.map((s) => {
      const activeEpisode =
        s.videos.find(
          (v) => !v.isReleased && v.status === VideoStatus.PUBLISHED
        ) ||
        s.videos.find((v) => v.isReleased) ||
        s.videos[0];

      const releasedCount = s.videos.filter((v) => v.isReleased).length;

      return {
        id: s.id,
        title: s.title,
        description: s.description,
        coverUrl: s.coverUrl,
        genre: s.genre,
        totalEarnings: s.totalEarnings,
        author: {
          name: s.author.name || 'Anonymous',
          avatar: s.author.avatarUrl,
        },
        activeEpisode: activeEpisode
          ? {
              id: activeEpisode.id,
              title: activeEpisode.title,
              progress:
                activeEpisode.votesRequired > 0
                  ? Math.floor(
                      (activeEpisode.collectedFunds /
                        activeEpisode.votesRequired) *
                        100
                    )
                  : 0,
              status: activeEpisode.status,
            }
          : null,
        stats: {
          totalEpisodes: s.videos.length,
          releasedCount,
        },
      };
    });

    const nextCursor =
      series.length === limit ? series[series.length - 1].id : null;

    return { items, nextCursor };
  }

  /**
   * AUTHOR action: Creates a new series.
   */
  public async createSeries(authorId: number, data: CreateSeriesInput) {
    const series = await prisma.series.create({
      data: {
        title: data.title,
        description: data.description,
        coverUrl: data.coverUrl,
        genre: data.genre as Genre,
        totalEarnings: 0,
        authorId,
      },
    });

    // Reset decay timer on activity
    await prisma.user.update({
      where: { id: authorId },
      data: { lastActivityAt: new Date() },
    });

    eventService.emitToUser(authorId, 'SERIES_CREATED', {
      id: series.id,
      title: series.title,
      message: `Series "${series.title}" created successfully!`,
    });

    return series;
  }

  /**
   * ADMIN action: Finalizes moderation.
   */
  public async approveVideo(videoId: string) {
    const video = await prisma.video.findUnique({
      where: { id: videoId },
      select: { id: true, authorId: true, title: true },
    });

    if (!video) throw new Error('Video not found');

    const updatedVideo = await prisma.video.update({
      where: { id: videoId },
      data: {
        status: VideoStatus.PUBLISHED,
      },
    });

    // Mark activity for the author upon successful approval
    await prisma.user.update({
      where: { id: video.authorId },
      data: { lastActivityAt: new Date() },
    });

    eventService.emitToUser(video.authorId, 'VIDEO_APPROVED', {
      videoId: video.id,
      message: `Your video "${video.title}" is live! Slot for next episode is UNLOCKED.`,
    });

    eventService.broadcast('NEW_VIDEO_AVAILABLE', {
      videoId: video.id,
      title: video.title,
    });

    return updatedVideo;
  }

  /**
   * AUTHOR action: Creates episode.
   * PROTECTED against concurrent requests (Race Conditions).
   */
  public async createVideo(authorId: number, data: CreateVideoInput) {
    const fee = VIDEO_ECONOMY.CREATION_FEE || 500;

    // 1. Deduct funds via sequential queue
    await transactionService.execute(
      authorId,
      -fee,
      TransactionType.PLATFORM_FEE,
      { seriesId: data.seriesId } as any
    );

    // 2. Create video record with business logic checks
    const video = await prisma.$transaction(
      async (tx) => {
        const activeVideo = await tx.video.findFirst({
          where: {
            seriesId: data.seriesId,
            isReleased: false,
          },
        });

        if (activeVideo) {
          throw new Error(
            'Cannot create video: current episode is not released.'
          );
        }

        // Reset activity timer
        await tx.user.update({
          where: { id: authorId },
          data: { lastActivityAt: new Date() },
        });

        return await tx.video.create({
          data: {
            title: data.title,
            description: data.description,
            url: data.url,
            seriesId: data.seriesId,
            authorId,
            status: VideoStatus.DRAFT,
            votesRequired: VIDEO_ECONOMY.DEFAULT_VIDEO_THRESHOLD,
            collectedFunds: 0,
            isReleased: false,
          },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );

    // Ensure UI sees the new balance after creation fee
    await walletService.notifyBalanceUpdate(authorId);

    return video;
  }

  public async getSeriesById(id: string) {
    const series = await prisma.series.findUnique({
      where: { id },
      include: {
        videos: {
          orderBy: { createdAt: 'asc' },
          include: { _count: { select: { votes: true, reviews: true } } },
        },
        author: {
          select: { id: true, name: true, avatarUrl: true, reputation: true },
        },
      },
    });
    if (!series) throw new Error('Series not found');
    return series;
  }

  public async getSeriesByAuthor(authorId: number) {
    return await prisma.series.findMany({
      where: { authorId },
      orderBy: { createdAt: 'desc' },
      include: {
        videos: { orderBy: { createdAt: 'asc' } },
      },
    });
  }

  public async updateVideoStatus(videoId: string, status: VideoStatus) {
    return await prisma.video.update({
      where: { id: videoId },
      data: { status },
    });
  }
}

export const videoService = new VideoService();
