import { Router } from 'express';
import { getReputationHistory } from '../controllers/reputation-controller';
import { authMiddleware } from '../middleware/auth-middleware';

const router = Router();

/**
 * GET /api/reputation/history
 * Protected: Returns paginated reputation audit logs for the authenticated user.
 */
router.get('/history', authMiddleware, getReputationHistory);

export default router;
