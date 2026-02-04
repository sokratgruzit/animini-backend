import { Router } from 'express';
import {
  registerUser,
  loginUser,
  refreshToken,
  logoutUser,
  verifyEmail,
  resendEmail,
  updateProfile,
  changePassword,
} from '../controllers/auth-controller';
import { authMiddleware } from '../middleware/auth-middleware';
import {
  creationLimiter,
  feedLimiter,
} from '../middleware/rate-limiter-middleware';

const router = Router();

/**
 * 1. Auth & Registration
 * Limit: creationLimiter (5 per 15min)
 * Critical protection against brute-force and account creation spam.
 */
router.post('/register', creationLimiter, registerUser);
router.post('/login', creationLimiter, loginUser);

/**
 * 2. Token Management
 * Limit: feedLimiter (30 per 1min)
 * Standard refresh requests should be allowed more frequently than logins.
 */
router.post('/refresh', feedLimiter, refreshToken);

/**
 * 3. Email Verification
 * Limit: creationLimiter
 * Protects against spamming verification logic.
 */
router.post('/verify-email', creationLimiter, verifyEmail);

/**
 * PROTECTED ROUTES
 */
router.use(authMiddleware);

router.post('/logout', logoutUser);

/**
 * 4. Sensitive Operations
 * Resending emails and changing passwords must be strictly limited
 * to prevent SMTP server flooding and account takeover attempts.
 */
router.post('/resend-email', creationLimiter, resendEmail);
router.post('/change-password', creationLimiter, changePassword);

/**
 * 5. Profile Updates
 * Limit: feedLimiter
 * Standard profile changes.
 */
router.patch('/profile', feedLimiter, updateProfile);

export default router;
