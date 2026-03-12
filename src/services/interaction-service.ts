import { prisma } from '../client';
import { ReviewType, TransactionType, TransactionStatus } from '@prisma/client';
import {
  BadgeEconomyConfig,
  ReputationEconomyConfig,
  VideoEconomyConfig,
} from '../types/config';
import { transactionService } from './transaction-service';
import { eventService } from './event-service';
import { reputationService } from './reputation-service';
import { badgeService } from './badge-service';
import { adminService } from './admin-service';

export class InteractionService {
  public async getReviewsByVideoId(videoId: string) {
    return await prisma.review.findMany({
      where: { videoId },
      include: {
        critic: {
          select: {
            name: true,
            avatarUrl: true,
            reputation: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  public async createReview(
    criticId: number,
    videoId: string,
    content: string,
    type: ReviewType
  ) {
    const config = await adminService.getGlobalConfig();
    const videoEconomy = config.videoEconomy as unknown as VideoEconomyConfig;
    const fee = videoEconomy.REVIEW_CREATION_FEE;

    await transactionService.execute(
      criticId,
      -fee,
      TransactionType.PLATFORM_FEE,
      { videoId }
    );

    const review = await prisma.review.create({
      data: {
        criticId,
        videoId,
        content,
        type,
        votesRequired: videoEconomy.REVIEW_VOTES_TO_EXECUTE,
      },
      include: { critic: { select: { name: true } } },
    });

    const otherReviewExists = await prisma.review.findFirst({
      where: { NOT: { id: review.id } },
      select: { id: true },
    });

    if (!otherReviewExists) {
      await badgeService.assignGenesisBadge(criticId, 'CRITIC_ZERO_GENESIS');
    }

    eventService.broadcast('NEW_REVIEW_POSTED', {
      reviewId: review.id,
      videoId: review.videoId,
      criticName: review.critic.name,
      type: review.type,
    });

    return review;
  }

  public async processReviewVote(
    userId: number,
    reviewId: string,
    isCancel: boolean = false
  ) {
    const config = await adminService.getGlobalConfig();
    const videoEconomy = config.videoEconomy as unknown as VideoEconomyConfig;
    const badgeEconomy = config.badgeEconomy as unknown as BadgeEconomyConfig;
    const reputationEconomy =
      config.reputationEconomy as unknown as ReputationEconomyConfig;

    const voter = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        badges: {
          include: { badge: { select: { key: true } } },
        },
      },
    });

    if (!voter) throw new Error('User not found');

    let totalVotePowerMultiplier = 1.0;
    const badgeKeys = voter.badges.map((ub) => ub.badge.key);

    if (isCancel) {
      if (badgeKeys.includes('ADVOCATE_GOLD'))
        totalVotePowerMultiplier +=
          (badgeEconomy.ADVOCATE.GOLD.votePower ?? 1.0) - 1;
      else if (badgeKeys.includes('ADVOCATE_SILVER'))
        totalVotePowerMultiplier +=
          (badgeEconomy.ADVOCATE.SILVER.votePower ?? 1.0) - 1;
      else if (badgeKeys.includes('ADVOCATE_BRONZE'))
        totalVotePowerMultiplier +=
          (badgeEconomy.ADVOCATE.BRONZE.votePower ?? 1.0) - 1;
    } else {
      if (badgeKeys.includes('INQUISITOR_GOLD'))
        totalVotePowerMultiplier +=
          (badgeEconomy.INQUISITOR.GOLD.votePower ?? 1.0) - 1;
      else if (badgeKeys.includes('INQUISITOR_SILVER'))
        totalVotePowerMultiplier +=
          (badgeEconomy.INQUISITOR.SILVER.votePower ?? 1.0) - 1;
      else if (badgeKeys.includes('INQUISITOR_BRONZE'))
        totalVotePowerMultiplier +=
          (badgeEconomy.INQUISITOR.BRONZE.votePower ?? 1.0) - 1;
    }

    if (badgeKeys.includes('FOUNDER_VOTE_GENESIS')) {
      totalVotePowerMultiplier +=
        (badgeEconomy.FOUNDER_VOTE.GENESIS.votePower ?? 1.0) - 1;
    }
    if (badgeKeys.includes('CRITIC_ZERO_GENESIS')) {
      totalVotePowerMultiplier +=
        (badgeEconomy.CRITIC_ZERO.GENESIS.votePower ?? 1.0) - 1;
    }

    const votePower = 100 * totalVotePowerMultiplier;

    await transactionService.execute(userId, -1, TransactionType.VOTE_PAYMENT, {
      reviewId,
    });

    const result = await prisma.$transaction(async (tx) => {
      await badgeService.incrementStats(
        userId,
        {
          cancelVotes: !isCancel ? 1 : 0,
          currentVotes: isCancel ? 1 : 0,
        },
        tx
      );

      const review = await tx.review.findUnique({
        where: { id: reviewId },
        include: { critic: true, video: true },
      });

      if (!review) throw new Error('Review not found');
      if (review.isExecuted) throw new Error('Review already executed');

      if (review.criticId === userId) {
        throw new Error('You cannot vote for your own review.');
      }

      const otherVoteExists = await tx.vote.findFirst({
        select: { id: true },
      });

      if (!otherVoteExists && !badgeKeys.includes('FOUNDER_VOTE_GENESIS')) {
        await badgeService.assignGenesisBadge(
          userId,
          'FOUNDER_VOTE_GENESIS',
          tx
        );
      }

      await tx.vote.create({
        data: { userId, reviewId, amount: 1, isCancel },
      });

      if (isCancel) {
        const updatedReview = await tx.review.update({
          where: { id: reviewId },
          data: { cancelVotes: { increment: votePower } },
        });

        if (updatedReview.cancelVotes >= videoEconomy.REVIEW_VOTES_TO_CANCEL) {
          await reputationService.applyPenalty(
            review.criticId,
            reputationEconomy.CRITIC.CANCELLATION_PENALTY,
            'Review canceled by community',
            { videoId: review.videoId, reviewId: review.id },
            tx
          );

          await badgeService.incrementStats(
            review.video.authorId,
            { defendedReviews: 1 },
            tx
          );

          await badgeService.incrementStats(
            userId,
            { confirmedCensorships: 1 },
            tx
          );

          await tx.review.delete({ where: { id: reviewId } });
          return { deleted: true, videoId: review.videoId };
        }
        return updatedReview;
      } else {
        const updatedReview = await tx.review.update({
          where: { id: reviewId },
          data: { currentVotes: { increment: votePower } },
        });

        if (updatedReview.currentVotes >= updatedReview.votesRequired) {
          if (review.type === ReviewType.POSITIVE) {
            await badgeService.incrementStats(
              userId,
              { successfulPatronages: 1 },
              tx
            );
          }

          const impactAmount = await this.applyReviewImpact(reviewId, tx);
          const finalReview = await tx.review.update({
            where: { id: reviewId },
            data: { isExecuted: true, impactAmount },
          });
          return { ...finalReview, impact: impactAmount };
        }
        return updatedReview;
      }
    });

    if (result && 'deleted' in result) {
      eventService.broadcast('REVIEW_CANCELED', {
        reviewId,
        videoId: result.videoId,
      });
    } else if (result) {
      eventService.broadcast('REVIEW_VOTE_UPDATED', {
        reviewId: result.id,
        videoId: result.videoId,
        currentVotes: result.currentVotes,
        cancelVotes: result.cancelVotes,
        isExecuted: result.isExecuted,
      });
    }

    return result;
  }

  private async applyReviewImpact(reviewId: string, tx: any): Promise<number> {
    const config = await adminService.getGlobalConfig();
    const videoEconomy = config.videoEconomy as unknown as VideoEconomyConfig;
    const badgeEconomy = config.badgeEconomy as unknown as BadgeEconomyConfig;
    const reputationEconomy =
      config.reputationEconomy as unknown as ReputationEconomyConfig;

    const review = await tx.review.findUnique({
      where: { id: reviewId },
      include: {
        critic: true,
        video: {
          include: {
            author: {
              include: {
                badges: { include: { badge: { select: { key: true } } } },
              },
            },
          },
        },
      },
    });

    const author = review.video.author;
    const critic = review.critic;
    const authorBadgeKeys = author.badges.map((ub: any) => ub.badge.key);

    let repMultiplier = 1;
    if (authorBadgeKeys.includes('SHOWRUNNER_GOLD'))
      repMultiplier = badgeEconomy.SHOWRUNNER.GOLD.repMultiplier ?? 1;
    else if (authorBadgeKeys.includes('SHOWRUNNER_SILVER'))
      repMultiplier = badgeEconomy.SHOWRUNNER.SILVER.repMultiplier ?? 1;
    else if (authorBadgeKeys.includes('SHOWRUNNER_BRONZE'))
      repMultiplier = badgeEconomy.SHOWRUNNER.BRONZE.repMultiplier ?? 1;

    if (review.type === ReviewType.NEGATIVE) {
      const rawAttackPower =
        videoEconomy.WAR_MECHANICS.BASE_ATTACK_PERCENT +
        critic.reputation * videoEconomy.WAR_MECHANICS.CRITIC_REP_IMPACT;

      const resistance =
        author.reputation * videoEconomy.WAR_MECHANICS.AUTHOR_REP_RESISTANCE;

      // --- UPDATED DEFENSE CALCULATION (SUMMING BONUSES) ---
      let defenseBonus = 0;

      // 1. Classic LEGEND Tiers
      if (authorBadgeKeys.includes('LEGEND_GOLD'))
        defenseBonus += badgeEconomy.LEGEND.GOLD.resistanceBonus ?? 0;
      else if (authorBadgeKeys.includes('LEGEND_SILVER'))
        defenseBonus += badgeEconomy.LEGEND.SILVER.resistanceBonus ?? 0;
      else if (authorBadgeKeys.includes('LEGEND_BRONZE'))
        defenseBonus += badgeEconomy.LEGEND.BRONZE.resistanceBonus ?? 0;

      // 2. Genesis ARCHITECT Bonus
      if (authorBadgeKeys.includes('ARCHITECT_GENESIS')) {
        defenseBonus += badgeEconomy.ARCHITECT.GENESIS.resistanceBonus ?? 0;
      }
      // -----------------------------------------------------

      let finalPercent = rawAttackPower - resistance - defenseBonus;

      if (finalPercent < 0.01) finalPercent = 0.01;
      if (finalPercent > videoEconomy.WAR_MECHANICS.MAX_ATTACK_PERCENT) {
        finalPercent = videoEconomy.WAR_MECHANICS.MAX_ATTACK_PERCENT;
      }

      const impactAmount = Math.floor(
        review.video.collectedFunds * finalPercent
      );

      const updatedVideo = await tx.video.update({
        where: { id: review.videoId },
        data: { collectedFunds: { decrement: impactAmount } },
      });

      const criticReward = Math.floor(
        impactAmount * videoEconomy.WAR_MECHANICS.STOLEN_FUNDS_CRITIC_SHARE
      );

      await tx.user.update({
        where: { id: critic.id },
        data: { balance: { increment: criticReward } },
      });

      await reputationService.addReputation(
        critic.id,
        reputationEconomy.CRITIC.EXECUTION_SUCCESS_GAIN,
        'Successful attack execution',
        { videoId: review.videoId, reviewId: review.id },
        tx
      );

      await reputationService.applyPenalty(
        author.id,
        reputationEconomy.AUTHOR.NEGATIVE_REVIEW_PENALTY,
        'Negative protocol impact',
        { videoId: review.videoId, reviewId: review.id },
        tx
      );

      await tx.transaction.create({
        data: {
          userId: critic.id,
          amount: criticReward,
          type: TransactionType.CRITIC_REWARD,
          status: TransactionStatus.COMPLETED,
          videoId: review.videoId,
          reviewId: review.id,
        },
      });

      eventService.broadcast('VIDEO_FUNDS_STOLEN', {
        videoId: review.videoId,
        impactAmount,
        newTotal: updatedVideo.collectedFunds,
        criticName: critic.name,
      });

      return impactAmount;
    } else {
      const reward = Math.floor(
        reputationEconomy.AUTHOR.POSITIVE_REVIEW_REWARD * repMultiplier
      );

      await reputationService.addReputation(
        author.id,
        reward,
        'Positive protocol boost',
        { videoId: review.videoId, reviewId: review.id },
        tx
      );

      await reputationService.addReputation(
        critic.id,
        reputationEconomy.CRITIC.EXECUTION_SUCCESS_GAIN,
        'Support protocol execution',
        { videoId: review.videoId, reviewId: review.id },
        tx
      );

      eventService.broadcast('AUTHOR_REPUTATION_BOOSTED', {
        videoId: review.videoId,
        authorId: author.id,
        reward: reward,
      });

      return 0;
    }
  }

  public async getReviewById(reviewId: string) {
    return await prisma.review.findUnique({
      where: { id: reviewId },
    });
  }
}

export const interactionService = new InteractionService();
