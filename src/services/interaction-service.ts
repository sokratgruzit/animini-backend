import { prisma } from '../client';
import { ReviewType, TransactionType, TransactionStatus } from '@prisma/client';
import { VIDEO_ECONOMY } from '../constants';
import { transactionService } from './transaction-service';
import { eventService } from './event-service';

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

      await tx.vote.create({
        data: { userId, reviewId, amount: 1, isCancel },
      });

      if (isCancel) {
        const updatedReview = await tx.review.update({
          where: { id: reviewId },
          data: { cancelVotes: { increment: 1 } },
        });

        if (updatedReview.cancelVotes >= VIDEO_ECONOMY.REVIEW_VOTES_TO_CANCEL) {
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
          const impact = await this.applyReviewImpact(reviewId, tx);
          const finalReview = await tx.review.update({
            where: { id: reviewId },
            data: { isExecuted: true },
          });
          return { ...finalReview, impact };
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
        videoId: result.videoId, // Added for frontend filtering
        currentVotes: result.currentVotes,
        cancelVotes: result.cancelVotes,
        isExecuted: result.isExecuted,
      });
    }

    return result;
  }

  private async applyReviewImpact(reviewId: string, tx: any) {
    const review = await tx.review.findUnique({
      where: { id: reviewId },
      include: { critic: true, video: true },
    });

    if (review.type === ReviewType.NEGATIVE) {
      const impactAmount =
        review.critic.reputation *
        VIDEO_ECONOMY.NEGATIVE_REVIEW_PENALTY.STAKE_PER_REPUTATION;

      const updatedVideo = await tx.video.update({
        where: { id: review.videoId },
        data: { collectedFunds: { decrement: impactAmount } },
      });

      const criticReward = Math.floor(impactAmount * 0.5);

      await tx.user.update({
        where: { id: review.criticId },
        data: {
          balance: { increment: criticReward },
          reputation: { increment: 1 },
        },
      });

      await tx.transaction.create({
        data: {
          userId: review.criticId,
          amount: criticReward,
          type: TransactionType.CRITIC_REWARD,
          status: TransactionStatus.COMPLETED,
          videoId: review.videoId,
          reviewId: review.id,
        },
      });

      await tx.review.update({
        where: { id: review.id },
        data: { impactAmount },
      });

      eventService.broadcast('VIDEO_FUNDS_STOLEN', {
        videoId: review.videoId,
        impactAmount,
        newTotal: updatedVideo.collectedFunds,
        criticName: review.critic.name,
      });

      eventService.emitToUser(review.criticId, 'BALANCE_UPDATED', {
        balance: review.critic.balance + criticReward,
      });

      return impactAmount;
    } else {
      await tx.user.update({
        where: { id: review.video.authorId },
        data: {
          reputation: {
            increment:
              VIDEO_ECONOMY.POSITIVE_REVIEW_BOOST.AUTHOR_REPUTATION_REWARD,
          },
        },
      });

      await tx.user.update({
        where: { id: review.criticId },
        data: { reputation: { increment: 1 } },
      });

      eventService.broadcast('AUTHOR_REPUTATION_BOOSTED', {
        videoId: review.videoId,
        authorId: review.video.authorId,
        reward: VIDEO_ECONOMY.POSITIVE_REVIEW_BOOST.AUTHOR_REPUTATION_REWARD,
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
