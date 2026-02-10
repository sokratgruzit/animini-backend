import { Response } from 'express';
import { AuthRequest } from '../types/auth';
import { analyticsService } from '../services/analytics-service';
import { loggerService } from '../services/logger-service';

/**
 * Provides aggregated data for the Dashboard charts.
 * Tailors the response based on the User's active Roles.
 */
export const getDashboardAnalytics = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const userId = req.user?.id;
    const roles = req.user?.roles;

    if (!userId || !roles) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized: Protocol identity missing',
      });
    }

    // Call the service to gather parallel aggregations
    const data = await analyticsService.getDashboardSnapshot(userId, roles);

    return res.json({
      success: true,
      data,
    });
  } catch (e) {
    loggerService.error(
      { e, route: 'getDashboardAnalytics', userId: req.user?.id },
      'Failed to compile dashboard analytics'
    );

    return res.status(500).json({
      success: false,
      message: 'System error: Analytics aggregation failed',
    });
  }
};
