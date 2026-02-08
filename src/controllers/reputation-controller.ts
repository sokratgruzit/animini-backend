import { Request, Response } from 'express';
import { reputationService } from '../services/reputation-service';
import { loggerService } from '../services/logger-service';

/**
 * Handles retrieval of user reputation audit logs.
 */
export const getReputationHistory = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;

    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;

    const result = await reputationService.getUserLogs(userId, page, limit);

    return res.json({
      success: true,
      items: result.items,
      total: result.total,
      totalPages: result.totalPages,
      page: result.page,
    });
  } catch (e: any) {
    loggerService.error(
      { error: e.message, route: 'getReputationHistory' },
      'Reputation logs fetch failure'
    );

    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
};
