import { Router } from 'express';
import {
  voteForVideo,
  postReview,
  voteForReview,
  getVideoReviews,
} from '../controllers/interaction-controller';
import { authMiddleware } from '../middleware/auth-middleware';
import { verifiedMiddleware } from '../middleware/verified-middleware';
import { roleMiddleware } from '../middleware/role-middleware';
import {
  voteLimiter,
  creationLimiter,
} from '../middleware/rate-limiter-middleware';
import { Role } from '@prisma/client';

const router = Router();

/**
 * 0. Fetch Reviews (Public)
 * Allows anyone to see the current interaction protocols for a video.
 */
router.get('/video/:videoId/reviews', getVideoReviews);

/**
 * 1. Video Voting
 * Limit: voteLimiter (10 votes/min) to prevent rapid-fire funding manipulation.
 * Requirement: verified email (Sybil attack protection).
 */
router.post(
  '/vote-video',
  authMiddleware,
  verifiedMiddleware,
  voteLimiter,
  voteForVideo
);

/**
 * 2. Expert Reviews
 * Limit: creationLimiter (5/15min) because reviews trigger recalculations of ratios.
 * Only critics can post expert reviews.
 */
router.post(
  '/review',
  authMiddleware,
  verifiedMiddleware,
  roleMiddleware([Role.CRITIC]),
  creationLimiter,
  postReview
);

/**
 * 3. Review Voting
 * Limit: voteLimiter (10 votes/min) to ensure organic growth of review execution.
 */
router.post(
  '/vote-review',
  authMiddleware,
  verifiedMiddleware,
  voteLimiter,
  voteForReview
);

export default router;
