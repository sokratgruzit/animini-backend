import { Router } from 'express';
import {
  getBalance,
  depositFunds,
  getTransactionHistory,
  checkDepositStatus,
  yookassaWebhook,
} from '../controllers/wallet-controller';
import { authMiddleware } from '../middleware/auth-middleware';
import {
  creationLimiter,
  feedLimiter,
} from '../middleware/rate-limiter-middleware';

const router = Router();

/**
 * PUBLIC ROUTE (No Auth)
 * YooKassa needs to access this without a JWT token.
 * No rate limit here to avoid blocking payment provider IPs.
 */
router.post('/webhook', yookassaWebhook);

/**
 * PROTECTED ROUTES (Require Auth)
 */
router.use(authMiddleware);

/**
 * 1. Balance & Transactions
 * Standard feed-like limits for data retrieval.
 */
router.get('/balance', feedLimiter, getBalance);
router.get('/transactions', feedLimiter, getTransactionHistory);

/**
 * 2. Deposits
 * Strict limiter (creationLimiter) to prevent spamming payment sessions
 * and creating excessive PENDING records in DB.
 */
router.post('/deposit', creationLimiter, depositFunds);

/**
 * 3. Status Polling
 * Standard limit to prevent aggressive polling from the client.
 */
router.get('/status/:transactionId', feedLimiter, checkDepositStatus);

export default router;
