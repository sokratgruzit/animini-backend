import { Response, NextFunction } from 'express';
import { AuthRequest } from '../types/auth';

/**
 * Restricted: Only system administrators (isAdmin === true)
 */
export const adminMiddleware = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  if (!req.user || !req.user.isAdmin) {
    return res.status(403).json({
      success: false,
      message: 'Access denied: administrative rights required',
    });
  }

  next();
};
