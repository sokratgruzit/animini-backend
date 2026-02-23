import { Router } from 'express';
import {
  createSeries,
  createVideo,
  getAuthorWorkspace,
  getUploadUrl,
  getSeriesDetails,
  getPublicFeed,
} from '../controllers/video-controller';
import { authMiddleware } from '../middleware/auth-middleware';
import { verifiedMiddleware } from '../middleware/verified-middleware';
import { roleMiddleware } from '../middleware/role-middleware';
import { checkProtocolLimits } from '../middleware/limit-middleware'; // NEW
import {
  feedLimiter,
  creationLimiter,
} from '../middleware/rate-limiter-middleware';
import { Role } from '@prisma/client';

const router = Router();

/**
 * 1. Public Feed: Main discover grid with snapshot data
 */
router.get('/discover', authMiddleware, feedLimiter, getPublicFeed);

/**
 * 2. Storage: Get secure URL for Supabase upload
 * Added VIDEO limit check to prevent getting upload URL if series is full
 * or if requested file size exceeds global protocol.
 */
router.post(
  '/upload-url',
  authMiddleware,
  verifiedMiddleware,
  roleMiddleware([Role.AUTHOR]),
  creationLimiter,
  checkProtocolLimits('VIDEO'), // NEW
  getUploadUrl
);

/**
 * 3. Series: Create a new project container
 * Added SERIES limit check.
 */
router.post(
  '/series',
  authMiddleware,
  verifiedMiddleware,
  roleMiddleware([Role.AUTHOR]),
  creationLimiter,
  checkProtocolLimits('SERIES'), // NEW
  createSeries
);

/**
 * 4. Video: Create an episode within a series
 * Added VIDEO limit check (counts episodes in series).
 */
router.post(
  '/',
  authMiddleware,
  verifiedMiddleware,
  roleMiddleware([Role.AUTHOR]),
  creationLimiter,
  checkProtocolLimits('VIDEO'), // NEW
  createVideo
);

/**
 * 5. Workspace: Fetch author's series and videos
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

export default router;
