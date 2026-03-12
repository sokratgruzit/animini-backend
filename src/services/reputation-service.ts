import { prisma } from '../client';
import { Prisma } from '@prisma/client';
import { REPUTATION_ECONOMY } from '../constants';
import { eventService } from './event-service';
import { adminService } from './admin-service';
import { BadgeEconomyConfig } from '../types/config';

export class ReputationService {
  private calculateWeightedGain(currentRep: number, rawGain: number): number {
    const modifier = REPUTATION_ECONOMY.SOFT_CAP_MODIFIER;
    return rawGain / (1 + currentRep * modifier);
  }

  public async getUserLogs(
    userId: number,
    page: number = 1,
    limit: number = 20
  ) {
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      prisma.reputationLog.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.reputationLog.count({
        where: { userId },
      }),
    ]);

    return {
      items,
      total,
      page,
      totalPages: Math.ceil(total / limit),
    };
  }

  public async addReputation(
    userId: number,
    rawAmount: number,
    reason: string,
    context: { videoId?: string; reviewId?: string } = {},
    txClient?: Prisma.TransactionClient
  ) {
    const atomicWork = async (tx: Prisma.TransactionClient) => {
      const config = await adminService.getGlobalConfig();
      const badgeEconomy = config.badgeEconomy as unknown as BadgeEconomyConfig;

      const user = await tx.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          reputation: true,
          badges: { include: { badge: { select: { key: true } } } },
        },
      });

      if (!user) throw new Error('User not found for reputation update');

      const badgeKeys = user.badges.map((ub) => ub.badge.key);
      let totalMultiplier = 1.0;

      if (badgeKeys.includes('SHOWRUNNER_GOLD')) {
        totalMultiplier +=
          (badgeEconomy.SHOWRUNNER.GOLD.repMultiplier ?? 1.0) - 1;
      } else if (badgeKeys.includes('SHOWRUNNER_SILVER')) {
        totalMultiplier +=
          (badgeEconomy.SHOWRUNNER.SILVER.repMultiplier ?? 1.0) - 1;
      } else if (badgeKeys.includes('SHOWRUNNER_BRONZE')) {
        totalMultiplier +=
          (badgeEconomy.SHOWRUNNER.BRONZE.repMultiplier ?? 1.0) - 1;
      }

      if (badgeKeys.includes('PATRON_GOLD')) {
        totalMultiplier += (badgeEconomy.PATRON.GOLD.repMultiplier ?? 1.0) - 1;
      } else if (badgeKeys.includes('PATRON_SILVER')) {
        totalMultiplier +=
          (badgeEconomy.PATRON.SILVER.repMultiplier ?? 1.0) - 1;
      } else if (badgeKeys.includes('PATRON_BRONZE')) {
        totalMultiplier +=
          (badgeEconomy.PATRON.BRONZE.repMultiplier ?? 1.0) - 1;
      }

      if (badgeKeys.includes('PIONEER_GENESIS')) {
        totalMultiplier +=
          (badgeEconomy.PIONEER.GENESIS.repMultiplier ?? 1.0) - 1;
      }

      const finalRawAmount = rawAmount * totalMultiplier;

      eventService.emitToUser(userId, 'REPUTATION_SUCCESS', {
        message: `Reputation emitted.`,
      });

      const weightedAmount = this.calculateWeightedGain(
        user.reputation,
        finalRawAmount
      );

      const updatedUser = await tx.user.update({
        where: { id: userId },
        data: {
          reputation: { increment: weightedAmount },
          lastActivityAt: new Date(),
        },
      });

      await tx.reputationLog.create({
        data: {
          userId,
          amount: weightedAmount,
          reason,
          videoId: context.videoId,
          reviewId: context.reviewId,
        },
      });

      return updatedUser;
    };

    if (txClient) {
      return await atomicWork(txClient);
    }

    return await prisma.$transaction(atomicWork);
  }

  public async applyPenalty(
    userId: number,
    amount: number,
    reason: string,
    context: { videoId?: string; reviewId?: string } = {},
    txClient?: Prisma.TransactionClient
  ) {
    const atomicWork = async (tx: Prisma.TransactionClient) => {
      eventService.emitToUser(userId, 'REPUTATION_DECAY', {
        message: `Reputation lost.`,
      });

      const updatedUser = await tx.user.update({
        where: { id: userId },
        data: {
          reputation: { decrement: amount },
          lastActivityAt: new Date(),
        },
      });

      await tx.reputationLog.create({
        data: {
          userId,
          amount: -amount,
          reason,
          videoId: context.videoId,
          reviewId: context.reviewId,
        },
      });

      return updatedUser;
    };

    if (txClient) {
      return await atomicWork(txClient);
    }

    return await prisma.$transaction(atomicWork);
  }
}

export const reputationService = new ReputationService();
