import { Router } from 'express';
import { getDashboardAnalytics } from '../controllers/analytics-controller';
import { authMiddleware } from '../middleware/auth-middleware';
import { feedLimiter } from '../middleware/rate-limiter-middleware';

const router = Router();

/**
 * PROTECTED ANALYTICS ROUTES
 * Require valid JWT and apply standard feed rate limits.
 */
router.use(authMiddleware);

/**
 * 1. Personal Dashboard Analytics
 * Aggregated time-series data for Charts (Wallet, Reputation, Production).
 */
router.get('/personal', feedLimiter, getDashboardAnalytics);

export default router;
