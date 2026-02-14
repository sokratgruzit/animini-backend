import { Router } from 'express';
import {
  approveVideo,
  recallToModeration,
  terminateVideo,
  getModerationQueue,
} from '../controllers/admin-controller';
import { authMiddleware } from '../middleware/auth-middleware';
import { adminMiddleware } from '../middleware/admin-middleware';

const router = Router();

/**
 * Global Protection: All routes in this file
 * require valid session AND admin rights.
 */
router.use(authMiddleware);
router.use(adminMiddleware);

/**
 * 1. Moderation: Approve video and initialize protocol
 * POST /api/admin/video/:id/approve
 */
router.post('/video/:id/approve', approveVideo);

/**
 * 2. Recall: Revert published video to moderation state
 * POST /api/admin/video/:id/recall
 */
router.post('/video/:id/recall', recallToModeration);

/**
 * 3. Termination: Nuclear delete (purges DB & Storage)
 * DELETE /api/admin/video/:id/terminate
 */
router.delete('/video/:id/terminate', terminateVideo);

router.get('/moderation-queue', getModerationQueue);

export default router;
