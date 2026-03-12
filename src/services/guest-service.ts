import { prisma } from '../client';
import { Genre, Prisma } from '@prisma/client';

export class GuestService {
  public async getShowcaseFeed(query: {
    cursor?: string;
    limit?: number;
    genre?: Genre;
    type?: 'recent' | 'binge' | 'cult';
  }) {
    const limit = query.limit || 12;
    const { cursor, genre, type = 'recent' } = query;

    const where: Prisma.SeriesWhereInput = {
      isCompleted: true,
    };

    if (genre) {
      where.genre = genre;
    }

    let orderBy: Prisma.SeriesOrderByWithRelationInput = { updatedAt: 'desc' };

    if (type === 'binge') {
      orderBy = { expectedEpisodes: 'desc' };
    } else if (type === 'cult') {
      orderBy = { totalEarnings: 'desc' };
    }

    const series = await prisma.series.findMany({
      take: limit,
      skip: cursor ? 1 : 0,
      cursor: cursor ? { id: cursor } : undefined,
      where,
      orderBy,
      include: {
        author: {
          select: { id: true, name: true, avatarUrl: true },
        },
        videos: {
          where: { isReleased: true },
          orderBy: { episodeNumber: 'asc' },
          select: {
            id: true,
            title: true,
            url: true,
            episodeNumber: true,
          },
        },
      },
    });

    const items = series.map((s) => ({
      id: s.id,
      title: s.title,
      description: s.description,
      coverUrl: s.coverUrl,
      genre: s.genre,
      author: {
        id: s.author.id,
        name: s.author.name || 'Anonymous',
        avatar: s.author.avatarUrl,
      },
      stats: {
        totalEpisodes: s.expectedEpisodes,
        releasedCount: s.videos.length,
      },
      episodes: s.videos,
    }));

    const nextCursor =
      series.length === limit ? series[series.length - 1].id : null;

    return { items, nextCursor };
  }

  public async getCompletedSeriesDetails(seriesId: string) {
    const series = await prisma.series.findFirst({
      where: {
        id: seriesId,
        isCompleted: true,
      },
      include: {
        author: {
          select: { id: true, name: true, avatarUrl: true, bio: true },
        },
        videos: {
          where: { isReleased: true },
          orderBy: { episodeNumber: 'asc' },
          select: {
            id: true,
            title: true,
            description: true,
            url: true,
            episodeNumber: true,
            createdAt: true,
            reviews: {
              select: {
                id: true,
                content: true,
                type: true,
                votesRequired: true,
                currentVotes: true,
                cancelVotes: true,
                isExecuted: true,
                impactAmount: true,
                createdAt: true,
                critic: {
                  select: {
                    id: true,
                    name: true,
                    avatarUrl: true,
                    bio: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    return series;
  }

  public async getFullSystemConfig() {
    const protocol = await prisma.systemConfig.findUnique({
      where: { id: 'GLOBAL_PROTOCOL' },
    });

    if (!protocol) {
      throw new Error('System configuration not found');
    }

    return {
      limits: {
        maxSeries: protocol.maxSeries,
        maxEpisodes: protocol.maxEpisodes,
        maxVideoSize: protocol.maxVideoSize,
      },
      videoEconomy: protocol.videoEconomy,
      reputationEconomy: protocol.reputationEconomy,
      badgeEconomy: protocol.badgeEconomy,
      updatedAt: protocol.updatedAt,
    };
  }
}

export const guestService = new GuestService();
