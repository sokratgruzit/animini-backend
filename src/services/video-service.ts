import { prisma } from '../client';
import {
  VideoStatus,
  TransactionType,
  Prisma,
  Genre, // Added Genre Enum
} from '@prisma/client';
import { VIDEO_ECONOMY } from '../constants';
import { eventService } from './event-service';
import { transactionService } from './transaction-service';
import { CreateSeriesInput, CreateVideoInput } from '../utils/validation';

export class VideoService {
  /**
   * PUBLIC FEED (DISCOVER)
   * Optimized for high loads. Now filters by single Genre instead of Tags.
   */
  public async getPublicFeed(query: {
    cursor?: string;
    limit?: number;
    genre?: Genre; // Replaced tags with genre
    type?: 'hot' | 'new' | 'completed' | 'most_funded';
  }) {
    const limit = query.limit || 10;
    const { cursor, genre, type } = query;

    // 1. Build dynamic filters
    const where: Prisma.SeriesWhereInput = {
      videos: {
        some: { status: VideoStatus.PUBLISHED },
      },
    };

    // Filter by Genre if provided
    if (genre) {
      where.genre = genre;
    }

    // 2. Performance Tuning for Completed filter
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

    // 3. Optimized DB Fetch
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

    // 4. Transformation Snapshot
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
        genre: s.genre, // Replaced tags with genre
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

    // 1. Deduct funds via sequential queue first
    await transactionService.execute(
      authorId,
      -fee,
      TransactionType.PLATFORM_FEE,
      { seriesId: data.seriesId } as any // Audit trail
    );

    // 2. Create video record with business logic checks
    const video = await prisma.$transaction(
      async (tx) => {
        // Double check: prevent simultaneous creation in the same series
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

        // Create the video episode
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
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      }
    );

    // 3. Cleanup and notifications
    // Balance notification is already handled inside transactionService.execute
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
        author: { select: { id: true, name: true, avatarUrl: true } },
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
