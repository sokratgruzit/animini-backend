import { Response, Request } from 'express'; // Added Request for public route
import { AuthRequest } from '../types/auth';
import { walletService } from '../services/wallet-service';
import { interactionService } from '../services/interaction-service';
import {
  voteVideoSchema,
  createReviewSchema,
  voteReviewSchema,
} from '../utils';

/**
 * Fetch all reviews for a specific video (Public)
 */
export const getVideoReviews = async (req: Request, res: Response) => {
  try {
    const { videoId } = req.params;

    if (!videoId) {
      return res
        .status(400)
        .json({ success: false, message: 'Video ID is required' });
    }

    const reviews = await interactionService.getReviewsByVideoId(videoId);

    return res.json(reviews);
  } catch (e: any) {
    return res.status(400).json({ success: false, message: e.message });
  }
};

/**
 * Handle user voting for a specific video episode
 */
export const voteForVideo = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const { videoId, amount } = voteVideoSchema.parse(req.body);

    const updatedVideo = await walletService.processVideoVote(
      userId,
      videoId,
      amount
    );

    return res.json({
      success: true,
      collectedFunds: updatedVideo.collectedFunds,
      votesRequired: updatedVideo.votesRequired,
      isReleased: updatedVideo.isReleased,
      status: updatedVideo.status,
    });
  } catch (e: any) {
    return res.status(400).json({ success: false, message: e.message });
  }
};

export const postReview = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    const isCritic = req.user?.roles.includes('CRITIC');

    if (!userId || !isCritic) {
      return res
        .status(403)
        .json({ success: false, message: 'Only critics can post reviews' });
    }

    const { videoId, content, type } = createReviewSchema.parse(req.body);
    const review = await interactionService.createReview(
      userId,
      videoId,
      content,
      type
    );

    // Refresh balance info for UI as fee was deducted
    const balanceInfo = await walletService.getUserBalance(userId);

    return res.status(201).json({
      success: true,
      review,
      newBalance: balanceInfo.balance,
    });
  } catch (e: any) {
    return res.status(400).json({ success: false, message: e.message });
  }
};

/**
 * Handle user voting for a specific critic review
 * Updated: Supports 'isCancel' flag for canceling reviews
 */
export const voteForReview = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    // Schema should be updated to accept optional isCancel boolean
    const { reviewId, isCancel } = voteReviewSchema.parse(req.body);

    const result = await interactionService.processReviewVote(
      userId,
      reviewId,
      !!isCancel
    );

    // Guard clause: check if the review was deleted (result is from cancellation logic)
    if (result && 'deleted' in result) {
      return res.json({
        success: true,
        message: 'Review was successfully canceled and removed',
        isDeleted: true,
      });
    }

    // Now TypeScript knows 'result' is the Review object
    return res.json({
      success: true,
      currentVotes: result.currentVotes,
      cancelVotes: result.cancelVotes,
      isExecuted: result.isExecuted,
    });
  } catch (e: any) {
    return res.status(400).json({ success: false, message: e.message });
  }
};
