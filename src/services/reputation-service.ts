import { prisma } from '../client';
import { Prisma } from '@prisma/client';
import { REPUTATION_ECONOMY } from '../constants';
import { eventService } from './event-service';

export class ReputationService {
  /**
   * Internal formula for Soft Cap (diminishing returns).
   * result = gain / (1 + currentReputation * modifier)
   */
  private calculateWeightedGain(currentRep: number, rawGain: number): number {
    const modifier = REPUTATION_ECONOMY.SOFT_CAP_MODIFIER;
    return rawGain / (1 + currentRep * modifier);
  }

  /**
   * Fetch reputation history for a specific user with Pagination.
   */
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

  /**
   * Main method to update user reputation with audit log.
   * Supports external transaction client to prevent deadlocks.
   */
  public async addReputation(
    userId: number,
    rawAmount: number,
    reason: string,
    context: { videoId?: string; reviewId?: string } = {},
    txClient?: Prisma.TransactionClient // Added support for external transaction
  ) {
    const atomicWork = async (tx: Prisma.TransactionClient) => {
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { id: true, reputation: true },
      });

      if (!user) throw new Error('User not found for reputation update');

      eventService.emitToUser(userId, 'REPUTATION_SUCCESS', {
        message: `Reputation emitted.`,
      });

      const weightedAmount = this.calculateWeightedGain(
        user.reputation,
        rawAmount
      );

      // 1. Update user reputation and activity
      const updatedUser = await tx.user.update({
        where: { id: userId },
        data: {
          reputation: { increment: weightedAmount },
          lastActivityAt: new Date(),
        },
      });

      // 2. Create audit trail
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

    // Use provided transaction or start a new one
    if (txClient) {
      return await atomicWork(txClient);
    }

    return await prisma.$transaction(atomicWork);
  }

  /**
   * Applies reputation penalties.
   * Supports external transaction client.
   */
  public async applyPenalty(
    userId: number,
    amount: number,
    reason: string,
    context: { videoId?: string; reviewId?: string } = {},
    txClient?: Prisma.TransactionClient // Added support for external transaction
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
