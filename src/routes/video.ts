import { Router } from 'express';
import {
  createSeries,
  createVideo,
  getAuthorWorkspace,
  getUploadUrl,
  getSeriesDetails,
  getPublicFeed,
  approveVideo,
} from '../controllers/video-controller';
import { authMiddleware } from '../middleware/auth-middleware';
import { verifiedMiddleware } from '../middleware/verified-middleware';
import { roleMiddleware } from '../middleware/role-middleware';
import { adminMiddleware } from '../middleware/admin-middleware';
import {
  feedLimiter,
  creationLimiter,
} from '../middleware/rate-limiter-middleware';
import { Role } from '@prisma/client';

const router = Router();

/**
 * 1. Public Feed: Main discover grid with snapshot data
 * Limit: feedLimiter applied to prevent DB hammering.
 */
router.get('/discover', authMiddleware, feedLimiter, getPublicFeed);

/**
 * 2. Storage: Get secure URL for Supabase upload
 * Limit: creationLimiter to prevent storage abuse and spam.
 */
router.post(
  '/upload-url',
  authMiddleware,
  verifiedMiddleware,
  roleMiddleware([Role.AUTHOR]),
  creationLimiter,
  getUploadUrl
);

/**
 * 3. Series: Create a new project container
 * Limit: creationLimiter applied.
 */
router.post(
  '/series',
  authMiddleware,
  verifiedMiddleware,
  roleMiddleware([Role.AUTHOR]),
  creationLimiter,
  createSeries
);

/**
 * 4. Video: Create an episode within a series
 * Limit: creationLimiter applied.
 */
router.post(
  '/',
  authMiddleware,
  verifiedMiddleware,
  roleMiddleware([Role.AUTHOR]),
  creationLimiter,
  createVideo
);

/**
 * 5. Workspace: Fetch author's series and videos
 * Allowed: Standard author workspace, no strict limit needed.
 */
router.get(
  '/workspace',
  authMiddleware,
  roleMiddleware([Role.AUTHOR]),
  getAuthorWorkspace
);

/**
 * 6. Series Details: Fetch a single series by ID
 */
router.get('/series/:id', authMiddleware, getSeriesDetails);

/**
 * 7. Moderation: Approve video
 * Restricted: Only system admins. Standard protection is enough.
 */
router.post('/:id/approve', authMiddleware, adminMiddleware, approveVideo);

export default router;
