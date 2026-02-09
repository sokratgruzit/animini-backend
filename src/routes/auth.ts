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
  getPublicProfile,
  addUserRole,
  getAvatarUrl,
} from '../controllers/auth-controller';
import { authMiddleware } from '../middleware/auth-middleware';
import { verifiedMiddleware } from '../middleware/verified-middleware';
import {
  creationLimiter,
  feedLimiter,
} from '../middleware/rate-limiter-middleware';

const router = Router();

/**
 * 1. Auth & Registration
 */
router.post('/register', creationLimiter, registerUser);
router.post('/login', creationLimiter, loginUser);

/**
 * 2. Token & Discovery
 */
router.post('/refresh', feedLimiter, refreshToken);

/**
 * Public Profiles: Accessible to everyone for social discovery
 */
router.get('/profile/:id', feedLimiter, getPublicProfile);

/**
 * 3. Email Verification
 */
router.post('/verify-email', creationLimiter, verifyEmail);

/**
 * PROTECTED ROUTES
 */
router.use(authMiddleware);

router.post('/logout', logoutUser);

/**
 * 4. Sensitive Operations
 */
router.post('/resend-email', creationLimiter, resendEmail);
router.post('/change-password', creationLimiter, changePassword);
router.post(
  '/avatar-url',
  authMiddleware,
  verifiedMiddleware,
  creationLimiter,
  getAvatarUrl
);

/**
 * 5. Profile & Roles
 */
router.patch('/profile', feedLimiter, updateProfile);

/**
 * Role Accumulation: Become Author or Critic
 */
router.post('/role', creationLimiter, addUserRole);

export default router;
