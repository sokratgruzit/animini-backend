import { Role } from '@prisma/client';
import { prisma } from '../client';

export interface ChartPoint {
  date: string;
  value: number;
}

export interface WalletPoint {
  date: string;
  income: number;
  expense: number;
}

export class AnalyticsService {
  /**
   * Main entry point for Dashboard data
   */
  public async getDashboardSnapshot(userId: number, roles: Role[]) {
    const days = 30;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    // Run heavy aggregations in parallel
    const tasks: Promise<any>[] = [
      this.getWalletSeries(userId, startDate),
      this.getTopUsersByRole('AUTHOR', 10),
      this.getTopUsersByRole('CRITIC', 10),
    ];

    if (roles.includes('AUTHOR') || roles.includes('CRITIC')) {
      tasks.push(this.getReputationSeries(userId, startDate));
    }

    if (roles.includes('AUTHOR')) {
      tasks.push(this.getAuthorProductionStats(userId));
    }

    const [wallet, topAuthors, topCritics, reputation, production] =
      await Promise.all(tasks);

    return {
      wallet: this.fillWalletGaps(wallet, days),
      reputation: reputation ? this.fillReputationGaps(reputation, days) : null,
      topAuthors,
      topCritics,
      production: production || null,
      generatedAt: new Date().toISOString(),
    };
  }

  /**
   * Fetches top users by specific role sorted by reputation descending
   */
  private async getTopUsersByRole(role: Role, limit: number) {
    return await prisma.user.findMany({
      where: {
        roles: {
          has: role,
        },
      },
      select: {
        id: true,
        name: true,
        avatarUrl: true,
        reputation: true,
      },
      orderBy: {
        reputation: 'desc',
      },
      take: limit,
    });
  }

  /**
   * SQL: Aggregates income and expenses by day.
   * Income: DEPOSIT, AUTHOR_PAYOUT, CRITIC_REWARD.
   * Expense: VOTE_PAYMENT, WITHDRAW, PLATFORM_FEE.
   */
  private async getWalletSeries(userId: number, since: Date): Promise<any[]> {
    return await prisma.$queryRaw`
      SELECT 
        date_trunc('day', "createdAt") as date,
        SUM(CASE WHEN "type" IN ('DEPOSIT', 'AUTHOR_PAYOUT', 'CRITIC_REWARD') THEN "amount" ELSE 0 END) as income,
        SUM(CASE WHEN "type" IN ('VOTE_PAYMENT', 'WITHDRAW', 'PLATFORM_FEE') THEN "amount" ELSE 0 END) as expense
      FROM "Transaction"
      WHERE "userId" = ${userId} 
        AND "status" = 'COMPLETED'
        AND "createdAt" >= ${since}
      GROUP BY 1
      ORDER BY 1 ASC
    `;
  }

  /**
   * SQL: Cumulative sum of reputation.
   * Uses Window Function for smooth growth chart.
   */
  private async getReputationSeries(
    userId: number,
    since: Date
  ): Promise<any[]> {
    return await prisma.$queryRaw`
      WITH daily_delta AS (
        SELECT 
          date_trunc('day', "createdAt") as date,
          SUM("amount") as delta
        FROM "ReputationLog"
        WHERE "userId" = ${userId} AND "createdAt" >= ${since}
        GROUP BY 1
      )
      SELECT 
        date,
        SUM(delta) OVER (ORDER BY date ASC) as value
      FROM daily_delta
    `;
  }

  /**
   * Simple stats for current production
   */
  private async getAuthorProductionStats(userId: number) {
    const videos = await prisma.video.findMany({
      where: { authorId: userId, isReleased: false },
      select: {
        id: true,
        title: true,
        collectedFunds: true,
        votesRequired: true,
      },
    });

    return videos.map((v) => ({
      id: v.id,
      title: v.title,
      progress: Math.round((v.collectedFunds / v.votesRequired) * 100),
    }));
  }

  /**
   * Fill empty days with zeros for UI consistency
   */
  private fillWalletGaps(data: any[], days: number): WalletPoint[] {
    const result: WalletPoint[] = [];
    for (let i = days; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];

      const found = data.find(
        (item) => new Date(item.date).toISOString().split('T')[0] === dateStr
      );

      result.push({
        date: dateStr,
        income: Number(found?.income || 0),
        expense: Number(found?.expense || 0),
      });
    }
    return result;
  }

  /**
   * Fill empty days for reputation (stays at previous level)
   */
  private fillReputationGaps(data: any[], days: number): ChartPoint[] {
    const result: ChartPoint[] = [];
    let lastValue = 0;

    for (let i = days; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];

      const found = data.find(
        (item) => new Date(item.date).toISOString().split('T')[0] === dateStr
      );

      if (found) lastValue = Number(found.value);

      result.push({
        date: dateStr,
        value: lastValue,
      });
    }
    return result;
  }
}

export const analyticsService = new AnalyticsService();
