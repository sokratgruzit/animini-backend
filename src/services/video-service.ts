import { prisma } from '../client';
import { VideoStatus, TransactionType, Prisma, Genre } from '@prisma/client';
import { VideoEconomyConfig } from '../types/config';
import { adminService } from './admin-service';
import { eventService } from './event-service';
import { transactionService } from './transaction-service';
import { walletService } from './wallet-service';
import { moderationQueue } from '../workers/queue';
import { CreateSeriesInput, CreateVideoInput } from '../utils/validation';

export class VideoService {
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
      where.isCompleted = true;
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
        author: { select: { name: true, avatarUrl: true, id: true } },
        videos: {
          orderBy: { episodeNumber: 'asc' },
          select: {
            id: true,
            title: true,
            url: true,
            status: true,
            isReleased: true,
            collectedFunds: true,
            votesRequired: true,
            createdAt: true,
            episodeNumber: true,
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
        isCompleted: s.isCompleted,
        expectedEpisodes: s.expectedEpisodes,
        totalEarnings: s.totalEarnings,
        author: {
          id: s.author.id,
          name: s.author.name || 'Anonymous',
          avatar: s.author.avatarUrl,
        },
        activeEpisode: activeEpisode
          ? {
              id: activeEpisode.id,
              title: activeEpisode.title,
              url: activeEpisode.url,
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
          totalEpisodes: s.expectedEpisodes,
          releasedCount,
        },
      };
    });

    const nextCursor =
      series.length === limit ? series[series.length - 1].id : null;

    return { items, nextCursor };
  }

  public async createSeries(authorId: number, data: CreateSeriesInput) {
    const config = await prisma.systemConfig.findUnique({
      where: { id: 'GLOBAL_PROTOCOL' },
    });

    if (config && data.expectedEpisodes > config.maxEpisodes) {
      throw new Error(
        `Protocol limit exceeded: max ${config.maxEpisodes} episodes allowed.`
      );
    }

    const series = await prisma.series.create({
      data: {
        title: data.title,
        description: data.description,
        coverUrl: data.coverUrl,
        genre: data.genre as Genre,
        expectedEpisodes: data.expectedEpisodes,
        isCompleted: false,
        totalEarnings: 0,
        authorId,
      },
    });

    await prisma.user.update({
      where: { id: authorId },
      data: { lastActivityAt: new Date() },
    });

    eventService.emitToUser(authorId, 'SERIES_CREATED', {
      id: series.id,
      title: series.title,
      message: `Series "${series.title}" created with ${data.expectedEpisodes} episodes plan.`,
    });

    return series;
  }

  public async createVideo(authorId: number, data: CreateVideoInput) {
    const config = await adminService.getGlobalConfig();
    const videoEconomy = config.videoEconomy as unknown as VideoEconomyConfig;
    const selectedTier =
      videoEconomy.TIERS[data.tierIndex] || videoEconomy.TIERS[0];
    const fee = selectedTier.fee;
    const threshold = selectedTier.threshold;

    await transactionService.execute(
      authorId,
      -fee,
      TransactionType.PLATFORM_FEE,
      { seriesId: data.seriesId } as any
    );

    const video = await prisma.$transaction(
      async (tx) => {
        const series = await tx.series.findUnique({
          where: { id: data.seriesId },
          include: { _count: { select: { videos: true } } },
        });

        const config = await prisma.systemConfig.findUnique({
          where: { id: 'GLOBAL_PROTOCOL' },
        });

        if (series && config && series.expectedEpisodes > config.maxEpisodes) {
          throw new Error(
            `Protocol limit exceeded: max ${config.maxEpisodes} episodes allowed.`
          );
        }

        if (!series) throw new Error('Series not found');
        if (series.isCompleted) throw new Error('Series is already completed');
        if (series._count.videos >= series.expectedEpisodes) {
          throw new Error('Episode limit reached for this series contract');
        }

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

        await tx.user.update({
          where: { id: authorId },
          data: { lastActivityAt: new Date() },
        });

        return await tx.video.create({
          data: {
            title: data.title,
            description: data.description,
            url: data.url,
            episodeNumber: data.episodeNumber,
            seriesId: data.seriesId,
            authorId,
            status: VideoStatus.DRAFT,
            votesRequired: threshold,
            collectedFunds: 0,
            isReleased: false,
          },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );

    try {
      await moderationQueue.add('moderate', {
        videoId: video.id,
        fileKey: video.url,
        userId: authorId,
      });
    } catch (err: any) {
      console.error('[VideoService] Queue Error:', err.message);
    }

    await walletService.notifyBalanceUpdate(authorId);

    return video;
  }

  public async getSeriesById(id: string) {
    const series = await prisma.series.findUnique({
      where: { id },
      include: {
        videos: {
          orderBy: { episodeNumber: 'asc' },
          select: {
            id: true,
            title: true,
            url: true,
            status: true,
            isReleased: true,
            collectedFunds: true,
            votesRequired: true,
            createdAt: true,
            episodeNumber: true,
            _count: { select: { votes: true, reviews: true } },
          },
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
        videos: {
          orderBy: { episodeNumber: 'asc' },
          select: {
            id: true,
            title: true,
            url: true,
            status: true,
            isReleased: true,
            episodeNumber: true,
            createdAt: true,
          },
        },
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
