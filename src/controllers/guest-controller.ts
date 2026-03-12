import { Request, Response } from 'express';
import { guestService } from '../services/guest-service';
import { loggerService } from '../services/logger-service';
import { Genre } from '@prisma/client';

export const getShowcaseFeed = async (req: Request, res: Response) => {
  try {
    const query = {
      cursor: req.query.cursor as string,
      limit: parseInt(req.query.limit as string) || 12,
      genre: req.query.genre as Genre,
      type: (req.query.type as 'recent' | 'binge' | 'cult') || 'recent',
    };

    const result = await guestService.getShowcaseFeed(query);

    return res.json({
      success: true,
      items: result.items,
      nextCursor: result.nextCursor,
    });
  } catch (e: any) {
    loggerService.error(
      { error: e.message, route: 'getShowcaseFeed' },
      'Guest feed fetch failure'
    );

    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
};

export const getCompletedSeriesDetails = async (
  req: Request,
  res: Response
) => {
  try {
    const { seriesId } = req.params;

    if (!seriesId) {
      return res
        .status(400)
        .json({ success: false, message: 'Series ID is required' });
    }

    const series = await guestService.getCompletedSeriesDetails(seriesId);

    return res.json({
      success: true,
      series,
    });
  } catch (e: any) {
    loggerService.error(
      {
        error: e.message,
        route: 'getCompletedSeriesDetails',
        seriesId: req.params.seriesId,
      },
      'Guest series details fetch failure'
    );

    return res.status(404).json({
      success: false,
      message: e.message || 'Series not found',
    });
  }
};

export const getSystemConfig = async (req: Request, res: Response) => {
  try {
    const config = await guestService.getFullSystemConfig();

    return res.json({
      success: true,
      data: config,
    });
  } catch (e: any) {
    loggerService.error(
      { e, route: 'getSystemConfig' },
      'Failed to fetch system config'
    );
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};
