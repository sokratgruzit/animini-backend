import { prisma } from '../client';
import { ReviewType, TransactionType, TransactionStatus } from '@prisma/client';
import { VIDEO_ECONOMY, REPUTATION_ECONOMY } from '../constants';
import { transactionService } from './transaction-service';
import { eventService } from './event-service';
import { reputationService } from './reputation-service';

export class InteractionService {
  /**
   * Fetch all reviews for a specific video including critic details
   */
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
    const fee = VIDEO_ECONOMY.REVIEW_CREATION_FEE;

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
        votesRequired: VIDEO_ECONOMY.REVIEW_VOTES_TO_EXECUTE,
      },
      include: { critic: { select: { name: true } } },
    });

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
    await transactionService.execute(userId, -1, TransactionType.VOTE_PAYMENT, {
      reviewId,
    });

    const result = await prisma.$transaction(async (tx) => {
      const review = await tx.review.findUnique({
        where: { id: reviewId },
        include: { critic: true, video: true },
      });

      if (!review) throw new Error('Review not found');
      if (review.isExecuted) throw new Error('Review already executed');

      if (review.criticId === userId) {
        throw new Error(
          'You cannot vote for your own review. Let the community decide.'
        );
      }

      await tx.vote.create({
        data: { userId, reviewId, amount: 1, isCancel },
      });

      if (isCancel) {
        const updatedReview = await tx.review.update({
          where: { id: reviewId },
          data: { cancelVotes: { increment: 1 } },
        });

        if (updatedReview.cancelVotes >= VIDEO_ECONOMY.REVIEW_VOTES_TO_CANCEL) {
          // FIXED: Passing 'tx' context to avoid deadlocks
          await reputationService.applyPenalty(
            review.criticId,
            REPUTATION_ECONOMY.CRITIC.CANCELLATION_PENALTY,
            'Review canceled by community',
            { videoId: review.videoId, reviewId: review.id },
            tx
          );

          await tx.review.delete({ where: { id: reviewId } });
          return { deleted: true, videoId: review.videoId };
        }
        return updatedReview;
      } else {
        const updatedReview = await tx.review.update({
          where: { id: reviewId },
          data: { currentVotes: { increment: 1 } },
        });

        if (updatedReview.currentVotes >= updatedReview.votesRequired) {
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
    const review = await tx.review.findUnique({
      where: { id: reviewId },
      include: {
        critic: true,
        video: { include: { author: true } },
      },
    });

    const author = review.video.author;
    const critic = review.critic;

    if (review.type === ReviewType.NEGATIVE) {
      const rawAttackPower =
        VIDEO_ECONOMY.WAR_MECHANICS.BASE_ATTACK_PERCENT +
        critic.reputation * VIDEO_ECONOMY.WAR_MECHANICS.CRITIC_REP_IMPACT;

      const resistance =
        author.reputation * VIDEO_ECONOMY.WAR_MECHANICS.AUTHOR_REP_RESISTANCE;

      let finalPercent = rawAttackPower - resistance;

      if (finalPercent < 0.01) finalPercent = 0.01;
      if (finalPercent > VIDEO_ECONOMY.WAR_MECHANICS.MAX_ATTACK_PERCENT) {
        finalPercent = VIDEO_ECONOMY.WAR_MECHANICS.MAX_ATTACK_PERCENT;
      }

      const impactAmount = Math.floor(
        review.video.collectedFunds * finalPercent
      );

      const updatedVideo = await tx.video.update({
        where: { id: review.videoId },
        data: { collectedFunds: { decrement: impactAmount } },
      });

      const criticReward = Math.floor(
        impactAmount * VIDEO_ECONOMY.WAR_MECHANICS.STOLEN_FUNDS_CRITIC_SHARE
      );

      await tx.user.update({
        where: { id: critic.id },
        data: { balance: { increment: criticReward } },
      });

      // FIXED: Passing 'tx' context
      await reputationService.addReputation(
        critic.id,
        REPUTATION_ECONOMY.CRITIC.EXECUTION_SUCCESS_GAIN,
        'Successful attack execution',
        { videoId: review.videoId, reviewId: review.id },
        tx
      );

      await reputationService.applyPenalty(
        author.id,
        REPUTATION_ECONOMY.AUTHOR.NEGATIVE_REVIEW_PENALTY,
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
      // FIXED: Passing 'tx' context for positive rewards
      await reputationService.addReputation(
        author.id,
        REPUTATION_ECONOMY.AUTHOR.POSITIVE_REVIEW_REWARD,
        'Positive protocol boost',
        { videoId: review.videoId, reviewId: review.id },
        tx
      );

      await reputationService.addReputation(
        critic.id,
        REPUTATION_ECONOMY.CRITIC.EXECUTION_SUCCESS_GAIN,
        'Support protocol execution',
        { videoId: review.videoId, reviewId: review.id },
        tx
      );

      eventService.broadcast('AUTHOR_REPUTATION_BOOSTED', {
        videoId: review.videoId,
        authorId: author.id,
        reward: REPUTATION_ECONOMY.AUTHOR.POSITIVE_REVIEW_REWARD,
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
