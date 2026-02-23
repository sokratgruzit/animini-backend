import { Response, NextFunction } from 'express';
import { AuthRequest } from '../types/auth';
import { adminService } from '../services/admin-service';
import { prisma } from '../client';

export const checkProtocolLimits = (type: 'SERIES' | 'VIDEO') => {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const config = await adminService.getGlobalConfig();
      const userId = req.userId;

      if (!userId) {
        return res
          .status(401)
          .json({ success: false, message: 'Unauthorized' });
      }

      /**
       * 1. SERIES COUNT LIMIT
       */
      if (type === 'SERIES' && config.maxSeries > 0) {
        const seriesCount = await prisma.series.count({
          where: { authorId: userId },
        });

        if (seriesCount >= config.maxSeries) {
          return res.status(403).json({
            success: false,
            message: 'Global protocol limit reached: Maximum series exceeded',
          });
        }
      }

      /**
       * 2. VIDEO COUNT & SIZE LIMIT
       */
      if (type === 'VIDEO') {
        const { seriesId, fileSize } = req.body; // fileSize expected in Bytes from client or prev middleware

        // Count check
        if (config.maxEpisodes > 0) {
          if (!seriesId) {
            return res
              .status(400)
              .json({ success: false, message: 'Series ID required' });
          }

          const videoCount = await prisma.video.count({
            where: { seriesId },
          });

          if (videoCount >= config.maxEpisodes) {
            return res.status(403).json({
              success: false,
              message:
                'Global protocol limit reached: Maximum episodes in series exceeded',
            });
          }
        }

        // File Size check (maxVideoSize in MB in DB, converting to Bytes)
        if (config.maxVideoSize > 0 && fileSize) {
          const limitInBytes = config.maxVideoSize * 1024 * 1024;
          if (fileSize > limitInBytes) {
            return res.status(413).json({
              success: false,
              message: `File too large. Maximum allowed: ${config.maxVideoSize}MB`,
            });
          }
        }
      }

      next();
    } catch (e: any) {
      return res.status(500).json({ success: false, message: e.message });
    }
  };
};
