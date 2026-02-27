import { Router } from 'express';
import {
  getShowcaseFeed,
  getCompletedSeriesDetails,
} from '../controllers/guest-controller';
import { feedLimiter } from '../middleware/rate-limiter-middleware';

const router = Router();

router.get('/showcase', feedLimiter, getShowcaseFeed);

router.get('/series/:seriesId', feedLimiter, getCompletedSeriesDetails);

export default router;
