import rateLimit from 'express-rate-limit';

/**
 * Standardized configuration for all limiters
 */
const baseConfig = {
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: false,
  // Skip limiting for internal Docker network requests (Worker)
  skip: (req: any) => {
    const ip = req.ip || req.connection.remoteAddress;
    return ip?.includes('172.') || ip === '::ffff:127.0.0.1' || ip === '::1';
  },
};

// 1. Discover Feed Limiter
export const feedLimiter = rateLimit({
  ...baseConfig,
  windowMs: 1 * 60 * 1000,
  max: 30,
  message: { success: false, message: 'Too many feed requests' },
});

// 2. Content Creation Limiter
export const creationLimiter = rateLimit({
  ...baseConfig,
  windowMs: 15 * 60 * 1000,
  max: 10, // Returned to a reasonable value for users
  message: { success: false, message: 'Creation limit reached' },
});

// 3. Financial/Voting Limiter
export const voteLimiter = rateLimit({
  ...baseConfig,
  windowMs: 1 * 60 * 1000,
  max: 10,
  message: { success: false, message: 'Too many votes' },
});
