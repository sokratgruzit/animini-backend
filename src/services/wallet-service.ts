import { prisma } from '../client';
import {
  Prisma,
  TransactionType,
  TransactionStatus,
  VideoStatus,
} from '@prisma/client';
import { transactionService } from './transaction-service';
import { reputationService } from './reputation-service';
import { calculateFiatAmount } from '../utils';
import { eventService } from './event-service';
import { badgeService } from './badge-service';
import {
  PAYMENT_CURRENCY,
  VIDEO_ECONOMY,
  REPUTATION_ECONOMY,
  BADGE_ECONOMY,
} from '../constants';

export class WalletService {
  public async notifyBalanceUpdate(userId: number) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { balance: true, reputation: true },
    });

    if (user) {
      eventService.emitToUser(userId, 'BALANCE_UPDATED', {
        balance: user.balance,
        reputation: user.reputation,
      });
    }
  }

  public async getUserBalance(userId: number) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { balance: true, reputation: true },
    });

    if (!user) throw new Error('User not found');

    return { balance: user.balance, reputation: user.reputation };
  }

  public async addFunds(userId: number, amount: number) {
    await transactionService.execute(userId, amount, TransactionType.DEPOSIT);
    eventService.emitToUser(userId, 'TRANSACTION_SUCCESS', {
      message: `Successfully deposited ${amount} coins.`,
    });
    return await this.getUserBalance(userId);
  }

  public async getTransactions(userId: number, page: number, limit: number) {
    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      prisma.transaction.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.transaction.count({ where: { userId } }),
    ]);
    return { items, total };
  }

  public async deductFunds(
    userId: number,
    amount: number,
    type: TransactionType
  ) {
    await transactionService.execute(userId, -amount, type);
    return await this.getUserBalance(userId);
  }

  public async createDepositOrder(userId: number, amount: number) {
    const fiatValue = calculateFiatAmount(amount);
    const transaction = await prisma.transaction.create({
      data: {
        userId,
        amount,
        type: TransactionType.DEPOSIT,
        status: TransactionStatus.PENDING,
      },
    });
    const paymentData = {
      amount: { value: fiatValue.toFixed(2), currency: PAYMENT_CURRENCY },
      confirmation: {
        type: 'redirect',
        return_url: `${process.env.BASE_URL}/wallet`,
      },
      capture: true,
      description: `Refill balance: ${amount} coins`,
      metadata: { transactionId: transaction.id, userId: userId.toString() },
    };
    return { paymentData, transactionId: transaction.id };
  }

  public async updateExternalId(transactionId: string, externalId: string) {
    return await prisma.transaction.update({
      where: { id: transactionId },
      data: { externalId },
    });
  }

  public async completeDeposit(transactionId: string) {
    const transaction = await prisma.transaction.findUnique({
      where: { id: transactionId },
      include: {
        user: {
          include: {
            badges: { include: { badge: { select: { key: true } } } },
          },
        },
      },
    });

    if (!transaction || transaction.status !== TransactionStatus.PENDING)
      return null;

    // --- PRODUCER BONUS CALCULATION ---
    let finalAmount = transaction.amount;
    const userBadgeKeys = transaction.user.badges.map((ub) => ub.badge.key);

    if (userBadgeKeys.includes('PRODUCER_GOLD')) {
      finalAmount += Math.floor(
        transaction.amount * BADGE_ECONOMY.PRODUCER.GOLD.depositBonus
      );
    } else if (userBadgeKeys.includes('PRODUCER_SILVER')) {
      finalAmount += Math.floor(
        transaction.amount * BADGE_ECONOMY.PRODUCER.SILVER.depositBonus
      );
    } else if (userBadgeKeys.includes('PRODUCER_BRONZE')) {
      finalAmount += Math.floor(
        transaction.amount * BADGE_ECONOMY.PRODUCER.BRONZE.depositBonus
      );
    }
    // ----------------------------------

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: transaction.userId },
        data: {
          balance: { increment: finalAmount },
          lastActivityAt: new Date(),
        },
      });

      await tx.transaction.update({
        where: { id: transactionId },
        data: {
          status: TransactionStatus.COMPLETED,
          amount: finalAmount, // Sync record with actual credited amount
        },
      });
    });

    const bonus = finalAmount - transaction.amount;
    eventService.emitToUser(transaction.userId, 'TRANSACTION_SUCCESS', {
      message:
        bonus > 0
          ? `Payment processed! Bonus included: +${bonus} coins.`
          : 'Your payment was processed successfully!',
    });

    return await this.getUserBalance(transaction.userId);
  }

  public async getTransactionById(transactionId: string) {
    return await prisma.transaction.findUnique({
      where: { id: transactionId },
    });
  }

  public async syncTransactionStatus(
    transactionId: string
  ): Promise<TransactionStatus> {
    const transaction = await this.getTransactionById(transactionId);
    if (!transaction || transaction.status !== TransactionStatus.PENDING) {
      return transaction?.status || TransactionStatus.FAILED;
    }
    if (!transaction.externalId) return TransactionStatus.PENDING;

    const response = await fetch(
      `https://api.yookassa.ru{transaction.externalId}`,
      {
        headers: {
          Authorization:
            'Basic ' +
            Buffer.from(
              `${process.env.YCASSA_SHOP_ID}:${process.env.YCASSA_SECRET_KEY}`
            ).toString('base64'),
        },
      }
    );

    const data: any = await response.json();
    if (data.status === 'succeeded') {
      await this.completeDeposit(transactionId);
      return TransactionStatus.COMPLETED;
    }
    if (data.status === 'canceled') {
      await prisma.transaction.update({
        where: { id: transactionId },
        data: { status: TransactionStatus.FAILED },
      });
      eventService.emitToUser(transaction.userId, 'TRANSACTION_FAILED', {
        message: 'Payment was canceled.',
      });
      return TransactionStatus.FAILED;
    }
    return TransactionStatus.PENDING;
  }

  public async getStalePendingTransactions(limit: number = 50) {
    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    return prisma.transaction.findMany({
      where: {
        status: TransactionStatus.PENDING,
        createdAt: { lt: tenMinutesAgo, gt: oneDayAgo },
        externalId: { not: null },
      },
      select: { id: true },
      take: limit,
    });
  }

  public async cancelAbandonedTransactions() {
    const oneHourAgo = new Date(Date.now() - 30 * 60 * 1000);
    return await prisma.transaction.updateMany({
      where: {
        status: TransactionStatus.PENDING,
        externalId: null,
        createdAt: { lt: oneHourAgo },
      },
      data: { status: TransactionStatus.FAILED },
    });
  }

  public async processVideoVote(
    userId: number,
    videoId: string,
    amount: number
  ) {
    const updatedVideoResult = await prisma.$transaction(
      async (tx) => {
        await transactionService.execute(
          userId,
          -amount,
          TransactionType.VOTE_PAYMENT,
          { videoId },
          tx
        );

        await badgeService.incrementStats(
          userId,
          { votesRequired: amount },
          tx
        );

        const video = await tx.video.findUnique({
          where: { id: videoId },
          include: { series: true },
        });

        if (video)
          await badgeService.incrementStats(
            video.authorId,
            { totalFunding: amount },
            tx
          );

        if (
          !video ||
          video.status !== VideoStatus.PUBLISHED ||
          video.isReleased
        ) {
          throw new Error('Video is not available for voting');
        }

        await tx.vote.create({ data: { userId, videoId, amount } });

        const updatedVideo = await tx.video.update({
          where: { id: videoId },
          data: { collectedFunds: { increment: amount } },
        });

        await tx.series.update({
          where: { id: video.seriesId },
          data: { totalEarnings: { increment: amount } },
        });

        const oldMilestones = Math.floor(
          video.collectedFunds /
            REPUTATION_ECONOMY.AUTHOR.FUNDING_MILESTONE_STEP
        );
        const newMilestones = Math.floor(
          updatedVideo.collectedFunds /
            REPUTATION_ECONOMY.AUTHOR.FUNDING_MILESTONE_STEP
        );

        if (newMilestones > oldMilestones) {
          await reputationService.addReputation(
            video.authorId,
            REPUTATION_ECONOMY.AUTHOR.FUNDING_MILESTONE_GAIN,
            `Funding Milestone reached: ${newMilestones * 100} coins`,
            { videoId: video.id },
            tx
          );
        }

        if (updatedVideo.collectedFunds >= updatedVideo.votesRequired) {
          await this.finalizeVideoPool(videoId, tx);
        }

        return updatedVideo;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );

    eventService.broadcast('VIDEO_PROGRESS_UPDATED', {
      videoId,
      seriesId: updatedVideoResult.seriesId,
      collectedFunds: updatedVideoResult.collectedFunds,
      votesRequired: updatedVideoResult.votesRequired,
    });

    return updatedVideoResult;
  }

  private async finalizeVideoPool(videoId: string, tx: any) {
    const video = await tx.video.findUnique({
      where: { id: videoId },
      include: {
        author: {
          include: {
            badges: {
              include: {
                badge: { select: { key: true } },
              },
            },
          },
        },
        series: {
          include: {
            _count: {
              select: {
                videos: { where: { isReleased: true } },
              },
            },
          },
        },
      },
    });

    if (!video) return;

    const authorBadgeKeys = video.author.badges.map((ub: any) => ub.badge.key);
    let feeDiscount = 0;

    if (authorBadgeKeys.includes('HITMAKER_GOLD')) {
      feeDiscount = BADGE_ECONOMY.HITMAKER.GOLD.platformFeeDiscount;
    } else if (authorBadgeKeys.includes('HITMAKER_SILVER')) {
      feeDiscount = BADGE_ECONOMY.HITMAKER.SILVER.platformFeeDiscount;
    } else if (authorBadgeKeys.includes('HITMAKER_BRONZE')) {
      feeDiscount = BADGE_ECONOMY.HITMAKER.BRONZE.platformFeeDiscount;
    }

    const authorShare = VIDEO_ECONOMY.BASE_SHARES.AUTHOR + feeDiscount;
    const authorAmount = Math.floor(video.collectedFunds * authorShare);

    await tx.user.update({
      where: { id: video.authorId },
      data: { balance: { increment: authorAmount } },
    });

    await tx.transaction.create({
      data: {
        userId: video.authorId,
        amount: authorAmount,
        type: TransactionType.AUTHOR_PAYOUT,
        status: TransactionStatus.COMPLETED,
        videoId: video.id,
      },
    });

    await tx.video.update({
      where: { id: videoId },
      data: { isReleased: true, status: VideoStatus.PUBLISHED },
    });

    const currentReleased = video.series._count.videos + 1;
    if (currentReleased >= video.series.expectedEpisodes) {
      await tx.series.update({
        where: { id: video.seriesId },
        data: { isCompleted: true },
      });
    }

    await this.notifyBalanceUpdate(video.authorId);

    await badgeService.incrementStats(
      video.authorId,
      { completedEpisodes: 1 },
      tx
    );

    eventService.emitToUser(video.authorId, 'AUTHOR_PAYOUT_RECEIVED', {
      amount: authorAmount,
      videoTitle: video.title,
    });

    eventService.broadcast('VIDEO_PUBLISHED', {
      videoId: video.id,
      title: video.title,
    });
  }
}

export const walletService = new WalletService();
